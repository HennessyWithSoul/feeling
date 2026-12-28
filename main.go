package main

import (
	"crypto/rand"
	"crypto/subtle"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"golang.org/x/crypto/scrypt"
	"io/fs"
	"log"
	"net"
	"net/http"
	"os"
	"regexp"
	"strings"
	"sync"
	"time"
	"unicode/utf16"
)

type app struct {
	db        *sql.DB
	games     map[string]*game
	catalog   []map[string]any
	mu        sync.Mutex
	online    map[string]time.Time
	pending   map[int]bool
	ai        string
	secure    bool
	demoNames [8]string
}

func must(e error) {
	if e != nil {
		panic(e)
	}
}
func env(k, d string) string {
	if s := os.Getenv(k); s != "" {
		return s
	}
	return d
}
func random() string { var b [24]byte; rand.Read(b[:]); return hex.EncodeToString(b[:]) }

var nick = regexp.MustCompile(`^[\p{L}0-9_-]{2,16}$`)
var authSlots = make(chan struct{}, 3)

var accountID = regexp.MustCompile(`^[A-Za-z0-9]{1,32}$`)

func (s *app) auth(w http.ResponseWriter, a request) (string, error) {
	if !accountID.MatchString(a.Account) {
		return "", issue("账号只能包含 1–32 位英文字母或数字")
	}
	if a.Op != "login" && !nick.MatchString(a.Name) {
		return "", issue("用户名需 2–16 个字，可使用文字、数字、下划线和短横线")
	}
	n := len(utf16.Encode([]rune(a.Password)))
	if n < 6 || n > 128 {
		return "", issue("密码需 6–128 位")
	}
	select {
	case authSlots <- struct{}{}:
		defer func() { <-authSlots }()
	default:
		return "", issue("登录繁忙，请稍后重试")
	}
	acct := strings.ToLower(a.Account)
	salt, want := random(), ""
	name := a.Name
	var err error
	if a.Op == "login" {
		err = s.db.QueryRow("SELECT u.name,u.salt,u.hash FROM accounts a JOIN users u ON a.username=u.name WHERE a.account=$1", acct).Scan(&name, &salt, &want)
	} else if a.Op == "bind" {
		err = s.db.QueryRow("SELECT salt,hash FROM users u WHERE name=$1 AND NOT EXISTS (SELECT 1 FROM accounts WHERE username=u.name)", name).Scan(&salt, &want)
	}
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		return "", err
	}
	b, err := scrypt.Key([]byte(a.Password), []byte(salt), 16384, 8, 1, 64)
	if err != nil {
		return "", err
	}
	hash := hex.EncodeToString(b)
	if a.Op != "register" && subtle.ConstantTimeCompare([]byte(hash), []byte(want)) != 1 {
		if a.Op == "bind" {
			return "", issue("原用户名或密码错误，或已绑定账号")
		}
		return "", issue("账号或密码错误")
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	tx, e := s.db.Begin()
	if e != nil {
		return "", e
	}
	defer tx.Rollback()
	if a.Op == "login" {
		if e = tx.QueryRow("SELECT username FROM accounts WHERE account=$1", acct).Scan(&name); e != nil {
			return "", e
		}
	} else {
		if a.Op == "register" {
			res, e := tx.Exec("INSERT INTO users(name,salt,hash) VALUES($1,$2,$3) ON CONFLICT DO NOTHING", name, salt, hash)
			if e != nil {
				return "", e
			}
			if n, _ := res.RowsAffected(); n == 0 {
				return "", issue("用户名已被使用")
			}
		}
		res, e := tx.Exec("INSERT INTO accounts(account,username) SELECT $1,name FROM users WHERE name=$2 AND hash=$3 ON CONFLICT DO NOTHING", acct, name, hash)
		if e != nil {
			return "", e
		}
		if n, _ := res.RowsAffected(); n != 1 {
			return "", issue("账号已被使用，或该用户已绑定")
		}
	}
	id := random()
	if _, e = tx.Exec("INSERT INTO sessions VALUES($1,$2,$3)", id, name, time.Now().Add(7*24*time.Hour).UnixMilli()); e != nil {
		return "", e
	}
	if e = tx.Commit(); e != nil {
		return "", e
	}
	s.cookie(w, id, 604800)
	return name, nil
}
func (s *app) cookie(w http.ResponseWriter, id string, age int) {
	http.SetCookie(w, &http.Cookie{Name: "sid", Value: id, HttpOnly: true, SameSite: http.SameSiteLaxMode, Secure: s.secure, Path: "/", MaxAge: age})
}
func (s *app) process(w http.ResponseWriter, r *http.Request) (any, error) {
	if id := r.URL.Query().Get("ladder"); id != "" && r.Method == "GET" {
		return s.ladder(id)
	}
	var a request
	if r.Method == "POST" {
		if r.Header.Get("Content-Type") != "application/json" || json.NewDecoder(http.MaxBytesReader(w, r.Body, 8192)).Decode(&a) != nil {
			return nil, issue("请求格式错误")
		}
	} else if r.Method != "GET" {
		return nil, issue("请求方法错误")
	}
	if localDemo {
		slot := r.URL.Query().Get("player")
		if slot == "" {
			slot = "1"
		}
		if len(slot) != 1 || slot[0] < '1' || slot[0] > '8' {
			return nil, issue("调试玩家编号为 1–8")
		}
		index := slot[0] - '1'
		s.mu.Lock()
		defer s.mu.Unlock()
		name := s.demoNames[index]
		if a.Op == "findPlayer" {
			return s.findPlayer(name, a.Name)
		} else if a.Op == "profile" {
			if err := s.editProfile(name, a); err != nil {
				return nil, err
			}
			name = a.Name
			s.demoNames[index] = name
		} else if a.Op != "" {
			if err := s.act(name, a); err != nil {
				return nil, err
			}
		}
		return s.state(name)
	}
	var me, token string
	var e error
	if a.Op == "login" || a.Op == "register" || a.Op == "bind" {
		me, e = s.auth(w, a)
		if e != nil {
			return nil, e
		}
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if me == "" {
		if c, err := r.Cookie("sid"); err == nil {
			token = c.Value
			e = s.db.QueryRow("SELECT name FROM sessions WHERE token=$1 AND expires>$2", token, time.Now().UnixMilli()).Scan(&me)
			if e != nil && !errors.Is(e, sql.ErrNoRows) {
				return nil, e
			}
		}
		if a.Op == "logout" {
			if _, e = s.db.Exec("DELETE FROM sessions WHERE token=$1", token); e != nil {
				return nil, e
			}
			delete(s.online, me)
			me = ""
			s.cookie(w, "", -1)
		} else if a.Op == "findPlayer" {
			return s.findPlayer(me, a.Name)
		} else if a.Op == "profile" {
			if err := s.editProfile(me, a); err != nil {
				return nil, err
			}
			me = a.Name
		} else if a.Op != "" {
			if e = s.act(me, a); e != nil {
				return nil, e
			}
		}
	}
	return s.state(me)
}
func (s *app) api(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	out, e := s.process(w, r)
	if e != nil {
		msg, ok := e.(issue)
		if !ok {
			log.Print(e)
			msg = "服务暂时不可用"
			w.WriteHeader(500)
		} else {
			w.WriteHeader(400)
		}
		out = map[string]any{"error": msg}
	}
	w.Header().Set("X-Server-Time", fmt.Sprint(time.Now().UnixMilli()))
	json.NewEncoder(w).Encode(out)
}
func seedDemo(db *sql.DB) (names [8]string, err error) {
	tx, err := db.Begin()
	if err != nil {
		return names, err
	}
	defer tx.Rollback()
	for j := range names {
		id := fmt.Sprintf("demo%d", j+1)
		err = tx.QueryRow("SELECT username FROM accounts WHERE account=$1", id).Scan(&names[j])
		if err == nil {
			continue
		}
		if !errors.Is(err, sql.ErrNoRows) {
			return names, err
		}
		names[j] = fmt.Sprintf("调试玩家%d", j+1)
		if _, err = tx.Exec("INSERT INTO users(name) VALUES($1)", names[j]); err != nil {
			return names, err
		}
		if _, err = tx.Exec("INSERT INTO accounts(account,username) VALUES($1,$2)", id, names[j]); err != nil {
			return names, err
		}
		if _, err = tx.Exec("INSERT INTO profiles(name,avatar,bio) VALUES($1,$2,'')", names[j], fmt.Sprint(j+1)); err != nil {
			return names, err
		}
	}
	return names, tx.Commit()
}

func main() {
	source := flag.String("import-sqlite", "", "导入 SQLite 到空 PostgreSQL 库后退出")
	flag.Parse()
	driver := env("DB_DRIVER", "sqlite")
	dsn := os.Getenv("DATABASE_URL")
	if driver == "sqlite" {
		dsn = env("DB", "table.db")
	}
	host := env("HOST", "127.0.0.1")
	if localDemo {
		if *source != "" {
			log.Fatal("本地调试版不支持导入")
		}
		host, driver, dsn = "127.0.0.1", "sqlite", ":memory:"
		if os.Getenv("FEELING_LOCAL_PG") == "1" {
			dir, err := os.Getwd()
			must(err)
			driver = "postgres"
			dsn = "host='" + strings.ReplaceAll(dir, "'", "\\'") + "/.local-pg' port=55439 dbname=feeling_dev sslmode=disable"
		}
	}
	db, e := openDB(driver, dsn)
	must(e)
	defer db.Close()
	if *source != "" {
		if driver != "postgres" {
			log.Fatal("导入目标必须为 postgres")
		}
		if _, e = os.Stat(*source); e != nil {
			log.Fatal(e)
		}
		src, e := sql.Open("sqlite", *source)
		must(e)
		defer src.Close()
		must(migrate(src, db))
		log.Print("导入完成，请重新登录")
		return
	}
	games, catalog := loadGames()
	s := &app{games: games, catalog: catalog, db: db, pending: map[int]bool{}, online: map[string]time.Time{}, ai: os.Getenv("CABO_AI_URL"), secure: os.Getenv("COOKIE_SECURE") == "true"}
	if localDemo {
		s.demoNames, e = seedDemo(db)
		must(e)
	}
	mux := http.NewServeMux()
	pub, e := fs.Sub(assets, "public")
	must(e)
	mux.Handle("/", http.FileServerFS(pub))
	mountLocalCast(mux)
	mux.HandleFunc("/api", s.api)

	mux.HandleFunc("/healthz", func(w http.ResponseWriter, r *http.Request) {
		if db.Ping() != nil {
			w.WriteHeader(503)
			return
		}
		fmt.Fprintln(w, "ok")
	})
	ln, e := net.Listen("tcp", net.JoinHostPort(host, env("PORT", "3000")))
	must(e)
	fmt.Printf("http://%s\n", ln.Addr())
	go s.bots()
	server := http.Server{Handler: mux, ReadTimeout: 10 * time.Second, WriteTimeout: 15 * time.Second, IdleTimeout: 60 * time.Second}
	log.Fatal(server.Serve(ln))
}

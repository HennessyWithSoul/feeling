package main

import (
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	_ "github.com/lib/pq"
	_ "modernc.org/sqlite"
	"strings"
	"time"
)

func openDB(driver, dsn string) (*sql.DB, error) {
	id := "INTEGER PRIMARY KEY AUTOINCREMENT"
	if driver == "postgres" {
		id = "BIGSERIAL PRIMARY KEY"
		if dsn == "" {
			return nil, errors.New("请设置 DATABASE_URL")
		}
	} else if driver != "sqlite" {
		return nil, errors.New("DB_DRIVER 仅支持 sqlite 或 postgres")
	}
	db, e := sql.Open(driver, dsn)
	if e != nil {
		return nil, e
	}
	db.SetMaxOpenConns(1)
	for _, q := range []string{
		"CREATE TABLE IF NOT EXISTS wardrobes(name TEXT PRIMARY KEY,data TEXT NOT NULL)",
		"CREATE TABLE IF NOT EXISTS cabo_stats(name TEXT PRIMARY KEY,carry INTEGER,samples INTEGER,solo INTEGER,draws INTEGER,share INTEGER,last_played BIGINT)",
		"CREATE TABLE IF NOT EXISTS ratings(name TEXT,game TEXT,score INTEGER,played INTEGER,wins INTEGER,PRIMARY KEY(name,game))",
		"CREATE TABLE IF NOT EXISTS receipts(matchid TEXT,roundno INTEGER,PRIMARY KEY(matchid,roundno))",
		"CREATE TABLE IF NOT EXISTS users(name TEXT PRIMARY KEY,salt TEXT,hash TEXT)",
		"CREATE TABLE IF NOT EXISTS accounts(account TEXT NOT NULL PRIMARY KEY, username TEXT NOT NULL UNIQUE REFERENCES users(name) ON UPDATE CASCADE)",
		"CREATE TABLE IF NOT EXISTS profiles(name TEXT PRIMARY KEY,avatar TEXT,bio TEXT)",
		"CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,name TEXT,expires BIGINT)",
		"CREATE TABLE IF NOT EXISTS friends(a TEXT,b TEXT,accepted INTEGER,PRIMARY KEY(a,b))",
		"CREATE TABLE IF NOT EXISTS rooms(id " + id + ",data TEXT)"} {
		if _, e = db.Exec(q); e != nil {
			db.Close()
			return nil, e
		}
	}
	return db, nil
}
func (s *app) rooms() ([]Room, error) {
	rows, e := s.db.Query("SELECT data FROM rooms ORDER BY id")
	if e != nil {
		return nil, e
	}
	defer rows.Close()
	list := []Room{}
	for rows.Next() {
		var data string
		var r Room
		if e = rows.Scan(&data); e != nil {
			return nil, e
		}
		if e = json.Unmarshal([]byte(data), &r); e != nil {
			return nil, e
		}
		r.fillSeats()
		list = append(list, r)
	}
	return list, rows.Err()
}
func (s *app) room(id int) (r Room, e error) {
	var data string
	e = s.db.QueryRow("SELECT data FROM rooms WHERE id=$1", id).Scan(&data)
	if e == nil {
		e = json.Unmarshal([]byte(data), &r)
		if e == nil {
			r.fillSeats()
		}
	}
	return
}
func (s *app) save(r Room) error {
	r.fillSeats()
	s.syncLobby(&r, time.Now())
	if r.Match != nil || (s.games[r.Game] != nil && len(r.Players) >= s.games[r.Game].num("max")) {
		r.Invites = nil
	}
	for name, inv := range r.Invites {
		if r.seat(name) >= 0 || r.seat(inv.From) < 0 || inv.Until <= time.Now().UnixMilli() {
			delete(r.Invites, name)
		}
	}
	st := r.stage()
	if r.MatchID == "" || !st.Done {
		return updateRoom(s.db, r)
	}
	tx, e := s.db.Begin()
	if e != nil {
		return e
	}
	defer tx.Rollback()
	if e = award(tx, &r); e != nil {
		return e
	}
	if e = updateRoom(tx, r); e != nil {
		return e
	}
	return tx.Commit()
}
func updateRoom(q interface {
	Exec(string, ...any) (sql.Result, error)
}, r Room) error {
	data, e := json.Marshal(r)
	if e != nil {
		return e
	}
	_, e = q.Exec("UPDATE rooms SET data=$1 WHERE id=$2", string(data), r.ID)
	return e
}
func (s *app) create(game, title, me string) error {
	return s.insertRoom(Room{Game: game, Title: title, Players: []any{me}})
}
func (s *app) insertRoom(r Room) error {
	tx, e := s.db.Begin()
	if e != nil {
		return e
	}
	defer tx.Rollback()
	if e = tx.QueryRow("INSERT INTO rooms(data) VALUES('{}') RETURNING id").Scan(&r.ID); e != nil {
		return e
	}
	r.fillSeats()
	b, e := json.Marshal(r)
	if e != nil {
		return e
	}
	if _, e = tx.Exec("UPDATE rooms SET data=$1 WHERE id=$2", string(b), r.ID); e != nil {
		return e
	}
	return tx.Commit()
}

// Explicit offline import. Never copy sessions or merge with a live database.
func migrate(src, dst *sql.DB) error {
	tx, e := dst.Begin()
	if e != nil {
		return e
	}
	defer tx.Rollback()
	for _, table := range []string{"users", "friends", "rooms", "sessions", "profiles", "accounts", "wardrobes", "ratings", "receipts", "cabo_stats"} {
		var count int
		if e = tx.QueryRow("SELECT count(*) FROM " + table).Scan(&count); e != nil {
			return e
		}
		if count > 0 {
			return errors.New("目标库非空，停止导入")
		}
	}
	tables := []string{"users name,salt,hash", "friends a,b,accepted", "rooms id,data"}
	var count int
	if e = src.QueryRow("SELECT count(*) FROM sqlite_master WHERE type='table' AND name='profiles'").Scan(&count); e != nil {
		return e
	}
	if count > 0 {
		tables = append(tables, "profiles name,avatar,bio")
	}
	if e = src.QueryRow("SELECT count(*) FROM sqlite_master WHERE type='table' AND name='accounts'").Scan(&count); e != nil {
		return e
	}
	if count > 0 {
		tables = append(tables, "accounts account,username")
	}
	for _, spec := range []string{"wardrobes name,data", "ratings name,game,score,played,wins", "receipts matchid,roundno", "cabo_stats name,carry,samples,solo,draws,share,last_played"} {
		name, _, _ := strings.Cut(spec, " ")
		if e = src.QueryRow("SELECT count(*) FROM sqlite_master WHERE type='table' AND name=$1", name).Scan(&count); e != nil {
			return e
		}
		if count > 0 {
			tables = append(tables, spec)
		}
	}
	for _, cols := range tables {
		t, c, _ := strings.Cut(cols, " ")
		rows, e := src.Query("SELECT " + c + " FROM " + t)
		if e != nil {
			return e
		}
		vals := make([]any, strings.Count(c, ",")+1)
		ptr := make([]any, len(vals))
		marks := make([]string, len(vals))
		for j := range vals {
			ptr[j] = &vals[j]
			marks[j] = fmt.Sprintf("$%d", j+1)
		}
		for rows.Next() {
			if e = rows.Scan(ptr...); e != nil {
				rows.Close()
				return e
			}
			if _, e = tx.Exec("INSERT INTO "+t+"("+c+") VALUES("+strings.Join(marks, ",")+")", vals...); e != nil {
				rows.Close()
				return e
			}
		}
		if e = rows.Err(); e != nil {
			return e
		}
		rows.Close()
	}
	if _, e = tx.Exec("SELECT setval(pg_get_serial_sequence('rooms','id'),COALESCE(MAX(id),0)+1,false) FROM rooms"); e != nil {
		return e
	}
	return tx.Commit()
}

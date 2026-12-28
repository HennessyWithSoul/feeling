package main

import (
	"database/sql"
	"encoding/json"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"
)

type profile struct {
	Look   Look   `json:"look"`
	Avatar string `json:"avatar"`
	Bio    string `json:"bio"`
	Online bool   `json:"online"`
}

func validAvatar(key string) bool {
	n, err := strconv.Atoi(key)
	return err == nil && strconv.Itoa(n) == key && n >= 1 && (n <= 8 || localDemo && n <= 40)
}

// The caller holds s.mu. Commit every name reference together, including live seats.
func (s *app) editProfile(me string, a request) error {
	if me == "" {
		return issue("请先登录")
	}
	if !nick.MatchString(a.Name) {
		return issue("用户名需 2–16 个字，只能包含文字、数字、下划线或短横线")
	}
	bio := strings.TrimSpace(a.Bio)
	if utf8.RuneCountInString(bio) > 60 || strings.ContainsRune(bio, 0) {
		return issue("请填写不超过 60 字的签名")
	}
	var rooms []Room
	var err error
	if me != a.Name {
		rooms, err = s.rooms()
		if err != nil {
			return err
		}
	}
	if !validAvatar(a.Avatar) {
		return issue("请选择系统内置头像")
	}
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if a.Name != me {
		var count int
		if err = tx.QueryRow("SELECT count(*) FROM users WHERE name=$1", a.Name).Scan(&count); err != nil {
			return err
		}
		if count > 0 {
			return issue("用户名已被使用")
		}
		for _, statement := range []string{
			"UPDATE users SET name=$1 WHERE name=$2",
			"UPDATE accounts SET username=$1 WHERE username=$2",
			"UPDATE sessions SET name=$1 WHERE name=$2",
			"UPDATE friends SET a=$1 WHERE a=$2",
			"UPDATE friends SET b=$1 WHERE b=$2",
			"UPDATE wardrobes SET name=$1 WHERE name=$2",
			"UPDATE cabo_stats SET name=$1 WHERE name=$2",
			"UPDATE ratings SET name=$1 WHERE name=$2",
			"UPDATE profiles SET name=$1 WHERE name=$2",
		} {
			if _, err = tx.Exec(statement, a.Name, me); err != nil {
				return err
			}
		}
		for _, r := range rooms {
			if i := r.seat(me); i >= 0 {
				if r.host() == i {
					r.Owner = a.Name
				}
				r.setReady(me, false)
				r.Players[i] = a.Name
				if r.Title == me+" 的房间" {
					r.Title = a.Name + " 的房间"
				}
				b, e := json.Marshal(r)
				if e != nil {
					return e
				}
				if _, err = tx.Exec("UPDATE rooms SET data=$1 WHERE id=$2", string(b), r.ID); err != nil {
					return err
				}
			}
		}
	}
	_, err = tx.Exec("INSERT INTO profiles(name,avatar,bio) VALUES($1,$2,$3) ON CONFLICT(name) DO UPDATE SET avatar=excluded.avatar,bio=excluded.bio", a.Name, a.Avatar, bio)
	if err != nil {
		return err
	}
	if err = tx.Commit(); err != nil {
		return err
	}
	if a.Name != me {
		delete(s.online, me)
	}
	return nil
}

func (s *app) visibleProfiles(names []string) (map[string]profile, error) {
	result := map[string]profile{}
	for _, name := range names {
		if _, ok := result[name]; ok {
			continue
		}
		p := profile{Online: time.Since(s.online[name]) < 12*time.Second}
		err := s.db.QueryRow("SELECT COALESCE(p.avatar,''),COALESCE(p.bio,'') FROM users u LEFT JOIN profiles p ON u.name=p.name WHERE u.name=$1", name).Scan(&p.Avatar, &p.Bio)
		if err != nil {
			return nil, err
		}
		if !validAvatar(p.Avatar) {
			p.Avatar = "1"
		}
		w, err := loadWardrobe(s.db, name)
		if err != nil {
			return nil, err
		}
		p.Look = w.Look
		result[name] = p
	}
	return result, nil
}

func (s *app) findPlayer(me, name string) (any, error) {
	if me == "" {
		return nil, issue("请先登录")
	}
	name = strings.TrimSpace(name)
	if name == me {
		return nil, issue("这是你自己")
	}
	if name == "" || utf8.RuneCountInString(name) > 16 {
		return nil, issue("请输入完整用户名")
	}
	var avatar string
	err := s.db.QueryRow("SELECT COALESCE(p.avatar,'') FROM users u LEFT JOIN profiles p ON u.name=p.name WHERE u.name=$1", name).Scan(&avatar)
	if err == sql.ErrNoRows {
		return nil, issue("未找到该玩家")
	}
	if err != nil {
		return nil, err
	}
	if !validAvatar(avatar) {
		avatar = "1"
	}
	return map[string]string{"name": name, "avatar": avatar}, nil
}

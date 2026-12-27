package main

import (
	"net/http/httptest"
	"testing"
	"time"
)

func TestProfileAndAccount(t *testing.T) {
	db, e := openDB("sqlite", ":memory:")
	must(e)
	defer db.Close()
	s := &app{db: db, online: map[string]time.Time{}}
	auth := func(op, account, name string) error {
		_, e := s.auth(httptest.NewRecorder(), request{Op: op, Account: account, Name: name, Password: "testpass"})
		return e
	}
	for _, a := range []string{"", "空白", "john_doe", "a b", "ab-1", "aa!"} {
		if auth("register", a, "玩家甲") == nil {
			t.Fatal(a)
		}
	}
	must(auth("register", "TeSt01", "玩家甲"))
	if auth("register", "test01", "玩家乙") == nil || auth("register", "Test02", "玩家甲") == nil {
		t.Fatal("duplicate")
	}
	must(auth("register", "test02", "玩家乙"))
	var n int
	must(db.QueryRow("SELECT COUNT(DISTINCT hash) FROM users WHERE hash<>'testpass' AND length(hash)=128 AND length(salt)=48").Scan(&n))
	if n != 2 {
		t.Fatal("password storage")
	}
	if validAvatar("9") != localDemo || validAvatar("40") != localDemo {
		t.Fatal("local avatar range")
	}
	for _, a := range []string{"", "0", "41", "01", "../x", "data:image/png;base64,abc", "http://abc"} {
		if s.editProfile("玩家甲", request{Name: "新名称", Avatar: a}) == nil {
			t.Fatal("invalid avatar")
		}
	}
	if s.editProfile("玩家甲", request{Name: "玩家乙", Avatar: "1"}) == nil {
		t.Fatal("duplicate rename")
	}
	must(s.editProfile("玩家甲", request{Name: "新名称", Avatar: "4"}))
	must(auth("login", "TEST01", ""))
	if auth("bind", "test03", "新名称") == nil {
		t.Fatal("rebound account")
	}
	var username string
	must(db.QueryRow("SELECT username FROM accounts WHERE account='test01'").Scan(&username))
	if username != "新名称" {
		t.Fatal(username)
	}
}

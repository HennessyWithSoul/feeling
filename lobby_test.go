package main

import (
	"testing"
	"time"
)

func TestWaitingRoom(t *testing.T) {
	db, err := openDB("sqlite", ":memory:")
	must(err)
	defer db.Close()
	games, _ := loadGames()
	s := &app{db: db, games: games}
	must(s.create("cabo", "桌", "甲"))
	act := func(who, op, name string) error { return s.act(who, request{ID: 1, Op: op, Name: name}) }
	read := func() Room { r, e := s.room(1); must(e); return r }
	for _, p := range []string{"乙", "丙"} {
		must(act(p, "join", ""))
	}
	if act("乙", "kick", "丙") == nil || act("甲", "kick", "甲") == nil {
		t.Fatal("kick permissions")
	}
	must(act("甲", "kick", "丙"))
	if read().seat("丙") >= 0 {
		t.Fatal("kick failed")
	}
	must(act("丙", "join", ""))
	for range 5 {
		must(act("甲", "bot", ""))
	}
	if read().WaitUntil != 0 {
		t.Fatal("two players missing")
	}
	before := time.Now()
	must(act("乙", "ready", ""))
	r := read()
	if r.WaitFor != "丙" || r.WaitStart || r.WaitUntil < before.Add(30*time.Second).UnixMilli() || r.WaitUntil > time.Now().Add(30*time.Second).UnixMilli() {
		t.Fatal("guest clock", r)
	}
	must(act("乙", "ready", ""))
	if read().WaitUntil != r.WaitUntil {
		t.Fatal("clock reset")
	}
	changed, e := s.checkLobby(read(), time.UnixMilli(r.WaitUntil-1))
	must(e)
	if changed {
		t.Fatal("too early")
	}
	must(act("丙", "ready", ""))
	if !read().WaitStart || read().WaitFor != "甲" {
		t.Fatal("owner clock")
	}
	must(act("丙", "unready", ""))
	r = read()
	_, e = s.checkLobby(r, time.UnixMilli(r.WaitUntil))
	must(e)
	r = read()
	if r.seat("丙") >= 0 || r.WaitFor != "甲" || !r.WaitStart {
		t.Fatal("guest expiry", r)
	}
	_, e = s.checkLobby(r, time.UnixMilli(r.WaitUntil))
	must(e)
	r = read()
	if r.Owner != "乙" || r.seat("甲") >= 0 || r.WaitFor != "乙" {
		t.Fatal("host transfer", r)
	}
	must(act("乙", "start", ""))
	if read().WaitUntil != 0 || read().Match == nil {
		t.Fatal("start failed")
	}
}

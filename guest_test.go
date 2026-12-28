//go:build !localdev

package main

import (
	"encoding/json"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestGuestLobby(t *testing.T) {
	db, err := openDB("sqlite", ":memory:")
	must(err)
	defer db.Close()
	games, catalog := loadGames()
	s := &app{db: db, games: games, catalog: catalog, online: map[string]time.Time{"甲": time.Now()}}
	must(s.create("cabo", "公开桌", "甲"))
	must(s.act("乙", request{Op: "join", ID: 1}))
	must(s.act("甲", request{Op: "ready", ID: 1}))
	must(s.act("乙", request{Op: "ready", ID: 1}))
	must(s.act("甲", request{Op: "start", ID: 1}))
	w := httptest.NewRecorder()
	s.api(w, httptest.NewRequest("GET", "/api?player=1", nil))
	var page struct {
		Me      *string
		Catalog []any
		Rooms   []map[string]any
	}
	must(json.Unmarshal(w.Body.Bytes(), &page))
	if page.Me != nil || len(page.Catalog) != len(catalog) || len(page.Rooms) != 1 {
		t.Fatal("guest lobby not available")
	}
	room := page.Rooms[0]
	if room["status"] != "游戏中" || room["count"] != float64(2) || len(room) != 6 {
		t.Fatalf("unexpected public room summary: %v", room)
	}
	for _, op := range []string{"create", "practice", "join", "start", "play", "bot", "sit", "profile", "friend"} {
		r := httptest.NewRequest("POST", "/api?player=1", strings.NewReader(`{"op":"`+op+`","id":1,"game":"cabo"}`))
		r.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		s.api(w, r)
		if w.Code != 400 || !strings.Contains(w.Body.String(), "请先登录") {
			t.Errorf("%s: %d %s", op, w.Code, w.Body)
		}
	}
}

func TestPrivatePractice(t *testing.T) {
	db, err := openDB("sqlite", ":memory:")
	must(err)
	defer db.Close()
	games, catalog := loadGames()
	s := &app{db: db, games: games, catalog: catalog, online: map[string]time.Time{}}
	for account, name := range map[string]string{"test01": "玩家甲", "test02": "玩家乙"} {
		_, err := s.auth(httptest.NewRecorder(), request{Op: "register", Account: account, Name: name, Password: "testpass"})
		must(err)
	}
	visible := func(me string) []Room {
		t.Helper()
		state, err := s.state(me)
		must(err)
		raw, err := json.Marshal(state)
		must(err)
		var page struct{ Rooms []Room }
		must(json.Unmarshal(raw, &page))
		return page.Rooms
	}
	must(s.insertRoom(Room{Game: "cabo", Title: "新手练习桌", Practice: true, Players: []any{}}))
	if len(visible("玩家甲")) != 0 {
		t.Fatal("legacy practice table listed")
	}
	practice := request{Op: "practice", Game: "cabo"}
	must(s.act("玩家甲", practice))
	rooms := visible("玩家甲")
	if len(rooms) != 1 || !rooms[0].Practice || len(rooms[0].Players) != 3 {
		t.Fatalf("unexpected practice rooms: %+v", rooms)
	}
	if len(visible("")) != 0 || len(visible("玩家乙")) != 0 {
		t.Fatal("practice table leaked")
	}
	if s.act("玩家乙", request{Op: "join", ID: rooms[0].ID}) == nil {
		t.Fatal("outsider joined practice table")
	}
	if s.act("玩家甲", practice) == nil {
		t.Fatal("duplicate practice table")
	}
}

func TestRoomListingRequiresOnlinePlayer(t *testing.T) {
	s := &app{online: map[string]time.Time{"甲": time.Now().Add(-time.Minute)}}
	r := Room{Players: []any{"甲", float64(1), "乙"}}
	if s.listed(r) {
		t.Fatal("offline room listed")
	}
	s.online["乙"] = time.Now()
	if !s.listed(r) {
		t.Fatal("active room hidden")
	}
	r.Practice = true
	if s.listed(r) {
		t.Fatal("practice room listed")
	}
	r.Practice = false
	r.Match = json.RawMessage(`{"done":true}`)
	if s.listed(r) {
		t.Fatal("finished room listed")
	}
}

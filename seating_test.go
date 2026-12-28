package main

import (
	"encoding/json"
	"slices"
	"testing"
	"time"
)

func TestSeatingAndClock(t *testing.T) {
	db, e := openDB("sqlite", ":memory:")
	must(e)
	defer db.Close()
	games, _ := loadGames()
	s := &app{db: db, games: games}
	must(s.create("guandan", "桌", "甲"))
	read := func() Room { r, e := s.room(1); must(e); return r }
	act := func(who, op string, n int, target string) error {
		return s.act(who, request{ID: 1, Op: op, Index: n, Name: target})
	}
	must(act("乙", "join", 0, ""))
	must(act("甲", "sit", 2, ""))
	if act("乙", "sit", 2, "") == nil || act("乙", "start", 0, "") == nil || act("甲", "start", 0, "") == nil {
		t.Fatal("occupied or invalid start")
	}
	must(act("甲", "bot", 0, ""))
	must(act("甲", "bot", 0, ""))
	must(act("乙", "swapBot", 3, ""))
	must(act("甲", "askSeat", 3, "乙"))
	if act("甲", "acceptSeat", 3, "乙") == nil {
		t.Fatal("self accept")
	}
	must(act("乙", "acceptSeat", 2, "甲"))
	must(act("甲", "ready", 0, ""))
	must(act("乙", "ready", 0, ""))
	must(act("乙", "unready", 0, ""))
	if act("甲", "start", 0, "") == nil {
		t.Fatal("started with unready player")
	}
	must(act("乙", "ready", 0, ""))
	must(act("甲", "start", 0, ""))
	r := read()
	if !slices.Equal(r.Seats, []int{0, 1, 2, 3}) || r.host() != 3 || r.seat("乙") != 2 || r.Owner != "甲" || r.Deadline <= time.Now().UnixMilli() {
		t.Fatal(r)
	}
	if r.DealUntil <= time.Now().UnixMilli() || r.Deadline-r.DealUntil != turnLimit.Milliseconds() {
		t.Fatal("opening deal should precede the full turn clock")
	}
	if err := act("乙", "play", 0, ""); err == nil || err.Error() != "正在发牌，请稍候" {
		t.Fatal("play accepted before deal ended", err)
	}
	if act("乙", "swapBot", 0, "") == nil {
		t.Fatal("moving mid-game")
	}
	must(s.expire(r))
	if read().stage().Turn == r.stage().Turn {
		t.Fatal("guandan timeout")
	}
	must(act("甲", "leave", 0, ""))
	if read().Owner != "乙" {
		t.Fatal("transfer host")
	}
	must(act("乙", "leave", 0, ""))
	must(s.create("cabo", "桌", "甲"))
	list, e := s.rooms()
	must(e)
	r = list[0]
	must(s.act("乙", request{ID: r.ID, Op: "join"}))
	must(s.act("甲", request{ID: r.ID, Op: "ready"}))
	must(s.act("乙", request{ID: r.ID, Op: "ready"}))
	must(s.act("甲", request{ID: r.ID, Op: "start"}))
	r, e = s.room(r.ID)
	must(e)
	must(s.expire(r))
	r, e = s.room(r.ID)
	must(e)
	if r.stage().Phase != "choose" {
		t.Fatal("opening timeout")
	}
	deadline := r.Deadline
	must(s.act("甲", request{ID: r.ID, Op: "play", Action: json.RawMessage(`{"type":"draw"}`)}))
	r, e = s.room(r.ID)
	must(e)
	if r.Deadline != deadline {
		t.Fatal("draw reset clock")
	}
	r.Deadline = 1
	must(s.save(r))
	if s.act("甲", request{ID: r.ID, Op: "play", Action: json.RawMessage(`{"type":"replace","slots":[0]}`)}) == nil {
		t.Fatal("late play")
	}
	r, e = s.room(r.ID)
	must(e)
	if r.stage().Turn != 1 || r.stage().Phase != "choose" || r.Deadline < time.Now().UnixMilli()+29000 {
		t.Fatal("cabo timeout")
	}
}

func TestMatchReturn(t *testing.T) {
	for _, game := range []string{"guandan", "cabo"} {
		t.Run(game, func(t *testing.T) { testMatchReturn(t, game) })
	}
}

func testMatchReturn(t *testing.T, game string) {
	db, err := openDB("sqlite", ":memory:")
	must(err)
	defer db.Close()
	games, _ := loadGames()
	s := &app{db: db, games: games}
	r := Room{Game: game, Players: []any{"甲", "乙", float64(1), float64(2)}, Ready: []string{"甲", "乙"}}
	if game == "cabo" {
		r.Seats = []int{0, 1, 2, 3}
		r.advance(json.RawMessage(`{"phase":"result","done":false}`))
		if r.ReturnAt != 0 || r.Deadline == 0 {
			t.Fatal("intermediate round started return clock")
		}
	}
	before := time.Now()
	r.advance(json.RawMessage(`{"done":true,"order":[0,2],"winners":[0,2],"level":3}`))
	if r.ReturnAt < before.Add(30*time.Second).UnixMilli() || r.ReturnAt > time.Now().Add(30*time.Second).UnixMilli() || r.Deadline != 0 || len(r.Ready) != 0 {
		t.Fatal(r)
	}
	must(s.insertRoom(r))
	if s.act("甲", request{ID: 1, Op: "reset"}) == nil {
		t.Fatal("host skipped settlement")
	}
	must(s.act("甲", request{ID: 1, Op: "leave"}))
	saved, err := s.room(1)
	must(err)
	if saved.ReturnAt != r.ReturnAt || saved.returnToRoom(time.UnixMilli(r.ReturnAt-1)) || saved.seat("乙") != 1 {
		t.Fatal("result interrupted")
	}
	if !saved.returnToRoom(time.UnixMilli(r.ReturnAt)) || saved.Match != nil || saved.ReturnAt != 0 || saved.Owner != "乙" || !slices.Equal(saved.Seats, []int{1, 2, 3}) {
		t.Fatal(saved)
	}
}

func TestGuandanSeries(t *testing.T) {
	games, _ := loadGames()
	g := games["guandan"]
	r := Room{Game: "guandan", Players: []any{"甲", "乙", "丙", "丁"}}
	r.Match = json.RawMessage(`{"hands":[[1],[2],[],[5]],"order":[2],"turn":0,"last":null,"passed":[],"log":[],"grades":[0,0],"grade":0,"round":1}`)
	next, e := g.run("play", r, 0, json.RawMessage(`{"cards":[1]}`))
	must(e)
	r.advance(next)
	if !r.returnToRoom(time.UnixMilli(r.ReturnAt)) {
		t.Fatal("return failed")
	}
	next, e = g.run("start", r, 0, nil)
	must(e)
	var v struct {
		Round, Grade int
		Grades       []int
		Hands        [][]int
	}
	must(json.Unmarshal(next, &v))
	if v.Round != 2 || v.Grade != 3 || !slices.Equal(v.Grades, []int{3, 0}) || len(v.Hands[0]) != 27 {
		t.Fatal(v)
	}
}

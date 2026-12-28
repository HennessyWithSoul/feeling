package main

import (
	"encoding/json"
	"os"
	"testing"
	"time"
)

func TestEconomy(t *testing.T) {
	driver, dsn := "sqlite", ":memory:"
	if url := os.Getenv("TEST_POSTGRES"); url != "" {
		driver, dsn = "postgres", url
	}
	db, e := openDB(driver, dsn)
	must(e)
	defer db.Close()
	games, catalog := loadGames()
	s := &app{db: db, games: games, catalog: catalog, online: map[string]time.Time{}}
	for _, name := range []string{"小白", "小青"} {
		_, e = db.Exec("INSERT INTO users VALUES($1,'','')", name)
		must(e)
	}
	balance := func(want int) {
		t.Helper()
		w, e := loadWardrobe(db, "小白")
		must(e)
		if w.Coins != want {
			t.Fatalf("coins %d vs %d", w.Coins, want)
		}
	}
	balance(100)
	for _, id := range []int{-1, 21} {
		if s.act("小白", request{Op: "dress", Look: Look{Model: id}}) == nil {
			t.Fatal("invalid model")
		}
	}
	for id := 1; id <= 20; id++ {
		must(s.act("小白", request{Op: "dress", Look: Look{Model: id}}))
		a, err := loadWardrobe(db, "小白")
		must(err)
		b, err := loadWardrobe(db, "小青")
		must(err)
		if a.Look.Model != id || b.Look.Model != 0 {
			t.Fatal("model persistence or isolation")
		}
	}
	balance(100)
	buy := request{Op: "buy", Item: "hat2"}
	claim := request{Op: "claim"}
	equip := request{Op: "dress", Look: Look{Hat: 2}}
	if s.act("小白", claim) == nil || s.act("小白", equip) == nil || s.act("小白", request{Op: "buy", Item: "free"}) == nil {
		t.Fatal("unearned item")
	}
	if s.act("小白", request{Op: "dress", Look: Look{Bottom: 2}}) == nil || s.act("小白", request{Op: "dress", Look: Look{Eyes: 5}}) == nil {
		t.Fatal("invalid outfit")
	}
	must(s.act("小白", buy))
	must(s.act("小白", equip))
	if s.act("小白", buy) == nil || s.act("小白", request{Op: "buy", Item: "coat4"}) == nil {
		t.Fatal("duplicate or overspend")
	}
	balance(20)
	must(s.act("小白", request{Op: "practice", Game: "guandan"}))
	must(s.act("小白", request{Op: "ready", ID: 1}))
	must(s.act("小白", request{Op: "start", ID: 1}))
	r, e := s.room(1)
	must(e)
	for n := 0; !r.stage().Done && n < 500; n++ {
		i := r.stage().Turn
		a, e := games["guandan"].run("bot", r, i, nil)
		must(e)
		next, e := games["guandan"].run("botPlay", r, i, a)
		must(e)
		r.advance(next)
	}
	if !r.stage().Done {
		t.Fatal("bot game unfinished")
	}
	must(s.save(r))
	must(s.save(r))
	balance(40)
	must(s.act("小白", claim))
	if s.act("小白", claim) == nil {
		t.Fatal("second daily claim")
	}
	balance(50)
	if list, e := s.ladder("guandan"); e != nil || len(list) > 0 {
		t.Fatal("practice ranked")
	}
	must(s.act("小白", request{Op: "leave", ID: 1}))
	must(s.create("cabo", "双人", "小白"))
	must(s.act("小青", request{Op: "join", ID: 2}))
	must(s.act("小白", request{Op: "ready", ID: 2}))
	must(s.act("小青", request{Op: "ready", ID: 2}))
	must(s.act("小白", request{Op: "start", ID: 2}))
	r, e = s.room(2)
	must(e)
	r.Match = json.RawMessage(`{"round":1,"phase":"result","result":{"winners":[0]}}`)
	must(s.save(r))
	must(s.save(r))
	balance(50)
	if list, _ := s.ladder("cabo"); len(list) != 0 {
		t.Fatal("ranked unfinished match")
	}
	r.Match = json.RawMessage(`{"round":2,"phase":"result","done":true,"scores":[35,105],"result":{"winners":[0]}}`)
	must(s.save(r))
	must(s.save(r))
	balance(70)
	must(s.editProfile("小白", request{Name: "新名字", Avatar: "2"}))
	list, e := s.ladder("cabo")
	must(e)
	if len(list) != 2 || list[0].Name != "新名字" || list[0].Score != 150 || list[1].Score != 10 || list[1].Wins != 0 {
		t.Fatalf("ratings %+v", list)
	}
	w, e := loadWardrobe(db, "新名字")
	must(e)
	if w.Look.Hat != 2 || w.Coins != 70 {
		t.Fatal("rename lost items")
	}
	checkCaboPracticeAndDraw(t, s)
}
func TestPercentile(t *testing.T) {
	for _, count := range []int{19, 20, 40, 100} {
		list := make([]standing, count)
		for i := range list {
			list[i].Score = 1000 - i*5
		}
		calibrate(list)
		for i, v := range list {
			if (v.Score >= 10000) != (i < count/20) {
				t.Fatalf("%d: %+v", count, v)
			}
		}
	}
	if ratingChange(10000, false) >= 0 || ratingChange(10000, true) >= ratingChange(0, true) {
		t.Fatal("rating curve")
	}
}

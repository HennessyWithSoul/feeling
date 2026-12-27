package main

import (
	"encoding/json"
	"testing"
	"time"
)

func TestCaboSkillPacing(t *testing.T) {
	games, _ := loadGames()
	g := games["cabo"]
	for _, card := range []int{24, 32, 40} {
		r := Room{Game: "cabo", Players: []any{float64(1), "乙"}}
		state, err := g.run("start", r, 0, nil)
		must(err)
		var match map[string]any
		must(json.Unmarshal(state, &match))
		match["phase"] = "choose"
		match["deck"] = []int{1, 2, card}
		state, err = json.Marshal(match)
		must(err)
		r.advance(state)
		initial := r.Deadline
		move := func(action string, delay time.Duration) {
			t.Helper()
			now := time.Now()
			next, e := g.run("botPlay", r, 0, json.RawMessage(action))
			must(e)
			r.advance(next)
			if delay > 0 {
				st := r.stage()
				if st.Turn != 0 || r.Deadline != initial || caboBotReady(r, st, now.Add(delay-time.Millisecond)) || !caboBotReady(r, st, now.Add(delay+time.Second)) {
					t.Fatalf("unexpected timing after %s: %+v", action, st)
				}
			}
		}
		move(`{"type":"draw"}`, 2*time.Second)
		if card == 40 {
			move(`{"type":"skill","seat":1,"slot":2,"own":0}`, 4*time.Second)
		} else {
			if card == 24 {
				move(`{"type":"skill","seat":0,"slot":2}`, 4200*time.Millisecond)
			} else {
				move(`{"type":"skill","seat":1,"slot":2}`, 4200*time.Millisecond)
			}
			move(`{"type":"finish"}`, 1800*time.Millisecond)
		}
		if r.stage().Phase != "resolving" {
			t.Fatal("seat released before animation")
		}
		if _, err := g.run("play", r, 1, json.RawMessage(`{"type":"draw"}`)); err == nil {
			t.Fatal("early draw")
		}
		move(`{"type":"finish"}`, 0)
		if r.stage().Turn != 1 || r.Deadline < time.Now().Add(29*time.Second).UnixMilli() {
			t.Fatal("missing fresh clock")
		}
	}
}

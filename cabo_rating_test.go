package main

import (
	"encoding/json"
	"math"
	"testing"
	"time"
)

func TestCaboPlaces(t *testing.T) {
	for n := 2; n <= 8; n++ {
		ps := make([]caboPlayer, n)
		for i := range ps {
			ps[i] = caboPlayer{"human", i, 7500}
		}
		for i := range ps {
			want := caboK[n] * (0.5 - float64(i)/float64(n-1))
			if got := caboChange(ps, i); math.Abs(got-want) > 1e-8 {
				t.Fatalf("%d players, seat %d: %f vs %f", n, i, got, want)
			}
		}
	}
	for _, tc := range []struct {
		scores []int
		want   []float64
	}{
		{[]int{35, 35, 67, 105}, []float64{50, 50, -25, -75}},
		{[]int{42, 42, 42, 108}, []float64{25, 25, 25, -75}},
		{[]int{24, 56, 103, 103}, []float64{75, 25, -50, -50}},
		{[]int{101, 101}, []float64{0, 0}},
	} {
		var ps []caboPlayer
		for _, score := range tc.scores {
			ps = append(ps, caboPlayer{"human", score, 7500})
		}
		for i, want := range tc.want {
			if got := caboChange(ps, i); got != want {
				t.Fatalf("%v got %v want %v", tc.scores, got, want)
			}
		}
	}
	if caboChange([]caboPlayer{{"A", 0, 17000}, {"B", 1, 0}}, 0) != 5 {
		t.Fatal("winner floor")
	}
}

func checkCaboPracticeAndDraw(t *testing.T, s *app) {
	t.Helper()
	db := s.db
	must(s.act("练习玩家", request{Op: "practice", Game: "cabo"}))
	rows, e := s.rooms()
	must(e)
	r := rows[len(rows)-1]
	for _, op := range []string{"ready", "start"} {
		must(s.act("练习玩家", request{Op: op, ID: r.ID}))
	}
	r, e = s.room(r.ID)
	must(e)
	if !r.Ranked || !r.Practice {
		t.Fatal("AI practice not rated")
	}
	for k, scores := range [][]int{{10, 10, 110}, {102, 102, 102}, {10, 80, 105}} {
		r.MatchID = random()
		raw, e := json.Marshal(map[string]any{"scores": scores, "done": true, "round": 3})
		must(e)
		r.advance(raw)
		must(s.save(r))
		must(s.save(r))
		r, e = s.room(r.ID)
		must(e)
		if len(r.RatingDelta) != 3 || (k == 1) != (r.RatingDelta[0] == 0) || r.RatingDelta[0] < 0 {
			t.Fatal(r.RatingDelta)
		}
	}
	list, e := s.ladder("cabo")
	must(e)
	found := false
	for _, p := range list {
		if p.Name != "练习玩家" {
			continue
		}
		found = true
		if p.Played != 3 || p.Wins != 2 || p.Solo != 1 || p.Draws != 1 || p.Weighted != 1.5 || p.Score != 113 || p.Tier != "青铜" {
			t.Fatalf("%+v", p)
		}
	}
	if !found {
		t.Fatal("missing player")
	}
	w, e := loadWardrobe(db, "练习玩家")
	must(e)
	if w.Coins != 160 {
		t.Fatal(w.Coins)
	}
}
func TestCaboCalibration(t *testing.T) {
	now := time.Now()
	list := make([]standing, 100)
	for i := range list {
		list[i] = standing{Played: 20, lastPlayed: now.Unix(), Score: 8000 - i}
	}
	calibrateCabo(list[:99], now)
	if list[0].Score != 8000 {
		t.Fatal("too few players")
	}
	list[5].Score = list[4].Score
	calibrateCabo(list, now)
	if list[4].Score != 10000 || list[5].Rank != 5 || list[6].Score >= 10000 || list[4].Tier != "宗师" {
		t.Fatal(list[:7])
	}
}

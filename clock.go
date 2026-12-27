package main

import (
	"encoding/json"
	"time"
)

const resultDuration = 30 * time.Second

// A zero player marks a seat vacated during settlement. Keep game indices
// stable until everyone has finished viewing the same result.
func (r *Room) returnToRoom(now time.Time) bool {
	if r.Game != "guandan" || !r.stage().Done || now.UnixMilli() < r.ReturnAt {
		return false
	}
	for i := len(r.Players) - 1; i >= 0; i-- {
		if r.Players[i] == float64(0) {
			r.unseat(i)
		}
	}
	r.advance(nil)
	r.AI = ""
	return true
}

const turnLimit = 30 * time.Second
const guandanDeal = 27 * 160 * time.Millisecond

func (r *Room) advance(next json.RawMessage) {
	before := r.stage()
	r.DealUntil = 0
	r.Match = next
	r.Ready = nil
	after := r.stage()
	if r.Game == "guandan" && after.Done {
		if after.NextRound != nil {
			r.Series = after.NextRound
		}
		if r.ReturnAt == 0 {
			r.ReturnAt = time.Now().Add(resultDuration).UnixMilli()
		}
	} else {
		r.ReturnAt = 0
	}
	if next == nil {
		r.MatchID = ""
		r.Ranked = false
		r.RatingDelta = nil
	}
	if next == nil || after.Done {
		r.Deadline = 0
		return
	}
	// Opening and settlement are simultaneous. Drawing and peeking belong to one turn.
	// A skipped opponent can give the same player another full turn.
	same := before.Turn == after.Turn && before.Steps == after.Steps
	if after.Phase == "opening" || after.Phase == "result" || before.Phase == "opening" || before.Phase == "result" {
		same = before.Phase == after.Phase
	}
	if !same || r.Deadline == 0 {
		r.Deadline = time.Now().Add(turnLimit).UnixMilli()
	}
}
func (s *app) expire(r Room) error {
	if r.Deadline == 0 { // upgrade matches saved before the clock existed
		r.advance(r.Match)
	} else {
		next, e := s.games[r.Game].run("timeout", r, r.stage().Turn, nil)
		if e != nil {
			return e
		}
		r.Deadline = 0
		r.advance(next)
	}
	return s.save(r)
}

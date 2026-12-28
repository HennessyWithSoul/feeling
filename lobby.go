package main

import (
	"slices"
	"time"
)

type invitation struct {
	From  string `json:"from"`
	Until int64  `json:"until"`
}

// Only the last unready guest at a full table, or the owner of a
// startable table, can block the lobby clock.
func (s *app) syncLobby(r *Room, now time.Time) bool {
	target := ""
	g := s.games[r.Game]
	if g != nil && r.Match == nil && !r.Practice && len(r.Players) >= g.num("min") && r.host() >= 0 {
		missing := 0
		for _, p := range r.Players {
			if name, ok := p.(string); ok && name != r.Owner && !slices.Contains(r.Ready, name) {
				missing++
				target = name
			}
		}
		if missing == 0 {
			target = r.Owner
		} else if missing != 1 || len(r.Players) != g.num("max") {
			target = ""
		}
	}
	ownerTurn := target != "" && target == r.Owner
	if target == r.WaitFor && ownerTurn == r.WaitStart {
		return false
	}
	r.WaitFor, r.WaitStart, r.WaitUntil = target, ownerTurn, 0
	if target != "" {
		r.WaitUntil = now.Add(30 * time.Second).UnixMilli()
	}
	return true
}

func (s *app) removeWaiting(r Room, i int) error {
	r.unseat(i)
	r.AI = ""
	if r.host() < 0 {
		_, err := s.db.Exec("DELETE FROM rooms WHERE id=$1", r.ID)
		return err
	}
	return s.save(r)
}

func (s *app) checkLobby(r Room, now time.Time) (bool, error) {
	if s.syncLobby(&r, now) {
		return true, s.save(r)
	}
	if r.WaitUntil > 0 && now.UnixMilli() >= r.WaitUntil {
		return true, s.removeWaiting(r, r.seat(r.WaitFor))
	}
	return false, nil
}

func (s *app) invite(r Room, rooms []Room, me, name string) error {
	if r.Practice || r.Match != nil || len(r.Players) >= s.games[r.Game].num("max") {
		return issue("房间暂时无法邀请")
	}
	var friend int
	if err := s.db.QueryRow("SELECT count(*) FROM friends WHERE accepted=1 AND ((a=$1 AND b=$2) OR (a=$2 AND b=$1))", me, name).Scan(&friend); err != nil {
		return err
	}
	if friend == 0 {
		return issue("只能邀请好友")
	}
	for _, room := range rooms {
		if room.seat(name) >= 0 {
			return issue("好友已在房间中")
		}
	}
	if r.Invites == nil {
		r.Invites = map[string]invitation{}
	}
	if r.Invites[name].Until > time.Now().UnixMilli() {
		return issue("已邀请该好友")
	}
	r.Invites[name] = invitation{me, time.Now().Add(time.Minute).UnixMilli()}
	return s.save(r)
}

package main

import (
	"encoding/json"
	"slices"
	"strings"
	"time"
)

type request struct {
	Item                                                  string
	Look                                                  Look
	Op, Account, Name, Password, Game, Title, Avatar, Bio string
	ID, Index                                             int
	Action                                                json.RawMessage
}
type issue string

func (e issue) Error() string { return string(e) }
func (s *app) act(me string, a request) error {
	if me == "" {
		return issue("请先登录")
	}
	if a.Op == "claim" || a.Op == "buy" || a.Op == "dress" {
		return s.dress(me, a)
	}
	if a.Op == "friend" || a.Op == "accept" {
		var count int
		if e := s.db.QueryRow("SELECT count(*) FROM users WHERE name=$1", a.Name).Scan(&count); e != nil {
			return e
		}
		if a.Name == me || count == 0 {
			return issue("未找到该玩家")
		}
		if a.Op == "accept" {
			_, e := s.db.Exec("UPDATE friends SET accepted=1 WHERE a=$1 AND b=$2", a.Name, me)
			return e
		}
		if e := s.db.QueryRow("SELECT count(*) FROM friends WHERE a=$1 AND b=$2", a.Name, me).Scan(&count); e != nil {
			return e
		}
		if count > 0 {
			return issue("请先处理对方的申请")
		}
		_, e := s.db.Exec("INSERT INTO friends VALUES($1,$2,0) ON CONFLICT DO NOTHING", me, a.Name)
		return e
	}
	rooms, e := s.rooms()
	if e != nil {
		return e
	}
	var r Room
	for _, x := range rooms {
		if x.seat(me) >= 0 && (a.Op == "create" || a.Op == "join" || a.Op == "acceptInvite" || a.Op == "practice") {
			return issue("请先退出当前房间")
		}
		if x.ID == a.ID {
			r = x
		}
	}
	if a.Op == "practice" {
		g := s.games[a.Game]
		if g == nil || g.info["practice"] != true {
			return issue("该游戏暂不支持人机练习")
		}
		size := g.num("practiceSize")
		if size == 0 {
			size = g.num("max")
		}
		if size < g.num("min") || size > g.num("max") {
			return issue("练习人数设置有误")
		}
		practice := Room{Game: a.Game, Title: "人机练习", Practice: true, Players: []any{me}}
		for j := 1; j < size; j++ {
			practice.Players = append(practice.Players, float64(j))
		}
		return s.insertRoom(practice)
	}
	if a.Op == "create" {
		if s.games[a.Game] == nil {
			return issue("游戏暂未开放")
		}
		title := []rune(strings.TrimSpace(a.Title))
		if len(title) > 20 {
			title = title[:20]
		}
		if len(title) == 0 {
			title = []rune(me + " 的房间")
		}
		return s.create(a.Game, string(title), me)
	}
	g := s.games[r.Game]
	if g == nil {
		return issue("房间已关闭")
	}
	i := r.seat(me)
	waiting := r.Match == nil
	maxN := g.num("max")
	if waiting && r.WaitUntil > 0 && time.Now().UnixMilli() >= r.WaitUntil {
		if _, err := s.checkLobby(r, time.Now()); err != nil {
			return err
		}
		return issue("房间已更新，请重试")
	}
	if a.Op == "declineInvite" {
		delete(r.Invites, me)
		return s.save(r)
	}
	if a.Op == "acceptInvite" && r.Invites[me].Until <= time.Now().UnixMilli() {
		return issue("邀请已失效")
	}
	if a.Op == "join" || a.Op == "acceptInvite" {
		if r.Practice || !waiting || len(r.Players) >= maxN {
			return issue("暂时无法加入")
		}
		r.Players = append(r.Players, me)
		return s.save(r)
	}
	if i < 0 {
		return issue("请先加入房间")
	}
	switch a.Op {
	case "invite":
		return s.invite(r, rooms, me, a.Name)
	case "kick":
		j := r.seat(a.Name)
		if !waiting || i != r.host() || j < 0 || i == j {
			return issue("无法移出该玩家")
		}
		return s.removeWaiting(r, j)
	case "ready", "unready":
		if !waiting {
			return issue("本局已开始")
		}
		if i == r.host() {
			return nil
		}
		r.setReady(me, a.Op == "ready")
		return s.save(r)
	case "sit", "askSeat", "acceptSeat", "cancelSeat", "swapBot":
		if err := r.reposition(i, maxN, a); err != nil {
			return err
		}
		return s.save(r)
	}
	if a.Op == "leave" {
		if r.stage().Done {
			r.Players[i] = float64(0)
		} else if waiting {
			return s.removeWaiting(r, i)
		} else {
			r.Players[i] = r.botID()
		}
		if r.host() < 0 {
			_, e = s.db.Exec("DELETE FROM rooms WHERE id=$1", r.ID)
			return e
		}
	} else if a.Op == "play" {
		if waiting {
			return issue("尚未开始")
		}
		if time.Now().UnixMilli() < r.DealUntil {
			return issue("正在发牌，请稍候")
		}
		if r.Deadline > 0 && time.Now().UnixMilli() >= r.Deadline {
			if err := s.expire(r); err != nil {
				return err
			}
			return issue("已超时，本回合已自动处理")
		}
		next, e := g.run("play", r, i, a.Action)
		if e != nil {
			return issue(e.Error())
		}
		r.advance(next)
	} else {
		if i != r.host() {
			return issue("仅房主可以操作")
		}
		switch {
		case !waiting:
			return issue("本局已开始")
		case a.Op == "bot" && len(r.Players) < maxN:
			r.Players = append(r.Players, r.botID())
		case a.Op == "remove" && a.Index >= 0 && a.Index < len(r.Players):
			if _, ok := r.Players[a.Index].(float64); !ok {
				return issue("只能移除 AI")
			}
			r.unseat(a.Index)
		case a.Op == "start":
			if len(r.Players) < g.num("min") || len(r.Players) > maxN {
				return issue("人数不足")
			}

			humans := 0
			for _, p := range r.Players {
				if name, ok := p.(string); ok {
					if name != r.Owner && !slices.Contains(r.Ready, name) {
						return issue("请等待所有玩家准备")
					}
					humans++
				}
			}
			r.orderSeats()
			r.MatchID = random()
			r.Ranked = r.Game == "cabo" || (!r.Practice && humans >= 2)
			next, e := g.run("start", r, r.host(), nil)
			if e != nil {
				return e
			}
			r.advance(next)
			if r.Game == "guandan" {
				r.DealUntil = time.Now().Add(guandanDeal).UnixMilli()
				r.Deadline = r.DealUntil + turnLimit.Milliseconds()
			}
		default:
			return issue("操作无效")
		}
	}
	return s.save(r)
}
func (r Room) status() string {
	if r.Match == nil {
		return "等待中"
	}
	if r.stage().Done {
		return "已结束"
	}
	return "游戏中"
}

// Hide abandoned rooms without deleting a disconnected player's seat.
func (s *app) listed(r Room) bool {
	if r.Practice || r.stage().Done {
		return false
	}
	for _, p := range r.Players {
		if name, ok := p.(string); ok && time.Since(s.online[name]) < 12*time.Second {
			return true
		}
	}
	return false
}

func (s *app) state(me string) (any, error) {
	if me == "" {
		rooms, err := s.rooms()
		if err != nil {
			return nil, err
		}
		// Only publish lobby metadata. Never serialize match state or player lists here.
		public := make([]map[string]any, 0, len(rooms))
		for _, r := range rooms {
			if !s.listed(r) {
				continue
			}
			public = append(public, map[string]any{
				"id": r.ID, "game": r.Game, "title": r.Title, "practice": r.Practice,
				"count": len(r.Players), "status": r.status(),
			})
		}
		return map[string]any{"me": nil, "rooms": public, "catalog": s.catalog, "friends": []any{}}, nil
	}
	s.online[me] = time.Now()
	names := []string{me}
	friends := []any{}
	rows, e := s.db.Query("SELECT a,b,accepted FROM friends WHERE a=$1 OR b=$2", me, me)
	if e != nil {
		return nil, e
	}
	defer rows.Close()
	for rows.Next() {
		var a, b string
		var accepted int
		if e = rows.Scan(&a, &b, &accepted); e != nil {
			return nil, e
		}
		name, status := b, "sent"
		if a != me {
			name, status = a, "incoming"
		}
		if accepted == 1 {
			status = "friend"
		}
		names = append(names, name)
		friends = append(friends, map[string]any{"name": name, "online": time.Since(s.online[name]) < 12*time.Second, "status": status})
	}
	if e = rows.Err(); e != nil {
		return nil, e
	}
	rooms, e := s.rooms()
	if e != nil {
		return nil, e
	}
	// Old automatic empty practice tables and other users' solo sessions
	// are never listed. The owner still receives their own active session.
	invites := []any{}
	visible := rooms[:0]
	for j := range rooms {
		r := &rooms[j]
		if inv, ok := r.Invites[me]; ok && inv.Until > time.Now().UnixMilli() && r.Match == nil && r.seat(inv.From) >= 0 {
			invites = append(invites, map[string]any{"from": inv.From, "game": r.Game, "id": r.ID, "title": r.Title})
		}
		r.Invites = nil
		if r.seat(me) < 0 && !s.listed(*r) {
			continue
		}
		if r.seat(me) >= 0 {
			for _, p := range r.Players {
				if name, ok := p.(string); ok {
					names = append(names, name)
				}
			}
		}
		r.Status = r.status()
		if r.Match != nil {
			if i := r.seat(me); i >= 0 {
				r.View, e = s.games[r.Game].run("view", *r, i, nil)
				if e != nil {
					return nil, e
				}
			}
			r.Match = nil
		}
		visible = append(visible, *r)
	}
	rooms = visible
	profiles, e := s.visibleProfiles(names)
	if e != nil {
		return nil, e
	}
	var account string
	if e = s.db.QueryRow("SELECT COALESCE((SELECT account FROM accounts WHERE username=$1),'')", me).Scan(&account); e != nil {
		return nil, e
	}
	w, e := loadWardrobe(s.db, me)
	if e != nil {
		return nil, e
	}
	return map[string]any{"invites": invites, "today": today(), "wardrobe": w, "prices": prices, "account": account, "profiles": profiles, "localDemo": localDemo, "me": me, "rooms": rooms, "catalog": s.catalog, "friends": friends}, nil
}

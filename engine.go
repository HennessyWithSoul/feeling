package main

import (
	"bytes"
	"crypto/rand"
	"embed"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"math/big"
	"net/http"
	"strings"
	"time"

	"github.com/dop251/goja"
)

//go:embed public/*.* public/cast public/games public/vendor games/*.js
var assets embed.FS

type game struct {
	info map[string]any
	call goja.Callable
	vm   *goja.Runtime
}

func (g *game) num(k string) int { n, _ := g.info[k].(float64); return int(n) }
func loadGames() (map[string]*game, []map[string]any) {
	libs := map[string]*game{}
	var catalog []map[string]any
	dirs, e := assets.ReadDir("public/games")
	must(e)
	for j := len(dirs) - 1; j >= 0; j-- {
		id := dirs[j].Name()
		info, e := assets.ReadFile("public/games/" + id + "/info.json")
		must(e)
		g := &game{vm: goja.New()}
		must(json.Unmarshal(info, &g.info))
		src, e := assets.ReadFile("games/" + id + ".js")
		must(e)
		g.info["id"] = id
		g.info["enabled"] = true
		must(g.vm.Set("randomInt", func(n int64) int64 { v, err := rand.Int(rand.Reader, big.NewInt(n)); must(err); return v.Int64() }))
		// Trusted local plugins expose named functions. Keep each JS global scope isolated.
		code := strings.ReplaceAll(strings.ReplaceAll(string(src), `import { randomInt } from "node:crypto";`, ""), "export function ", "function ")
		v, e := g.vm.RunString(code + `
 (function(op,input){
 const {state:s,seat:i,action:a,count:n,series}=JSON.parse(input)
 switch(op){
 case 'start':return JSON.stringify(start(n,series))
 case 'view':return JSON.stringify(view(s,i))
 case 'timeout':timeout(s,i);return JSON.stringify(s)
 case 'play':play(s,i,a);return JSON.stringify(s)
 case 'botPlay':play(s,i,a,true);return JSON.stringify(s)
 case 'bot':return JSON.stringify(bot(view(s,i),i,s.memory?.[i],s.known?.[i],s.plannedSlots))
 case 'observe':return JSON.stringify({...view(s,i),log:undefined,motions:undefined,memory:s.memory[i],known:s.known?.[i]??s.hands.map(()=>[null,null,null,null]),events:s.events??[],pile:s.pile})
 }
 })`)
		must(e)
		var ok bool
		g.call, ok = goja.AssertFunction(v)
		if !ok {
			panic(id)
		}
		libs[id] = g
		catalog = append(catalog, g.info)
	}
	return libs, catalog
}

type Room struct {
	Series      json.RawMessage       `json:"series,omitempty"`
	WaitFor     string                `json:"waitFor,omitempty"`
	WaitUntil   int64                 `json:"waitUntil,omitempty"`
	WaitStart   bool                  `json:"waitStart,omitempty"`
	Invites     map[string]invitation `json:"invites,omitempty"`
	Ready       []string              `json:"ready,omitempty"`
	ReturnAt    int64                 `json:"returnAt,omitempty"`
	RatingAfter []int                 `json:"ratingAfter,omitempty"`
	RatingDelta []int                 `json:"ratingDelta,omitempty"`
	MatchID     string                `json:"matchID,omitempty"`
	Ranked      bool                  `json:"ranked,omitempty"`

	DealUntil int64           `json:"dealUntil,omitempty"`
	Deadline  int64           `json:"deadline,omitempty"`
	Seats     []int           `json:"seats"`
	Owner     string          `json:"owner"`
	Exchange  *Exchange       `json:"exchange,omitempty"`
	ID        int             `json:"id"`
	Game      string          `json:"game"`
	Title     string          `json:"title"`
	Players   []any           `json:"players"`
	Practice  bool            `json:"practice"`
	Match     json.RawMessage `json:"match,omitempty"`
	Status    string          `json:"status,omitempty"`
	View      json.RawMessage `json:"view,omitempty"`
	AI        string          `json:"ai,omitempty"`
}

func (r Room) seat(name string) int {
	for i, p := range r.Players {
		if p == name {
			return i
		}
	}
	return -1
}
func (r Room) host() int {
	if r.Owner != "" {
		if i := r.seat(r.Owner); i >= 0 {
			return i
		}
	}
	for i, p := range r.Players {
		if _, ok := p.(string); ok {
			return i
		}
	}
	return -1
}
func (r Room) botID() float64 {
	n := 0.
	for _, p := range r.Players {
		if x, ok := p.(float64); ok && x > n {
			n = x
		}
	}
	return n + 1
}

type progress struct {
	NextRound json.RawMessage
	BotAfter  int64
	Steps     int
	Turn      int
	Done      bool
	Phase     string
}

func (r Room) stage() (s progress) {
	if r.Match != nil {
		must(json.Unmarshal(r.Match, &s))
	}
	return
}
func (g *game) run(op string, r Room, i int, a json.RawMessage) (json.RawMessage, error) {
	input, e := json.Marshal(map[string]any{"series": r.Series, "state": r.Match, "seat": i, "count": len(r.Players), "action": a})
	if e != nil {
		return nil, e
	}
	v, e := g.call(goja.Undefined(), g.vm.ToValue(op), g.vm.ToValue(string(input)))
	if e != nil {
		log.Printf("game %s %s: %v", r.Game, op, e)
		return nil, errors.New("操作无效，请检查回合和选牌")
	}
	return json.RawMessage(v.String()), nil
}

var client = &http.Client{Timeout: 2 * time.Second}

func predict(url string, obs []byte) (json.RawMessage, error) {
	res, e := client.Post(url, "application/json", bytes.NewReader(obs))
	if e != nil {
		return nil, e
	}
	defer res.Body.Close()
	if res.StatusCode != 200 {
		return nil, fmt.Errorf("AI HTTP %d", res.StatusCode)
	}
	b, e := io.ReadAll(io.LimitReader(res.Body, 4096))
	if e != nil || !json.Valid(b) {
		return nil, errors.New("AI response")
	}
	return b, nil
}
func caboBotReady(r Room, st progress, now time.Time) bool {
	if st.Phase == "choose" {
		// Give the previous player's move time to land before the bot draws.
		return now.UnixMilli() >= r.Deadline-turnLimit.Milliseconds()+1700
	}
	return now.UnixMilli() >= st.BotAfter
}

func (s *app) bots() {
	for range time.Tick(850 * time.Millisecond) {
		s.mu.Lock()
		rooms, e := s.rooms()
		if e != nil {
			log.Print(e)
		}
		for _, r := range rooms {
			if r.Match == nil {
				if _, err := s.checkLobby(r, time.Now()); err != nil {
					log.Print(err)
				}
				continue
			}
			st := r.stage()
			if st.Done {
				if r.returnToRoom(time.Now()) {
					if err := s.save(r); err != nil {
						log.Print(err)
					}
				}
				continue
			}
			if s.pending[r.ID] || st.Turn < 0 || st.Turn >= len(r.Players) {
				continue
			}
			if time.Now().UnixMilli() >= r.Deadline {
				if e := s.expire(r); e != nil {
					log.Print(e)
				}
				continue
			}
			if _, ok := r.Players[st.Turn].(float64); !ok {
				continue
			}
			if r.Game == "guandan" && time.Now().UnixMilli() < r.Deadline-turnLimit.Milliseconds()+1450 {
				continue
			}
			if r.Game == "cabo" && !caboBotReady(r, st, time.Now()) {
				continue
			}
			s.pending[r.ID] = true
			go s.move(r, st)
		}
		s.mu.Unlock()
	}
}
func (s *app) move(r Room, st progress) {
	s.mu.Lock()
	defer func() { delete(s.pending, r.ID); s.mu.Unlock() }()
	g := s.games[r.Game]
	i := st.Turn
	var action json.RawMessage
	var err error
	if s.ai != "" && r.Game == "cabo" && (st.Phase == "choose" || st.Phase == "drawn") {
		obs, e := g.run("observe", r, i, nil)
		if e != nil {
			log.Print(e)
			return
		}
		s.mu.Unlock()
		action, err = predict(s.ai, obs)
		s.mu.Lock()
		if err != nil {
			log.Printf("v7 fallback: %v", err)
		}
	}
	current, e := s.room(r.ID)
	if e != nil || !bytes.Equal(current.Match, r.Match) || current.Players[i] != r.Players[i] {
		return
	}
	r = current
	if time.Now().UnixMilli() >= r.Deadline {
		return
	}
	var updated json.RawMessage
	op := "play"
	if r.Game == "cabo" {
		op = "botPlay"
	}
	if action != nil {
		updated, err = g.run(op, r, i, action)
		if err == nil {
			r.AI = "v7"
		}
	}
	if updated == nil {
		action, err = g.run("bot", r, i, nil)
		if err == nil {
			updated, err = g.run(op, r, i, action)
		}
		if st.Phase == "choose" || st.Phase == "drawn" {
			r.AI = "策略"
		}
	}
	if err != nil {
		log.Print(err)
		return
	}
	r.advance(updated)
	if e = s.save(r); e != nil {
		log.Print(e)
	}
}

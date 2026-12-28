package main

import (
	"database/sql"
	"encoding/json"
	"errors"
	"math"
	"slices"
	"time"
)

type Look struct {
	Model  int `json:"model"`
	Body   int `json:"body"`
	Eyes   int `json:"eyes"`
	Face   int `json:"face"`
	Bottom int `json:"bottom"`
	Socks  int `json:"socks"`
	Skin   int `json:"skin"`
	Hair   int `json:"hair"`
	Color  int `json:"color"`
	Coat   int `json:"coat"`
	Hat    int `json:"hat"`
}

func today() string { return time.Now().In(time.FixedZone("UTC+8", 8*3600)).Format("2006-01-02") }

type wardrobe struct {
	PlayedDay  string   `json:"playedDay"`
	ClaimedDay string   `json:"claimedDay"`
	Coins      int      `json:"coins"`
	Owned      []string `json:"owned"`
	Look       Look     `json:"look"`
}

var prices = map[string]int{"bottom2": 100, "bottom5": 60, "socks2": 30, "coat2": 60, "coat3": 100, "coat4": 140, "hat1": 40, "hat2": 80, "hat3": 120, "hair2": 80}

type reader interface{ QueryRow(string, ...any) *sql.Row }

func loadWardrobe(q reader, name string) (wardrobe, error) {
	w := wardrobe{Coins: 100, Owned: []string{}, Look: Look{Hair: 1, Color: 1, Coat: 1, Bottom: 1}}
	var raw string
	err := q.QueryRow("SELECT data FROM wardrobes WHERE name=$1", name).Scan(&raw)
	if errors.Is(err, sql.ErrNoRows) {
		return w, nil
	}
	if err == nil {
		err = json.Unmarshal([]byte(raw), &w)
	}
	return w, err
}
func storeWardrobe(tx *sql.Tx, name string, w wardrobe) error {
	b, err := json.Marshal(w)
	if err != nil {
		return err
	}
	_, err = tx.Exec("INSERT INTO wardrobes(name,data) VALUES($1,$2) ON CONFLICT(name) DO UPDATE SET data=excluded.data", name, string(b))
	return err
}
func (s *app) dress(me string, a request) error {
	tx, e := s.db.Begin()
	if e != nil {
		return e
	}
	defer tx.Rollback()
	w, e := loadWardrobe(tx, me)
	if e != nil {
		return e
	}
	if a.Op == "claim" {
		day := today()
		if w.PlayedDay != day || w.ClaimedDay == day {
			return issue("今日奖励尚未解锁或已领取")
		}
		w.ClaimedDay = day
		w.Coins += 10
	} else if a.Op == "buy" {
		price, ok := prices[a.Item]
		if !ok || slices.Contains(w.Owned, a.Item) {
			return issue("商品不存在或已拥有")
		}
		if w.Coins < price {
			return issue("金币不足")
		}
		w.Coins -= price
		w.Owned = append(w.Owned, a.Item)
	} else {
		l := a.Look
		if l.Model < 0 || l.Model > 20 || l.Skin < 0 || l.Skin > 3 || l.Color < 0 || l.Color > 5 || l.Hair < 0 || l.Hair > 3 || l.Body < 0 || l.Body > 1 || l.Face < 0 || l.Face > 2 || l.Eyes < 0 || l.Eyes > 3 || l.Bottom < 0 || l.Bottom > 5 || l.Socks < 0 || l.Socks > 2 || l.Coat < 0 || l.Coat > 4 || l.Hat < 0 || l.Hat > 3 {
			return issue("无效造型")
		}
		for slot, n := range map[string]int{"bottom": l.Bottom, "socks": l.Socks, "hair": l.Hair, "coat": l.Coat, "hat": l.Hat} {
			id := slot + string(rune('0'+n))
			if prices[id] > 0 && !slices.Contains(w.Owned, id) {
				return issue("请先购买该装扮")
			}
		}
		w.Look = l
	}
	if e = storeWardrobe(tx, me, w); e != nil {
		return e
	}
	return tx.Commit()
}

func ratingChange(score int, win bool) int {
	t := math.Min(1, float64(score)/10000)
	if win {
		return int(math.Round(260 - 225*t))
	}
	return int(math.Round(25 - 115*t))
}

// Only the server's game transition can issue a reward. The receipt and
// updated room are written in the same transaction, including bot turns.
func award(tx *sql.Tx, r *Room) error {
	var g struct {
		Round   int
		Done    bool
		Scores  []int
		Winners []int
	}
	if err := json.Unmarshal(r.Match, &g); err != nil {
		return err
	}
	if !g.Done {
		return nil
	}
	res, e := tx.Exec("INSERT INTO receipts(matchid,roundno) VALUES($1,$2) ON CONFLICT DO NOTHING", r.MatchID, g.Round)
	if e != nil {
		return e
	}
	n, e := res.RowsAffected()
	if e != nil {
		return e
	}
	if n == 0 {
		// A repeated settlement may carry the pre-award room snapshot.
		// Keep the committed score changes, but allow seats to be vacated.
		var raw string
		if e = tx.QueryRow("SELECT data FROM rooms WHERE id=$1", r.ID).Scan(&raw); e != nil {
			return e
		}
		var saved Room
		if e = json.Unmarshal([]byte(raw), &saved); e != nil {
			return e
		}
		if saved.MatchID != r.MatchID {
			return issue("本场比赛已经结算")
		}
		r.RatingDelta, r.RatingAfter = saved.RatingDelta, saved.RatingAfter
		return nil
	}
	if r.Game == "cabo" {
		if e = awardCabo(tx, r, g.Scores); e != nil {
			return e
		}
	}
	for i, p := range r.Players {
		name, ok := p.(string)
		if !ok {
			continue
		}
		w, e := loadWardrobe(tx, name)
		if e != nil {
			return e
		}
		w.Coins += 20
		w.PlayedDay = today()
		if e = storeWardrobe(tx, name, w); e != nil {
			return e
		}
		if r.Game == "cabo" || !r.Ranked || len(g.Winners) == 0 {
			continue
		}
		win := slices.Contains(g.Winners, i)
		var score int
		if e = tx.QueryRow("SELECT COALESCE((SELECT score FROM ratings WHERE name=$1 AND game=$2),0)", name, r.Game).Scan(&score); e != nil {
			return e
		}
		if len(r.RatingDelta) == 0 {
			r.RatingDelta = make([]int, len(r.Players))
		}
		r.RatingDelta[i] = ratingChange(score, win)
		wins := 0
		if win {
			wins = 1
		}
		_, e = tx.Exec("INSERT INTO ratings(name,game,score,played,wins) VALUES($1,$2,$3,1,$4) ON CONFLICT(name,game) DO UPDATE SET score=excluded.score,played=ratings.played+1,wins=ratings.wins+excluded.wins", name, r.Game, score+r.RatingDelta[i], wins)
		if e != nil {
			return e
		}
	}
	return nil
}

type standing struct {
	Tier       string  `json:"tier,omitempty"`
	Draws      int     `json:"draws"`
	Solo       int     `json:"solo"`
	Samples    int     `json:"samples"`
	Weighted   float64 `json:"weighted"`
	Base       int     `json:"base"`
	lastPlayed int64
	Name       string `json:"name"`
	Score      int    `json:"score"`
	Played     int    `json:"played"`
	Wins       int    `json:"wins"`
	Rank       int    `json:"rank"`
}

func (s *app) ladder(id string) ([]standing, error) {
	if s.games[id] == nil {
		return nil, issue("未知游戏")
	}
	rows, e := s.db.Query(`SELECT r.name,r.score,r.played,r.wins,COALESCE(c.samples,0),COALESCE(c.solo,0),COALESCE(c.draws,0),COALESCE(c.share,0),COALESCE(c.last_played,0)
 FROM ratings r LEFT JOIN cabo_stats c ON r.name=c.name AND r.game='cabo'
 WHERE r.game=$1 ORDER BY r.score DESC,r.wins DESC,r.name`, id)
	if e != nil {
		return nil, e
	}
	defer rows.Close()
	list := []standing{}
	for rows.Next() {
		var v standing
		var share int
		if e = rows.Scan(&v.Name, &v.Score, &v.Played, &v.Wins, &v.Samples, &v.Solo, &v.Draws, &share, &v.lastPlayed); e != nil {
			return nil, e
		}
		v.Base = v.Score
		v.Weighted = float64(share) / winUnits
		list = append(list, v)
	}
	if id == "cabo" {
		calibrateCabo(list, time.Now())
	} else {
		calibrate(list)
	}
	return list, rows.Err()
}
func calibrate(list []standing) {
	// The final place in the top 5% anchors the display scale. Ties share rank.
	threshold := 0
	if len(list) >= 20 {
		threshold = list[len(list)/20-1].Score
	}
	scaleStandings(list, threshold)
}

func scaleStandings(list []standing, threshold int) {
	last, rank := -1, 0
	for i := range list {
		v := &list[i]
		if v.Score != last {
			last = v.Score
			rank = i + 1
		}
		v.Rank = rank
		if threshold > 0 {
			if v.Score >= threshold {
				v.Score = 10000 + v.Score - threshold
			} else {
				v.Score = int(float64(v.Score) * 10000 / float64(threshold))
			}
		}
	}
}

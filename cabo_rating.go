package main

import (
	"database/sql"
	"errors"
	"math"
	"slices"
	"time"
)

// Equal-strength payouts for four players, from first through fourth.
// Other table sizes interpolate by finishing percentile and scale by K.
var caboBands = []struct {
	floor  int
	tier   string
	payout [4]float64
}{
	{0, "青铜", [4]float64{225, 145, 65, 15}},
	{1000, "白银", [4]float64{180, 110, 40, 5}},
	{2500, "黄金", [4]float64{150, 80, 10, -20}},
	{4000, "铂金", [4]float64{120, 60, -10, -40}},
	{5500, "钻石", [4]float64{95, 40, -20, -60}},
	{7000, "星耀", [4]float64{75, 25, -25, -75}},
	{8500, "大师", [4]float64{60, 20, -30, -85}},
	{10000, "宗师", [4]float64{50, 15, -35, -95}},
	{12000, "传奇", [4]float64{40, 10, -40, -105}},
	{15000, "巅峰", [4]float64{30, 5, -45, -115}},
}

func caboBand(score int) int {
	for i := len(caboBands) - 1; i > 0; i-- {
		if score >= caboBands[i].floor {
			return i
		}
	}
	return 0
}

var caboK = [...]float64{0, 0, 100, 130, 150, 170, 190, 210, 230}

type caboPlayer struct {
	name   string
	points int
	rating float64
}

// Evaluate against the pre-match snapshot only. AI occupies a place and
// plays at even odds, so only human opponents adjust the expectation.
func caboChange(players []caboPlayer, i int) float64 {
	n := len(players)
	if n < 2 {
		return 0
	}
	p := players[i]
	ahead, tied, humans := 0, 1, 1
	adjustment := 0.0
	for j, q := range players {
		if i == j {
			continue
		}
		if q.points < p.points {
			ahead++
		} else if q.points == p.points {
			tied++
		}
		if q.name == "" {
			continue
		}
		humans++
		expected := 1 / (1 + math.Pow(10, (q.rating-p.rating)/4000))
		adjustment += 0.5 - expected
	}
	if tied == n {
		return 0
	}
	band := caboBands[caboBand(int(math.Round(p.rating)))]
	base := 0.0
	for place := ahead; place < ahead+tied; place++ {
		pos := 3 * float64(place) / float64(n-1)
		a := min(2, int(pos))
		base += band.payout[a] + (pos-float64(a))*(band.payout[a+1]-band.payout[a])
	}
	k := caboK[n]
	change := (base/float64(tied)*k/150 + k*adjustment/float64(n-1)) * float64(humans) / float64(n)
	if ahead == 0 {
		change = max(5, change)
	} else if band.floor < 2500 {
		change = max(1, change)
	}
	return math.Max(-p.rating, change)
}

// 840 is divisible by every possible winner count from 1 through 8.
const winUnits = 840

func awardCabo(tx *sql.Tx, r *Room, scores []int) error {
	r.Ranked = true
	if len(scores) != len(r.Players) || len(scores) < 2 || len(scores) > 8 {
		return errors.New("卡波结算人数与分数不符")
	}
	best := slices.Min(scores)
	winners := 0
	players := make([]caboPlayer, len(scores))
	for i, seat := range r.Players {
		if scores[i] == best {
			winners++
		}
		players[i].points = scores[i]
		name, human := seat.(string)
		if !human {
			continue
		}
		var score, carry int
		err := tx.QueryRow(`SELECT r.score,COALESCE(c.carry,0) FROM ratings r LEFT JOIN cabo_stats c ON r.name=c.name WHERE r.game='cabo' AND r.name=$1`, name).Scan(&score, &carry)
		if err != nil && err != sql.ErrNoRows {
			return err
		}
		players[i].name = name
		players[i].rating = float64(score) + float64(carry)/1000
	}
	draw := winners == len(scores)
	r.RatingDelta = make([]int, len(scores))
	r.RatingAfter = make([]int, len(scores))
	for i, p := range players {
		if p.name == "" {
			continue
		}
		won := !draw && p.points == best
		delta := caboChange(players, i)
		// Carry thousandths across matches so rounding never discards a tied share.
		milli := int(math.Round((p.rating + delta) * 1000))
		score := (milli + 500) / 1000
		r.RatingDelta[i] = score - int(math.Round(p.rating))
		r.RatingAfter[i] = score
		win, solo, draws, share := 0, 0, 0, 0
		if draw {
			draws = 1
		} else if won {
			win = 1
			share = winUnits / winners
			if winners == 1 {
				solo = 1
			}
		}
		_, err := tx.Exec(`INSERT INTO ratings(name,game,score,played,wins) VALUES($1,'cabo',$2,1,$3)
   ON CONFLICT(name,game) DO UPDATE SET score=excluded.score,played=ratings.played+1,wins=ratings.wins+excluded.wins`, p.name, score, win)
		if err != nil {
			return err
		}
		_, err = tx.Exec(`INSERT INTO cabo_stats(name,carry,samples,solo,draws,share,last_played) VALUES($1,$2,1,$3,$4,$5,$6)
   ON CONFLICT(name) DO UPDATE SET carry=excluded.carry,samples=cabo_stats.samples+1,
   solo=cabo_stats.solo+excluded.solo,draws=cabo_stats.draws+excluded.draws,
   share=cabo_stats.share+excluded.share,last_played=excluded.last_played`,
			p.name, milli-score*1000, solo, draws, share, time.Now().Unix())
		if err != nil {
			return err
		}
	}
	return nil
}

// Only active, established players determine the top-five-percent threshold.
func calibrateCabo(list []standing, now time.Time) {
	cutoff := now.Add(-30 * 24 * time.Hour).Unix()
	var active []int
	for _, p := range list {
		if p.Played >= 20 && p.lastPlayed >= cutoff {
			active = append(active, p.Score)
		}
	}
	threshold := 0
	if len(active) >= 100 {
		threshold = active[len(active)/20-1]
	}
	scaleStandings(list, threshold)
	for i := range list {
		list[i].Tier = caboBands[caboBand(list[i].Score)].tier
	}
}

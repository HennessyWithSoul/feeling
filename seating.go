package main

import "slices"

type Exchange struct {
	From int `json:"from"`
	To   int `json:"to"`
}

// Seats maps dense game indices to physical positions clockwise around the table.
func (r *Room) fillSeats() {
	if h := r.host(); h >= 0 {
		r.Owner = r.Players[h].(string)
	}
	for len(r.Seats) < len(r.Players) {
		place := 0
		if r.Game == "cabo" {
			for _, n := range []int{0, 4, 2, 6, 1, 5, 3, 7} {
				if !slices.Contains(r.Seats, n) {
					place = n
					break
				}
			}
		} else {
			for slices.Contains(r.Seats, place) {
				place++
			}
		}
		r.Seats = append(r.Seats, place)
	}
}
func (r *Room) setReady(name string, ready bool) {
	i := slices.Index(r.Ready, name)
	if ready && i < 0 {
		r.Ready = append(r.Ready, name)
	}
	if !ready && i >= 0 {
		r.Ready = slices.Delete(r.Ready, i, i+1)
	}
}
func (r *Room) unseat(i int) {
	if name, ok := r.Players[i].(string); ok {
		r.setReady(name, false)
	}
	r.Exchange = nil
	r.Seats = slices.Delete(r.Seats, i, i+1)
	r.Players = slices.Delete(r.Players, i, i+1)
}
func (r *Room) reposition(i, max int, a request) error {
	if r.Match != nil {
		return issue("开局后不能换座")
	}
	from, to := r.Seats[i], a.Index
	if to < 0 || to >= max || from == to {
		return issue("请选择其他座位")
	}
	j := slices.Index(r.Seats, to)
	if a.Op == "cancelSeat" || a.Op == "acceptSeat" {
		x := r.Exchange
		if x == nil || j < 0 || r.Players[j] != a.Name {
			return issue("换座请求已失效")
		}
		if x.From == to && x.To == from {
			if a.Op == "acceptSeat" {
				r.Seats[i], r.Seats[j] = to, from
			}
		} else if a.Op != "cancelSeat" || x.From != from || x.To != to {
			return issue("换座请求已失效")
		}
		r.Exchange = nil
		return nil
	}
	switch a.Op {
	case "sit":
		if j >= 0 {
			return issue("该座位已有人")
		}
		r.Seats[i] = to
	case "swapBot":
		if j < 0 {
			return issue("该座位已空出")
		}
		if _, ok := r.Players[j].(float64); !ok {
			return issue("该座位已有人")
		}
		r.Seats[i], r.Seats[j] = to, from
	case "askSeat":
		if j < 0 || r.Players[j] != a.Name {
			return issue("对方已换座")
		}
		if r.Exchange != nil {
			return issue("请等待本桌换座完成")
		}
		r.Exchange = &Exchange{from, to}
		return nil
	default:
		return issue("操作无效")
	}
	if x := r.Exchange; x != nil && (x.From == from || x.To == from) {
		r.Exchange = nil
	}
	return nil
}
func (r *Room) orderSeats() {
	r.Exchange = nil
	for i := 1; i < len(r.Seats); i++ {
		for j := i; j > 0 && r.Seats[j] < r.Seats[j-1]; j-- {
			r.Players[j], r.Players[j-1] = r.Players[j-1], r.Players[j]
			r.Seats[j], r.Seats[j-1] = r.Seats[j-1], r.Seats[j]
		}
	}
}

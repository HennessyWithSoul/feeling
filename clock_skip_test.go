package main

import "testing"

func TestSameSeatGetsFreshClockAfterSkip(t *testing.T) {
	r := Room{Deadline: 123}
	r.Match = []byte(`{"turn":1,"phase":"choose","steps":6}`)
	r.advance([]byte(`{"turn":1,"phase":"drawn","steps":6}`))
	if r.Deadline != 123 {
		t.Fatal("drawing reset clock")
	}
	r.advance([]byte(`{"turn":1,"phase":"choose","steps":7}`))
	if r.Deadline <= 123 {
		t.Fatal("consecutive turn did not reset clock")
	}
}

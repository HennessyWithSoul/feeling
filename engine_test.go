package main

import (
	"bytes"
	"encoding/json"
	"net/http/httptest"
	"os"
	"testing"
)

func TestGames(t *testing.T) {
	libs, _ := loadGames()
	for n := 2; n <= 8; n++ {
		g := libs["cabo"]
		r := Room{Game: "cabo", Players: make([]any, n)}
		var err error
		r.Match, err = g.run("start", r, 0, nil)
		must(err)
		calls := 0
		for j := 0; j < 400 && r.stage().Phase != "result"; j++ {
			st := r.stage()
			i := st.Turn
			var a json.RawMessage
			if url := os.Getenv("TEST_AI"); url != "" && (st.Phase == "choose" || st.Phase == "drawn") {
				obs, e := g.run("observe", r, i, nil)
				must(e)
				if bytes.Contains(obs, []byte(`"deck"`)) {
					t.Fatal("deck exposed")
				}
				a, e = predict(url, obs)
				if e != nil {
					t.Fatalf("n=%d %v", n, e)
				}
				calls++
			} else {
				a, err = g.run("bot", r, i, nil)
				must(err)
			}
			r.Match, err = g.run("play", r, i, a)
			if err != nil {
				t.Fatalf("n=%d %s %s %v", n, st.Phase, a, err)
			}
		}
		if r.stage().Phase != "result" {
			t.Fatal(n, "round not completed")
		}
		t.Log(n, "seats, v7 decisions", calls)
	}
}
func TestMigration(t *testing.T) {
	dsn := os.Getenv("TEST_IMPORT")
	if dsn == "" {
		t.Skip("requires empty test postgres database")
	}
	db, err := openDB("sqlite", ":memory:")
	must(err)
	defer db.Close()
	dst, err := openDB("postgres", dsn)
	must(err)
	defer dst.Close()
	libs, catalog := loadGames()
	s := &app{db: db, games: libs, catalog: catalog}
	_, err = s.auth(httptest.NewRecorder(), request{Op: "register", Name: "迁移玩家", Account: "Player100", Password: "testpass"})
	must(err)
	must(s.create("cabo", "测试", "迁移玩家"))
	must(migrate(db, dst))
	if migrate(db, dst) == nil {
		t.Fatal("non-empty import")
	}
	s.db = dst
	_, err = s.auth(httptest.NewRecorder(), request{Op: "login", Name: "迁移玩家", Account: "Player100", Password: "testpass"})
	must(err)
	must(s.create("guandan", "测试二", "迁移玩家"))
	r, err := s.rooms()
	must(err)
	if len(r) != 2 || r[0].ID >= r[1].ID {
		t.Fatal(r)
	}
}
func TestSQLiteLogin(t *testing.T) {
	d, err := openDB("sqlite", ":memory:")
	must(err)
	defer d.Close()
	s := &app{db: d}
	_, err = d.Exec("INSERT INTO users VALUES('test','salt',$1)", "9a4b27b73f0584047268acd22c51ebc091a8e3d7a3f7e8a6c7320d74bba774145ac2d8197778cf7a5911bbc03fa4b1b7e61639414de406860c1b3d2f62e1e7ae")
	must(err)
	_, err = s.auth(httptest.NewRecorder(), request{Op: "bind", Account: "legacy01", Name: "test", Password: "testpass"})
	must(err)
}

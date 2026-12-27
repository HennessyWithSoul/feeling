//go:build localdev

package main

import (
	"encoding/json"
	"fmt"
	"net"
	"net/http"
	"os"
	"regexp"
)

const localDemo = true

func mountLocalCast(mux *http.ServeMux) {
	const avatarDir = "public/avatars/bangdream"
	avatarFiles := http.FileServer(http.Dir(avatarDir))
	mux.Handle("/avatars/bangdream/", localOnly(http.StripPrefix("/avatars/bangdream/", avatarFiles), regexp.MustCompile(`^/avatars/bangdream/(manifest[.]json|[0-9]{2}_[a-zA-Z0-9_-]+[.]png)$`)))
	const dir = "genshin-models/.local-cast"
	raw, err := os.ReadFile(dir + "/names.json")
	var names []string
	if err != nil || json.Unmarshal(raw, &names) != nil || len(names) != 20 {
		return
	}
	data, _ := json.Marshal(append([]string{"自由装扮"}, names...))
	allowed := regexp.MustCompile(`^/(cast-names[.]js|local-cast/([1-9]|1[0-9]|20)([.](bin|json)|(-[0-9]+)?[.]webp))$`)
	local := func(next http.Handler) http.Handler { return localOnly(next, allowed) }
	mux.Handle("/local-cast/", local(http.StripPrefix("/local-cast/", http.FileServer(http.Dir(dir)))))
	mux.Handle("/cast-names.js", local(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/javascript; charset=utf-8")
		fmt.Fprintf(w, "export const localCast=true, names=%s;", data)
	})))
}

func localOnly(next http.Handler, allowed *regexp.Regexp) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		host, _, _ := net.SplitHostPort(r.Host)
		peer, _, _ := net.SplitHostPort(r.RemoteAddr)
		if (host != "127.0.0.1" && host != "localhost") || peer != "127.0.0.1" || r.Header.Get("X-Forwarded-For") != "" || r.Header.Get("Forwarded") != "" || !allowed.MatchString(r.URL.Path) {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Cross-Origin-Resource-Policy", "same-origin")
		w.Header().Set("Cache-Control", "private, no-store")
		next.ServeHTTP(w, r)
	})
}

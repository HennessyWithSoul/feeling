//go:build !localdev

package main

import "net/http"

const localDemo = false

func mountLocalCast(*http.ServeMux) {}

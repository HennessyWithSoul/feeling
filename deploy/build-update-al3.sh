#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
mkdir -p dist
stage=$(mktemp -d dist/update.XXXXXX)
trap 'rm -rf "$stage"' EXIT
CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -trimpath -ldflags="-s -w" -o "$stage/feeling-amd64" .
cp deploy/update-al3.sh ai/worker.py "$stage/"
(cd "$stage" && shasum -a 256 feeling-amd64 worker.py update-al3.sh > SHA256SUMS)
COPYFILE_DISABLE=1 tar -czf dist/feeling-update-al3.tar.gz -C "$stage" feeling-amd64 worker.py update-al3.sh SHA256SUMS

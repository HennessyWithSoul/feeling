#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
mkdir -p dist
for arch in amd64 arm64; do
 CGO_ENABLED=0 GOOS=linux GOARCH="$arch" go build -trimpath -ldflags="-s -w" -o "dist/feeling-$arch" .
done
COPYFILE_DISABLE=1 tar -czf dist/feeling-linux.tar.gz -C dist feeling-amd64 feeling-arm64 -C .. ai/setup.sh ai/worker.py deploy/feeling.env.example deploy/feeling.service deploy/feeling-ai.service deploy/install.sh lucide-LICENSE DEPLOY.md README.md

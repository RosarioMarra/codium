#!/usr/bin/env bash
# Installa nel server Piston i runtime usati da Codium.
set -euo pipefail
URL="${PISTON_URL:-http://localhost:2000/api/v2}"
for pkg in python:3.12.0 node:20.11.1 typescript:5.0.3 java:15.0.2 gcc:10.2.0 dotnet:5.0.201 go:1.16.2 rust:1.68.2 php:8.2.3 ruby:3.0.1 kotlin:1.8.20 swift:5.3.3 bash:5.2.0 sqlite3:3.36.0; do
  lang="${pkg%%:*}"; ver="${pkg##*:}"
  echo "→ $lang $ver"
  curl -s -X POST "$URL/packages" -H 'Content-Type: application/json' -d "{\"language\":\"$lang\",\"version\":\"$ver\"}" || true
  echo
done

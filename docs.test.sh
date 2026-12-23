#!/usr/bin/env bash
# Self-check for "ati docs": ./docs.test.sh
set -euo pipefail

ati="$(dirname "$(readlink -f "$0")")/install.sh"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
fail() { echo "FAIL: $1" >&2; exit 1; }

mkdir "$work/new" && cd "$work/new"
"$ati" docs angular nest >/dev/null
[[ "$(ls docs | xargs)" == "angular-coding-style.md backend-coding-style.md coding-style.md frontend-coding-style.md nest-coding-style.md testing.md" ]] || fail "wrong docs installed"
[[ "$(cat CLAUDE.md)" == "@AGENTS.md" ]] || fail "CLAUDE.md does not import AGENTS.md"
grep -q '{{' AGENTS.md && fail "template placeholder left in AGENTS.md"
for doc in docs/*; do grep -qF "($doc)" AGENTS.md || fail "$doc not linked"; done

echo "local edit" >> docs/testing.md
"$ati" docs <<< "n" >/dev/null 2>&1
grep -q "local edit" docs/testing.md || fail "declined overwrite still overwrote"
"$ati" docs <<< "y" >/dev/null 2>&1
grep -q "local edit" docs/testing.md && fail "accepted overwrite did not overwrite"

mkdir "$work/existing" && cd "$work/existing"
echo "mine" | tee AGENTS.md > CLAUDE.md
out="$("$ati" docs spring)"
[[ "$(cat AGENTS.md CLAUDE.md | xargs)" == "mine mine" ]] || fail "existing agent files changed"
[[ "$out" == *"docs/spring-coding-style.md](docs"* && "$out" == *"add this line so Claude"* ]] || fail "missing links not reported"

mkdir "$work/bad" && cd "$work/bad"
"$ati" docs angular nope 2>/dev/null && fail "unknown stack accepted"
[[ -z "$(ls -A)" ]] || fail "unknown stack left files behind"

echo "ok"

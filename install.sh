#!/usr/bin/env bash
# Install an ai-tools workflow or skill into ./.claude/ of the current directory.
#   ./install.sh --link   one-time: make "ati" available globally via ~/.local/bin
#   ati                   help
set -euo pipefail

tools_dir="$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")"
plugins=(ponytail@ponytail mattpocock-skills@claude-plugins-official)
brave=/var/lib/flatpak/app/com.brave.Browser/current/active/files/brave/brave

if [[ "${1:-}" == "--link" ]]; then
  mkdir -p ~/.local/bin
  ln -sfn "$tools_dir/install.sh" ~/.local/bin/ati
  echo "linked ~/.local/bin/ati -> $tools_dir/install.sh"
  exit 0
fi

if [[ -z "${1:-}" || "$1" == "-h" || "$1" == "--help" ]]; then
  cat <<'EOF'
usage:
  ati ls          list available workflows and skills
  ati <name>      install it into ./.claude/workflows/ or ./.claude/skills/ (diff + confirm before overwriting)
  ati rm <name>   remove it (confirm if locally modified)
  ati plugins     install ponytail + mattpocock-skills for this project only (local scope)
  ati mcp <name>  add an MCP server for this project only (local scope): playwright (Brave), angular
  ati --link      make "ati" available globally via ~/.local/bin
EOF
  exit 0
fi

if [[ "$1" == "plugins" ]]; then
  for plugin in "${plugins[@]}"; do
    claude plugin install "$plugin" --scope local
  done
  exit 0
fi

if [[ "$1" == "mcp" ]]; then
  case "${2:-}" in
    playwright) claude mcp add --scope local playwright -- npx -y @playwright/mcp@latest --executable-path "$brave" ;;
    angular) claude mcp add --scope local angular-cli -- npx -y @angular/cli mcp ;;
    *) echo "usage: ati mcp playwright|angular" >&2; exit 1 ;;
  esac
  exit 0
fi

if [[ "$1" == "ls" ]]; then
  for f in "$tools_dir"/*/; do
    name="$(basename "$f")"
    [[ -f "$f/$name.js" ]] && echo "  $name (workflow)"
    [[ -f "$f/SKILL.md" ]] && echo "  $name (skill)"
  done
  exit 0
fi

resolve() {
  name="$1"
  if [[ -f "$tools_dir/$name/$name.js" ]]; then
    src="$tools_dir/$name/$name.js"
    dest=".claude/workflows/$name.js"
  elif [[ -f "$tools_dir/$name/SKILL.md" ]]; then
    src="$tools_dir/$name"
    dest=".claude/skills/$name"
  else
    echo "no workflow or skill '$name' in $tools_dir" >&2
    exit 1
  fi
}

same() { diff -rq "$1" "$2" >/dev/null 2>&1; }

if [[ "$1" == "rm" ]]; then
  [[ -n "${2:-}" ]] || { echo "usage: ati rm <name>" >&2; exit 1; }
  resolve "$2"
  [[ -e "$dest" ]] || { echo "$dest not installed" >&2; exit 1; }
  if ! same "$src" "$dest"; then
    diff -ru "$src" "$dest" || true
    read -rp "$dest differs from ai-tools, remove anyway? [y/N] " answer
    [[ "$answer" == [yY] ]] || { echo "skipped"; exit 0; }
  fi
  rm -r "$dest"
  echo "removed $dest"
  exit 0
fi

resolve "$1"

if [[ -e "$dest" ]]; then
  if same "$src" "$dest"; then
    echo "$dest is up to date"
    exit 0
  fi
  diff -ru "$dest" "$src" || true
  read -rp "overwrite $dest? [y/N] " answer
  [[ "$answer" == [yY] ]] || { echo "skipped"; exit 0; }
fi

mkdir -p "$(dirname "$dest")"
rm -rf "$dest"
cp -r "$src" "$dest"
echo "installed $dest"

#!/bin/bash
# DAVID V1 — GitHub Auto-Push Script
# Requires GITHUB_PERSONAL_ACCESS_TOKEN (or GITHUB_TOKEN).
set -euo pipefail

REPO="${GITHUB_REPOSITORY:-DjamelDzd/Divid-The-last-Release}"
BRANCH="${GITHUB_BRANCH:-$(git branch --show-current)}"
TOKEN="${GITHUB_PERSONAL_ACCESS_TOKEN:-${GITHUB_TOKEN:-}}"

if [[ -z "$TOKEN" ]]; then
  echo "❌ GITHUB_PERSONAL_ACCESS_TOKEN is not set."
  exit 1
fi

if [[ ! "$REPO" =~ ^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$ ]]; then
  echo "❌ GITHUB_REPOSITORY must use the owner/repository format."
  exit 1
fi

for private_file in config.json fca-config.json account.txt .env; do
  if git ls-files --error-unmatch "$private_file" >/dev/null 2>&1; then
    echo "❌ Refusing to push: $private_file is still tracked by Git."
    exit 1
  fi
done

if [[ -z "$BRANCH" ]]; then
  echo "❌ Could not determine the current branch."
  exit 1
fi

ASKPASS="$(mktemp)"
trap 'rm -f "$ASKPASS"' EXIT
cat > "$ASKPASS" <<'EOF'
#!/bin/sh
case "$1" in
  *sername*) printf '%s\n' 'x-access-token' ;;
  *) printf '%s\n' "${GITHUB_PERSONAL_ACCESS_TOKEN:-${GITHUB_TOKEN}}" ;;
esac
EOF
chmod 700 "$ASKPASS"

GITHUB_PERSONAL_ACCESS_TOKEN="$TOKEN" \
GITHUB_TOKEN="$TOKEN" \
GIT_ASKPASS="$ASKPASS" \
GIT_TERMINAL_PROMPT=0 \
git -c credential.helper= push "https://github.com/${REPO}.git" "HEAD:${BRANCH}"
echo "✅ Pushed to github.com/${REPO} (${BRANCH})"

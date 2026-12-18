#!/usr/bin/env bash
# Shared helpers for the scripts in this folder.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TF_DIR="$ROOT/infra/terraform"
ANSIBLE_DIR="$ROOT/infra/ansible"

c_green=$'\e[32m'; c_red=$'\e[31m'; c_yellow=$'\e[33m'; c_blue=$'\e[34m'; c_bold=$'\e[1m'; c_off=$'\e[0m'
step() { echo; echo "${c_blue}${c_bold}==> $*${c_off}"; }
ok()   { echo "  ${c_green}✔${c_off} $*"; }
warn() { echo "  ${c_yellow}!${c_off} $*"; }
die()  { echo "  ${c_red}✘ $*${c_off}" >&2; exit 1; }

load_config() {
  [[ -f "$ROOT/config.env" ]] || die "config.env not found. Run: cp config.env.example config.env  and fill it in."
  set -a
  # shellcheck disable=SC1091
  source "$ROOT/config.env"
  set +a
  : "${GITHUB_REPO:=hisaab-devops}" "${GIT_BRANCH:=main}" "${AWS_REGION:=ap-south-1}" "${INSTANCE_TYPE:=t3.xlarge}"
  export GITHUB_REPO GIT_BRANCH AWS_REGION INSTANCE_TYPE
  for v in GITHUB_USER GITHUB_TOKEN DOCKERHUB_USER DOCKERHUB_TOKEN ADMIN_PASSWORD; do
    [[ -n "${!v:-}" && "${!v}" != *xxxx* && "${!v}" != your-* ]] || die "$v is not filled in config.env"
  done
}

server_ip() { terraform -chdir="$TF_DIR" output -raw public_ip 2>/dev/null; }
ssh_key()   { find "$TF_DIR/.keys" -name "*.pem" 2>/dev/null | head -1; }
remote()    { ssh -i "$(ssh_key)" -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null -o LogLevel=ERROR "ubuntu@$(server_ip)" "$@"; }

github_api() {
  local method=$1 path=$2; shift 2
  curl -sS -X "$method" -H "Authorization: Bearer $GITHUB_TOKEN" \
       -H "Accept: application/vnd.github+json" "https://api.github.com$path" "$@"
}

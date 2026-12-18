#!/usr/bin/env bash
# Shows what is already installed on your machine and what is missing.
#   ./scripts/check-tools.sh
source "$(dirname "$0")/lib.sh"

missing=0
check() {   # check <command> <required|optional> <version command>
  local cmd=$1 need=$2 ver=$3
  if command -v "$cmd" >/dev/null 2>&1; then
    printf "  ${c_green}✔${c_off} %-10s %s\n" "$cmd" "$(eval "$ver" 2>/dev/null | head -1)"
  elif [[ $need == required ]]; then
    printf "  ${c_red}✘${c_off} %-10s MISSING (required)\n" "$cmd"; missing=$((missing + 1))
  else
    printf "  ${c_yellow}-${c_off} %-10s not installed (optional, only for local testing)\n" "$cmd"
  fi
}

step "Environment"
if grep -qi microsoft /proc/version 2>/dev/null; then ok "Running inside WSL ($(. /etc/os-release && echo "$PRETTY_NAME"))"
elif [[ "$(uname)" == Linux ]]; then ok "Linux ($(. /etc/os-release && echo "$PRETTY_NAME"))"
else warn "$(uname) detected - these scripts are written for Ubuntu / WSL"; fi
if [[ "$ROOT" == /mnt/* ]]; then
  warn "Project is on the Windows drive ($ROOT). Move it into your WSL home (~/) or SSH keys will not work."
  missing=$((missing + 1))
else
  ok "Project folder: $ROOT"
fi

step "Required tools (run everything from here)"
check git       required "git --version"
check curl      required "curl --version | cut -d' ' -f1-2"
check jq        required "jq --version"
check ssh       required "ssh -V 2>&1"
check aws       required "aws --version"
check terraform required "terraform version | head -1"
check ansible   required "ansible --version | head -1"

step "Optional tools (local testing only)"
check docker  optional "docker --version"
check node    optional "node --version"
check kubectl optional "kubectl version --client 2>/dev/null | head -1"

step "Ansible collections"
if command -v ansible-galaxy >/dev/null; then
  for col in community.general ansible.posix; do
    if grep -q "$col" <<<"$(ansible-galaxy collection list "$col" 2>/dev/null)"; then ok "$col"
    else warn "$col missing  ->  ansible-galaxy collection install $col"; missing=$((missing + 1)); fi
  done
fi

step "AWS credentials"
if command -v aws >/dev/null && aws sts get-caller-identity >/dev/null 2>&1; then
  ok "Logged in as $(aws sts get-caller-identity --query Arn --output text)"
else
  warn "Not configured  ->  run: aws configure"; missing=$((missing + 1))
fi

step "config.env"
if [[ -f "$ROOT/config.env" ]]; then ok "found"; else warn "missing  ->  cp config.env.example config.env"; fi

echo
if (( missing > 0 )); then
  echo "${c_yellow}${c_bold}$missing thing(s) to fix.${c_off} Missing tools can be installed with: ./scripts/install-tools.sh"
  exit 1
fi
echo "${c_green}${c_bold}All good - you can run ./scripts/up.sh${c_off}"

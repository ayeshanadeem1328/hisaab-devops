#!/usr/bin/env bash
# Opens a shell on the EC2 server (or runs a command: ./scripts/ssh.sh kubectl get pods -A)
source "$(dirname "$0")/lib.sh"
[[ -n "$(ssh_key)" ]] || die "No server yet - run ./scripts/up.sh first"
if [[ $# -gt 0 ]]; then remote "$@"; else
  ssh -i "$(ssh_key)" -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null -o LogLevel=ERROR "ubuntu@$(server_ip)"
fi

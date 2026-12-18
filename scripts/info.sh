#!/usr/bin/env bash
# Prints all URLs again + a quick health overview of the server.
source "$(dirname "$0")/lib.sh"
server_ip >/dev/null || die "No server yet - run ./scripts/up.sh first"
terraform -chdir="$TF_DIR" output urls
step "Containers (Jenkins, SonarQube)"
remote "docker ps --format 'table {{.Names}}\t{{.Status}}'"
step "Kubernetes"
remote "kubectl get pods -n hisaab -o wide; echo; kubectl get pods -n monitoring"

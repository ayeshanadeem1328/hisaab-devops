#!/usr/bin/env bash
# Installs only the tools that are missing (Ubuntu 22.04/24.04 or WSL Ubuntu).
#   ./scripts/install-tools.sh
source "$(dirname "$0")/lib.sh"

have() { command -v "$1" >/dev/null 2>&1; }

step "Base packages"
sudo apt-get update -qq
sudo apt-get install -y -qq git curl jq unzip openssh-client gnupg software-properties-common lsb-release >/dev/null
ok "git, curl, jq, unzip, ssh"

if ! have terraform; then
  step "Terraform (HashiCorp apt repo)"
  curl -fsSL https://apt.releases.hashicorp.com/gpg | sudo gpg --dearmor -o /usr/share/keyrings/hashicorp.gpg --yes
  echo "deb [signed-by=/usr/share/keyrings/hashicorp.gpg] https://apt.releases.hashicorp.com $(lsb_release -cs) main" \
    | sudo tee /etc/apt/sources.list.d/hashicorp.list >/dev/null
  sudo apt-get update -qq && sudo apt-get install -y -qq terraform >/dev/null
fi
ok "$(terraform version | head -1)"

if ! have ansible; then
  step "Ansible (official PPA, includes community collections)"
  sudo add-apt-repository -y --update ppa:ansible/ansible >/dev/null
  sudo apt-get install -y -qq ansible >/dev/null
fi
ansible-galaxy collection install community.general ansible.posix >/dev/null
ok "$(ansible --version | head -1)"

if ! have aws; then
  step "AWS CLI v2"
  tmp=$(mktemp -d)
  curl -fsSL "https://awscli.amazonaws.com/awscli-exe-linux-x86_64.zip" -o "$tmp/awscliv2.zip"
  unzip -q "$tmp/awscliv2.zip" -d "$tmp" && sudo "$tmp/aws/install" >/dev/null
  rm -rf "$tmp"
fi
ok "$(aws --version)"

echo
echo "${c_green}${c_bold}Done.${c_off} Next: aws configure   then   ./scripts/check-tools.sh"

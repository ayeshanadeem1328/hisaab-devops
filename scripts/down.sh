#!/usr/bin/env bash
# Destroys the AWS server (stops all billing) and removes the GitHub webhook.
# Your GitHub repo and Docker Hub images are kept.
#   ./scripts/down.sh
source "$(dirname "$0")/lib.sh"
load_config

IP=$(server_ip || true)
if [[ -n ${IP:-} ]]; then
  step "Removing GitHub webhook for $IP"
  for id in $(github_api GET "/repos/$GITHUB_USER/$GITHUB_REPO/hooks" | jq -r --arg ip "$IP" '.[] | select(.config.url|contains($ip)) | .id'); do
    github_api DELETE "/repos/$GITHUB_USER/$GITHUB_REPO/hooks/$id" >/dev/null && ok "deleted hook $id"
  done
fi

step "Destroying AWS resources (Terraform)"
terraform -chdir="$TF_DIR" destroy -input=false -auto-approve \
  -var "owner=$GITHUB_USER" -var "aws_region=$AWS_REGION" -var "instance_type=$INSTANCE_TYPE"
rm -f "$ANSIBLE_DIR/inventory.ini"
ok "All AWS resources deleted. Run ./scripts/up.sh any time to rebuild everything."

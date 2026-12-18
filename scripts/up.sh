#!/usr/bin/env bash
# ONE command that builds everything:
#   GitHub repo  ->  AWS EC2 (Terraform)  ->  Docker, k3s, Prometheus, Grafana, SonarQube, Jenkins (Ansible)
#   ->  GitHub webhook  ->  first pipeline run.
# Safe to re-run: every step checks what already exists.
#   ./scripts/up.sh
source "$(dirname "$0")/lib.sh"
load_config
START=$(date +%s)

# ------------------------------------------------------------------ 1. GitHub
step "1/6  GitHub repository  ($GITHUB_USER/$GITHUB_REPO)"
code=$(github_api GET "/repos/$GITHUB_USER/$GITHUB_REPO" -o /dev/null -w '%{http_code}')
if [[ $code == 404 ]]; then
  github_api POST /user/repos -d "{\"name\":\"$GITHUB_REPO\",\"description\":\"Hisaab - 3-tier app with a complete DevOps pipeline\",\"private\":false}" >/dev/null
  ok "Created public repo https://github.com/$GITHUB_USER/$GITHUB_REPO"
elif [[ $code == 200 ]]; then
  ok "Repo already exists"
else
  die "GitHub API returned HTTP $code - check GITHUB_USER and GITHUB_TOKEN in config.env"
fi

cd "$ROOT"
[[ -d .git ]] || git init -q -b "$GIT_BRANCH"
git config user.name  >/dev/null || git config user.name "$GITHUB_USER"
git config user.email >/dev/null || git config user.email "$GITHUB_USER@users.noreply.github.com"
git remote get-url origin >/dev/null 2>&1 || git remote add origin "https://github.com/$GITHUB_USER/$GITHUB_REPO.git"
git add -A
git diff --cached --quiet || git commit -qm "Hisaab DevOps project"
git push -q "https://$GITHUB_USER:$GITHUB_TOKEN@github.com/$GITHUB_USER/$GITHUB_REPO.git" "HEAD:$GIT_BRANCH"
ok "Code pushed to $GIT_BRANCH"

# ------------------------------------------------------------------ 2. Terraform
step "2/6  AWS infrastructure (Terraform)"
aws sts get-caller-identity >/dev/null 2>&1 || die "AWS CLI is not logged in. Run: aws configure"
terraform -chdir="$TF_DIR" init -input=false -upgrade >/dev/null
terraform -chdir="$TF_DIR" apply -input=false -auto-approve \
  -var "owner=$GITHUB_USER" -var "aws_region=$AWS_REGION" -var "instance_type=$INSTANCE_TYPE"
IP=$(server_ip)
ok "Server: $IP"

step "3/6  Waiting for SSH on $IP"
for i in $(seq 1 40); do
  remote true 2>/dev/null && break
  [[ $i == 40 ]] && die "SSH did not come up"
  sleep 6
done
ok "SSH is up"

# ------------------------------------------------------------------ 3. Ansible
step "4/6  Configuring the server (Ansible) - first run takes ~15 minutes"
(cd "$ANSIBLE_DIR" && ansible-playbook site.yml)

# ------------------------------------------------------------------ 4. Webhook
step "5/6  GitHub webhook -> Jenkins"
HOOK_URL="http://$IP:8080/github-webhook/"
existing=$(github_api GET "/repos/$GITHUB_USER/$GITHUB_REPO/hooks" | jq -r --arg u "$HOOK_URL" '.[] | select(.config.url==$u) | .id')
# remove hooks that point at an old server IP
for old in $(github_api GET "/repos/$GITHUB_USER/$GITHUB_REPO/hooks" | jq -r --arg u "$HOOK_URL" '.[] | select((.config.url|test("/github-webhook/$")) and .config.url!=$u) | .id'); do
  github_api DELETE "/repos/$GITHUB_USER/$GITHUB_REPO/hooks/$old" >/dev/null && warn "Removed stale webhook $old"
done
if [[ -z $existing ]]; then
  github_api POST "/repos/$GITHUB_USER/$GITHUB_REPO/hooks" \
    -d "{\"name\":\"web\",\"active\":true,\"events\":[\"push\"],\"config\":{\"url\":\"$HOOK_URL\",\"content_type\":\"json\"}}" >/dev/null
  ok "Webhook created: $HOOK_URL"
else
  ok "Webhook already in place"
fi

# ------------------------------------------------------------------ 5. First build
step "6/6  Triggering the first pipeline run"
J="http://$IP:8080"
jar=$(mktemp)
crumb=$(curl -fsS -c "$jar" -u "admin:$ADMIN_PASSWORD" "$J/crumbIssuer/api/json" | jq -r '.crumbRequestField + ":" + .crumb')
curl -fsS -b "$jar" -u "admin:$ADMIN_PASSWORD" -H "$crumb" -X POST "$J/job/hisaab-cicd/build" -o /dev/null
rm -f "$jar"
ok "Build started - watch it at $J/job/hisaab-cicd/"

MINS=$(( ($(date +%s) - START) / 60 ))
cat <<EOF

${c_green}${c_bold}Everything is up (${MINS} min).${c_off}  Login for Jenkins / SonarQube / Grafana:  admin / (ADMIN_PASSWORD from config.env)

  Jenkins       $J
  SonarQube     http://$IP:9000
  Grafana       http://$IP:30300      (dashboard: "Hisaab — 3-Tier Application Overview")
  Prometheus    http://$IP:30090
  Alertmanager  http://$IP:30093
  Hisaab app    http://$IP:30080      (live after the first pipeline run, ~8-10 min)
  GitHub        https://github.com/$GITHUB_USER/$GITHUB_REPO

  SSH           ./scripts/ssh.sh
  Load test     ./scripts/load-test.sh      (shows autoscaling in Grafana)
  Tear down     ./scripts/down.sh           (stops AWS billing)
EOF

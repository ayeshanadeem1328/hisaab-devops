#!/usr/bin/env bash
# Sends heavy traffic to the API for a few minutes so you can watch the
# Horizontal Pod Autoscaler add pods (kubectl + Grafana) - great for report screenshots.
#   ./scripts/load-test.sh            (default 180 seconds)
#   ./scripts/load-test.sh 300
source "$(dirname "$0")/lib.sh"
DURATION=${1:-180}

step "Starting 4 load generators inside the cluster for ${DURATION}s"
remote "for i in 1 2 3 4; do
  kubectl -n hisaab run loadgen-\$i --image=busybox:1.36 --restart=Never --labels=app=loadgen -- \
    sh -c 'end=\$((\$(date +%s)+$DURATION)); while [ \$(date +%s) -lt \$end ]; do wget -q -O- http://hisaab-backend:5000/api/groups >/dev/null; done' >/dev/null
done"
ok "Load running. Open Grafana > Hisaab dashboard, and watch below:"

end=$(( $(date +%s) + DURATION + 60 ))
while [[ $(date +%s) -lt $end ]]; do
  echo; date '+%H:%M:%S'
  remote "kubectl -n hisaab get hpa hisaab-backend --no-headers; kubectl -n hisaab get pods -l app=hisaab-backend --no-headers | awk '{print \"   \" \$1, \$3}'"
  sleep 15
done

step "Cleaning up load generators"
remote "kubectl -n hisaab delete pod -l app=loadgen --ignore-not-found >/dev/null"
ok "Done. The HPA scales back down after ~5 minutes of low CPU."

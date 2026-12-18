# Hisaab — a 3-tier app with a complete DevOps pipeline

**Hisaab** (حساب) is a shared-expense ledger for hostel rooms, trips and flatmates: open a *khata*, add people,
write expenses, and Hisaab works out who pays whom with the fewest transfers.
The app is the vehicle; the project is the platform around it: one command provisions AWS, configures
every tool, and from then on every `git push` is tested, scanned, deployed to Kubernetes, browser-tested
and monitored automatically.

```
 git push ─► GitHub ─┬─► GitHub Actions: unit tests · build · Terraform/K8s validation · Trivy → Security tab
                     │
                     └─► webhook ─► Jenkins (EC2)
                                     1 Unit tests (Jest, coverage)
                                     2 SonarQube analysis ─► 3 Quality Gate        ← security: code level
                                     4 Trivy secrets + IaC scan
                                     5 Build images (parallel)
                                     6 Trivy image scan (fail on fixable CRITICAL) ← security: image level
                                     7 Push to Docker Hub
                                     8 Deploy to k3s Kubernetes (rolling, zero downtime)
                                     9 Smoke test  ─► 10 Selenium E2E tests
                                     ✘ any failure after deploy ─► automatic rollback
                                                    │
                          Prometheus ◄── scrapes ───┘  nginx · API · PostgreSQL · Jenkins · cluster
                              │
                          Grafana dashboards  +  Alertmanager alerts
```

## Tools used

| Requirement | Tool | Where |
|---|---|---|
| Version control | Git + GitHub | whole repo |
| Containerization | Docker (multi-stage, non-root images) | `app/*/Dockerfile` |
| Orchestration | Kubernetes (k3s) — Deployments, StatefulSet, HPA, NetworkPolicy | `k8s/` |
| Infrastructure provisioning | Terraform (EC2, Elastic IP, security group, SSH key) | `infra/terraform/` |
| Configuration management | Ansible (7 roles, idempotent) | `infra/ansible/` |
| CI/CD | Jenkins (Configuration-as-Code) + GitHub Actions | `Jenkinsfile`, `jenkins/`, `.github/workflows/` |
| Testing | Jest (unit/API) + Selenium (E2E in real Chromium) | `app/backend/tests/`, `tests/e2e/` |
| Monitoring | Prometheus + Grafana (+ Alertmanager) | `k8s/40-*`, `k8s/41-*`, `monitoring/` |
| Security | SonarQube (code) + Trivy (images, secrets, IaC) | `sonar-project.properties`, `Jenkinsfile` |

## Architecture

| Tier | Tech | Kubernetes object | Metrics |
|---|---|---|---|
| Presentation | React 18 (Vite) on nginx-unprivileged | Deployment ×2, NodePort 30080 | nginx-prometheus-exporter sidecar |
| Business | Node.js 20 + Express REST API | Deployment ×2–6 (HPA on CPU) | `/metrics` via prom-client |
| Data | PostgreSQL 16 | StatefulSet + 2 Gi PVC, NetworkPolicy | postgres-exporter sidecar |

## Quick start

From Ubuntu or **WSL Ubuntu** (keep the project inside your Linux home folder, not `/mnt/c`):

```bash
./scripts/check-tools.sh        # what's installed / missing
./scripts/install-tools.sh      # installs only what's missing
aws configure                   # your AWS access key
cp config.env.example config.env && nano config.env
./scripts/up.sh                 # ~20 minutes, then everything is live
```

| Script | What it does |
|---|---|
| `up.sh` | Creates the GitHub repo, pushes code, Terraform → Ansible → webhook → first build |
| `down.sh` | Destroys all AWS resources (stops billing) |
| `info.sh` | URLs + health of containers and pods |
| `ssh.sh` | Shell on the server, or `./scripts/ssh.sh kubectl get pods -A` |
| `load-test.sh` | Generates load to demonstrate autoscaling |

Run the app locally without any cloud: `docker compose up --build` → http://localhost:8080

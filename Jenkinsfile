// Hisaab - CI/CD pipeline
// GitHub push -> unit tests -> SonarQube + Quality Gate -> Trivy (IaC + secrets)
// -> build images -> Trivy image scan -> push to Docker Hub -> deploy to Kubernetes
// -> smoke test -> Selenium end-to-end tests -> automatic rollback if anything after deploy fails.

pipeline {
    agent any

    options {
        timestamps()
        ansiColor('xterm')
        disableConcurrentBuilds()
        timeout(time: 45, unit: 'MINUTES')
        buildDiscarder(logRotator(numToKeepStr: '20'))
    }

    environment {
        BACKEND_IMAGE  = "${env.DOCKERHUB_USER}/hisaab-backend"
        FRONTEND_IMAGE = "${env.DOCKERHUB_USER}/hisaab-frontend"
        TRIVY_VERSION  = '0.58.1'
        CACHE_DIR      = '/var/jenkins_home/.cache'
        NAMESPACE      = 'hisaab'
    }

    stages {
        stage('Checkout') {
            steps {
                checkout scm
                script {
                    env.SHORT_SHA = sh(script: 'git rev-parse --short HEAD', returnStdout: true).trim()
                    env.IMAGE_TAG = "${env.BUILD_NUMBER}-${env.SHORT_SHA}"
                    env.DOCKER_GID = sh(script: 'stat -c %g /var/run/docker.sock', returnStdout: true).trim()
                    currentBuild.description = "image tag ${env.IMAGE_TAG}"
                }
                sh 'rm -rf reports build && mkdir -p reports/screenshots build "$CACHE_DIR/npm" "$CACHE_DIR/sonar" "$CACHE_DIR/trivy"'
            }
        }

        stage('Unit Tests') {
            steps {
                sh '''
                  # mounted at the same path the Sonar scanner uses, so lcov.info paths line up
                  docker run --rm -u 1000:1000 \
                    -v "$WORKSPACE":/usr/src -w /usr/src/app/backend \
                    -v "$CACHE_DIR/npm":/tmp/.npm -e npm_config_cache=/tmp/.npm -e HOME=/tmp \
                    node:20-alpine sh -c "npm ci --no-audit --no-fund && npm test"
                '''
            }
            post {
                always {
                    junit allowEmptyResults: true, testResults: 'app/backend/reports/junit-backend.xml'
                    recordCoverage(tools: [[parser: 'COBERTURA', pattern: 'app/backend/coverage/cobertura-coverage.xml']],
                                   sourceDirectories: [[path: 'app/backend/src']])
                }
            }
        }

        stage('SonarQube Analysis') {
            steps {
                withSonarQubeEnv('sonarqube') {
                    sh '''
                      docker run --rm --network host -u 1000:1000 \
                        -v "$WORKSPACE":/usr/src -w /usr/src \
                        -v "$CACHE_DIR/sonar":/tmp/sonar -e SONAR_USER_HOME=/tmp/sonar \
                        -e SONAR_HOST_URL="$SONAR_HOST_URL" -e SONAR_TOKEN="$SONAR_AUTH_TOKEN" \
                        sonarsource/sonar-scanner-cli \
                        -Dsonar.working.directory=/usr/src/.scannerwork -Dsonar.projectVersion="$IMAGE_TAG"
                    '''
                }
            }
        }

        stage('Quality Gate') {
            steps {
                timeout(time: 5, unit: 'MINUTES') {
                    waitForQualityGate abortPipeline: true
                }
            }
        }

        stage('Trivy: Secrets & IaC Scan') {
            steps {
                sh '''
                  docker run --rm -u 1000:1000 \
                    -v "$WORKSPACE":/src -w /src -v "$CACHE_DIR/trivy":/tmp/trivy \
                    aquasec/trivy:$TRIVY_VERSION fs --cache-dir /tmp/trivy \
                    --scanners vuln,secret,misconfig --severity HIGH,CRITICAL \
                    --skip-dirs app/backend/node_modules --skip-dirs app/frontend/node_modules \
                    --format template --template "@/contrib/html.tpl" -o reports/trivy-fs-iac.html .
                '''
            }
        }

        stage('Build Images') {
            parallel {
                stage('Backend image') {
                    steps {
                        sh '''
                          docker build -t "$BACKEND_IMAGE:$IMAGE_TAG" \
                            --label org.opencontainers.image.revision="$GIT_COMMIT" \
                            --label org.opencontainers.image.version="$IMAGE_TAG" app/backend
                        '''
                    }
                }
                stage('Frontend image') {
                    steps {
                        sh '''
                          docker build -t "$FRONTEND_IMAGE:$IMAGE_TAG" \
                            --label org.opencontainers.image.revision="$GIT_COMMIT" \
                            --label org.opencontainers.image.version="$IMAGE_TAG" app/frontend
                        '''
                    }
                }
            }
        }

        stage('Trivy: Image Scan') {
            steps {
                sh '''
                  trivy() {
                    docker run --rm -u 1000:1000 --group-add "$DOCKER_GID" \
                      -v /var/run/docker.sock:/var/run/docker.sock \
                      -v "$WORKSPACE":/src -w /src -v "$CACHE_DIR/trivy":/tmp/trivy \
                      aquasec/trivy:$TRIVY_VERSION image --cache-dir /tmp/trivy "$@"
                  }
                  for svc in backend frontend; do
                    IMAGE="$DOCKERHUB_USER/hisaab-$svc:$IMAGE_TAG"
                    # full HIGH+CRITICAL report for the project report
                    trivy --severity HIGH,CRITICAL --format template --template "@/contrib/html.tpl" \
                          -o "reports/trivy-$svc.html" "$IMAGE"
                    trivy --severity HIGH,CRITICAL --format json -o "reports/trivy-$svc.json" "$IMAGE"
                    # security gate: stop the release if a CRITICAL CVE with an available fix exists
                    trivy --severity CRITICAL --ignore-unfixed --exit-code 1 --quiet "$IMAGE"
                  done
                '''
            }
        }

        stage('Push to Docker Hub') {
            steps {
                withCredentials([usernamePassword(credentialsId: 'dockerhub', usernameVariable: 'DH_USER', passwordVariable: 'DH_TOKEN')]) {
                    sh '''
                      echo "$DH_TOKEN" | docker login -u "$DH_USER" --password-stdin
                      for IMAGE in "$BACKEND_IMAGE" "$FRONTEND_IMAGE"; do
                        docker tag "$IMAGE:$IMAGE_TAG" "$IMAGE:latest"
                        docker push "$IMAGE:$IMAGE_TAG"
                        docker push "$IMAGE:latest"
                      done
                    '''
                }
            }
        }

        stage('Deploy to Kubernetes') {
            steps {
                sh '''
                  mkdir -p build/k8s
                  for f in k8s/*.yaml; do
                    sed -e "s|__DOCKERHUB_USER__|$DOCKERHUB_USER|g" \
                        -e "s|__IMAGE_TAG__|$IMAGE_TAG|g" \
                        -e "s|__GIT_COMMIT__|$GIT_COMMIT|g" "$f" > "build/$f"
                  done
                  kubectl apply -f build/k8s/
                '''
                script { env.DEPLOYED = 'true' }
                sh '''
                  kubectl -n $NAMESPACE rollout status statefulset/hisaab-db --timeout=180s
                  kubectl -n $NAMESPACE rollout status deployment/hisaab-backend --timeout=240s
                  kubectl -n $NAMESPACE rollout status deployment/hisaab-frontend --timeout=180s
                  kubectl -n $NAMESPACE get pods,svc,hpa -o wide
                '''
            }
        }

        stage('Smoke Test') {
            steps {
                sh '''
                  for i in $(seq 1 30); do
                    VERSION=$(curl -fs "$APP_URL/api/version" | jq -r .version || true)
                    if [ "$VERSION" = "$IMAGE_TAG" ] && curl -fs "$APP_URL/api/health" | grep -q '"db":"up"'; then
                      echo "Live version $VERSION is healthy"; exit 0
                    fi
                    echo "waiting for $IMAGE_TAG (live: ${VERSION:-none})"; sleep 5
                  done
                  exit 1
                '''
            }
        }

        stage('Selenium E2E Tests') {
            steps {
                sh '''
                  docker build -t hisaab-e2e:latest tests/e2e
                  docker run --rm --network host --shm-size=1g -u 1000:1000 \
                    -e BASE_URL="$APP_URL" -e BUILD_TAG="$IMAGE_TAG" \
                    -v "$WORKSPACE/reports":/reports \
                    hisaab-e2e:latest
                '''
            }
            post {
                always {
                    junit allowEmptyResults: true, testResults: 'reports/junit-e2e.xml'
                }
            }
        }
    }

    post {
        always {
            archiveArtifacts artifacts: 'reports/**', allowEmptyArchive: true
            publishHTML(target: [reportName: 'Trivy Security Reports', reportDir: 'reports',
                                 reportFiles: 'trivy-backend.html,trivy-frontend.html,trivy-fs-iac.html',
                                 reportTitles: 'Backend image,Frontend image,Secrets & IaC',
                                 keepAll: true, alwaysLinkToLastBuild: true, allowMissing: true])
        }
        failure {
            script {
                if (env.DEPLOYED == 'true') {
                    echo 'Release failed after deploy - rolling back to the previous version'
                    sh '''
                      kubectl -n $NAMESPACE rollout undo deployment/hisaab-backend || true
                      kubectl -n $NAMESPACE rollout undo deployment/hisaab-frontend || true
                      kubectl -n $NAMESPACE rollout status deployment/hisaab-backend --timeout=180s || true
                    '''
                }
            }
        }
        success {
            echo "Hisaab ${env.IMAGE_TAG} is live at ${env.APP_URL}"
        }
        cleanup {
            sh 'docker image prune -f >/dev/null 2>&1 || true'
        }
    }
}

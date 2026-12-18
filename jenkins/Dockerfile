# Jenkins with everything the Hisaab pipeline needs baked in.
# Built and started on the server by Ansible (roles/jenkins).
FROM jenkins/jenkins:lts-jdk21

USER root
# Docker CLI + buildx (talks to the host's Docker through the mounted socket)
COPY --from=docker:27-cli /usr/local/bin/docker /usr/local/bin/docker
COPY --from=docker:27-cli /usr/local/libexec/docker/cli-plugins/docker-buildx /usr/local/libexec/docker/cli-plugins/docker-buildx
# kubectl to deploy to k3s
ARG KUBECTL_VERSION=v1.31.4
RUN curl -fsSLo /usr/local/bin/kubectl "https://dl.k8s.io/release/${KUBECTL_VERSION}/bin/linux/amd64/kubectl" \
    && chmod +x /usr/local/bin/kubectl \
    && apt-get update && apt-get install -y --no-install-recommends jq gettext-base \
    && rm -rf /var/lib/apt/lists/*

USER jenkins
# skip the setup wizard; allow Trivy HTML reports to render with their CSS
ENV JAVA_OPTS="-Djenkins.install.runSetupWizard=false -Dhudson.model.DirectoryBrowserSupport.CSP=" \
    CASC_JENKINS_CONFIG=/var/jenkins_conf/casc.yaml

COPY plugins.txt /usr/share/jenkins/ref/plugins.txt
RUN jenkins-plugin-cli --plugin-file /usr/share/jenkins/ref/plugins.txt

COPY casc.yaml /var/jenkins_conf/casc.yaml

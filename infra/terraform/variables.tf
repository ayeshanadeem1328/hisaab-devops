variable "aws_region" {
  description = "AWS region. ap-south-1 (Mumbai) is the closest region to Pakistan."
  type        = string
  default     = "ap-south-1"
}

variable "owner" {
  description = "Your name / GitHub username, used for tags and resource names."
  type        = string
}

variable "instance_type" {
  description = "Jenkins + SonarQube + k3s + Prometheus/Grafana all run on this one machine. 16 GB RAM is comfortable."
  type        = string
  default     = "t3.xlarge"
}

variable "root_volume_gb" {
  description = "Disk size. Docker images + SonarQube + Prometheus data need room."
  type        = number
  default     = 40
}

variable "web_allowed_cidr" {
  description = "Who may open Jenkins / SonarQube / Grafana / the app. 0.0.0.0/0 is needed for GitHub webhooks to reach Jenkins."
  type        = string
  default     = "0.0.0.0/0"
}

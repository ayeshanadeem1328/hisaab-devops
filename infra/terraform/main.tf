locals {
  name  = "hisaab-${lower(var.owner)}"
  my_ip = "${chomp(data.http.my_ip.response_body)}/32"

  # port => what runs there (used to build the security group rules)
  web_ports = {
    8080  = "Jenkins (also receives GitHub webhooks)"
    9000  = "SonarQube"
    30080 = "Hisaab app (Kubernetes NodePort)"
    30300 = "Grafana"
    30090 = "Prometheus"
    30093 = "Alertmanager"
  }
}

# ---------- lookups ----------
data "http" "my_ip" {
  url = "https://checkip.amazonaws.com"
}

data "aws_vpc" "default" {
  default = true
}

data "aws_ami" "ubuntu" {
  most_recent = true
  owners      = ["099720109477"] # Canonical

  filter {
    name   = "name"
    values = ["ubuntu/images/hvm-ssd-gp3/ubuntu-noble-24.04-amd64-server-*"]
  }
  filter {
    name   = "virtualization-type"
    values = ["hvm"]
  }
}

# ---------- SSH key: generated here, private half saved locally for Ansible ----------
resource "tls_private_key" "ssh" {
  algorithm = "ED25519"
}

resource "aws_key_pair" "this" {
  key_name   = "${local.name}-key"
  public_key = tls_private_key.ssh.public_key_openssh
}

resource "local_sensitive_file" "private_key" {
  content         = tls_private_key.ssh.private_key_openssh
  filename        = "${path.module}/.keys/${local.name}.pem"
  file_permission = "0400"
}

# ---------- firewall ----------
resource "aws_security_group" "this" {
  name        = "${local.name}-sg"
  description = "Hisaab DevOps server"
  vpc_id      = data.aws_vpc.default.id

  ingress {
    description = "SSH only from the machine that ran terraform"
    from_port   = 22
    to_port     = 22
    protocol    = "tcp"
    cidr_blocks = [local.my_ip]
  }

  dynamic "ingress" {
    for_each = local.web_ports
    content {
      description = ingress.value
      from_port   = ingress.key
      to_port     = ingress.key
      protocol    = "tcp"
      cidr_blocks = [var.web_allowed_cidr]
    }
  }

  egress {
    description = "All outbound (apt, Docker Hub, GitHub)"
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = { Name = "${local.name}-sg" }
}

# ---------- the server ----------
resource "aws_instance" "this" {
  ami                    = data.aws_ami.ubuntu.id
  instance_type          = var.instance_type
  key_name               = aws_key_pair.this.key_name
  vpc_security_group_ids = [aws_security_group.this.id]

  root_block_device {
    volume_size = var.root_volume_gb
    volume_type = "gp3"
    encrypted   = true
  }

  metadata_options {
    http_tokens = "required" # IMDSv2 only
  }

  # a newer Ubuntu AMI must never make Terraform destroy and rebuild the running server
  lifecycle {
    ignore_changes = [ami]
  }

  tags = { Name = "${local.name}-server" }
}

# Static public IP so Jenkins URL + GitHub webhook survive a stop/start
resource "aws_eip" "this" {
  instance = aws_instance.this.id
  domain   = "vpc"
  tags     = { Name = "${local.name}-eip" }
}

# ---------- hand-off to Ansible ----------
resource "local_file" "inventory" {
  filename = "${path.module}/../ansible/inventory.ini"
  content = templatefile("${path.module}/templates/inventory.tpl", {
    public_ip  = aws_eip.this.public_ip
    private_ip = aws_instance.this.private_ip
    key_path   = abspath(local_sensitive_file.private_key.filename)
  })
}

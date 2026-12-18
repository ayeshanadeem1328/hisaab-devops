output "public_ip" {
  value = aws_eip.this.public_ip
}

output "ssh_command" {
  value = "ssh -i ${abspath(local_sensitive_file.private_key.filename)} ubuntu@${aws_eip.this.public_ip}"
}

output "urls" {
  value = {
    app          = "http://${aws_eip.this.public_ip}:30080"
    jenkins      = "http://${aws_eip.this.public_ip}:8080"
    sonarqube    = "http://${aws_eip.this.public_ip}:9000"
    grafana      = "http://${aws_eip.this.public_ip}:30300"
    prometheus   = "http://${aws_eip.this.public_ip}:30090"
    alertmanager = "http://${aws_eip.this.public_ip}:30093"
  }
}

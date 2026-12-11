variable "name_prefix" { type = string }
variable "vpc_id" { type = string }
variable "public_subnet_ids" { type = list(string) }
variable "private_subnet_ids" { type = list(string) }
variable "app_security_group" { type = string }
variable "alb_security_group" { type = string }

resource "aws_lb" "this" {
  name               = "${var.name_prefix}-alb"
  load_balancer_type = "application"
  subnets            = var.public_subnet_ids
  security_groups    = [var.alb_security_group]
}

resource "aws_lb_target_group" "api" {
  name     = "${var.name_prefix}-api"
  port     = 3001
  protocol = "HTTP"
  vpc_id   = var.vpc_id
  health_check { path = "/v1/health/ready" }
}

resource "aws_lb_listener" "http" {
  load_balancer_arn = aws_lb.this.arn
  port              = 80
  protocol          = "HTTP"
  default_action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.api.arn
  }
}

# ECS/EC2 service wiring is intentionally minimal; finalize during deploy setup.
output "alb_dns_name" { value = aws_lb.this.dns_name }
output "api_target_group_arn" { value = aws_lb_target_group.api.arn }

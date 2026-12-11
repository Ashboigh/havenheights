variable "aws_region" { type = string }
variable "environment" { type = string }
variable "name_prefix" { type = string }
variable "vpc_cidr" { type = string }
variable "db_username" { type = string }
variable "db_password" { type = string sensitive = true }

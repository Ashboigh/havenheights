module "network" {
  source      = "../../modules/network"
  name_prefix = var.name_prefix
  vpc_cidr    = var.vpc_cidr
}

module "data" {
  source             = "../../modules/data"
  name_prefix        = var.name_prefix
  vpc_id             = module.network.vpc_id
  private_subnet_ids = module.network.private_subnet_ids
  db_username        = var.db_username
  db_password        = var.db_password
  app_security_group = module.network.app_security_group_id
  environment        = var.environment
}

module "app" {
  source             = "../../modules/app"
  name_prefix        = var.name_prefix
  vpc_id             = module.network.vpc_id
  public_subnet_ids  = module.network.public_subnet_ids
  private_subnet_ids = module.network.private_subnet_ids
  app_security_group = module.network.app_security_group_id
  alb_security_group = module.network.alb_security_group_id
}

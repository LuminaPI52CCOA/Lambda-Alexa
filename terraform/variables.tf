variable "aws_region" {
  description = "Região da AWS para deploy das Lambdas (padrão us-east-1 do AWS Academy)"
  type        = string
  default     = "us-east-1"
}

variable "function_name" {
  description = "Nome da função Lambda da Skill Alexa"
  type        = string
  default     = "lumina-alexa-skill"
}

variable "resumo_function_name" {
  description = "Nome da função Lambda de Resumo Diário (Gemini)"
  type        = string
  default     = "lumina-resumo-diario"
}

variable "backend_url" {
  description = "URL base do Backend Spring Boot na EC2 (ex: http://SEU_IP_EC2:8080)"
  type        = string
  default     = "http://localhost:8080"
}

variable "service_email" {
  description = "E-mail de serviço para login técnico da Lambda no backend"
  type        = string
  default     = "john@doe.com"
}

variable "service_password" {
  description = "Senha de serviço para login técnico da Lambda no backend"
  type        = string
  default     = "123456"
  sensitive   = true
}

variable "alexa_skill_id" {
  description = "Skill ID gerado no Alexa Developer Console (ex: amzn1.ask.skill.xxxx). Deixe vazio para autorizar qualquer skill da sua conta."
  type        = string
  default     = ""
}

variable "gemini_api_key" {
  description = "Chave da API do Google Gemini para geração do resumo falado"
  type        = string
  default     = ""
  sensitive   = true
}

variable "gemini_models" {
  description = "Lista separada por vírgula de modelos Gemini em ordem de prioridade"
  type        = string
  default     = "gemini-3.5-flash-lite,gemini-3.5-flash"
}

variable "gemini_timeout_ms" {
  description = "Timeout interno em milissegundos por tentativa na Gemini API"
  type        = number
  default     = 3000
}

variable "resumo_total_budget_ms" {
  description = "Orçamento total em milissegundos para tentativas de geração na Lambda Resumo Diário"
  type        = number
  default     = 3900
}

variable "resumo_lambda_timeout" {
  description = "Timeout em segundos da AWS Lambda de Resumo Diário"
  type        = number
  default     = 6
}

variable "resumo_invoke_timeout_ms" {
  description = "Timeout rígido em milissegundos usado pela Lambda Alexa ao invocar a Lambda Resumo Diário"
  type        = number
  default     = 4200
}

variable "log_retention_days" {
  description = "Dias de retenção dos logs no CloudWatch"
  type        = number
  default     = 14
}

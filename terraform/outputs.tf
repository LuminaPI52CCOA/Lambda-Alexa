output "lambda_arn" {
  description = "ARN da função Lambda para configurar no Endpoint do Alexa Developer Console"
  value       = aws_lambda_function.alexa_skill.arn
}

output "function_name" {
  description = "Nome da função Lambda da Skill Alexa criada"
  value       = aws_lambda_function.alexa_skill.function_name
}

output "resumo_lambda_arn" {
  description = "ARN da função Lambda de Resumo Diário (Gemini)"
  value       = aws_lambda_function.resumo_diario.arn
}

output "resumo_function_name" {
  description = "Nome da função Lambda de Resumo Diário criada"
  value       = aws_lambda_function.resumo_diario.function_name
}

output "role_arn" {
  description = "ARN da LabRole utilizada"
  value       = data.aws_iam_role.lab_role.arn
}

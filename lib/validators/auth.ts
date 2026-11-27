import { z } from "zod"

export const MIN_PASSWORD_LENGTH = 8
const minimumPasswordMessage = `Пароль должен содержать минимум ${MIN_PASSWORD_LENGTH} символов`

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Введите корректный email"),
  password: z.string().min(MIN_PASSWORD_LENGTH, minimumPasswordMessage),
})

export type LoginInput = z.infer<typeof loginSchema>

export const newPasswordSchema = z.string()
  .min(MIN_PASSWORD_LENGTH, minimumPasswordMessage)
  .max(72, "Пароль слишком длинный")
  .refine((password) => new TextEncoder().encode(password).length <= 72, "Пароль слишком длинный")

export const changePasswordSchema = z.object({
  password: newPasswordSchema,
  confirmation: z.string(),
}).refine(({ password, confirmation }) => password === confirmation, {
  path: ["confirmation"], message: "Пароли не совпадают",
})

export type ChangePasswordInput = z.infer<typeof changePasswordSchema>

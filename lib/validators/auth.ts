import { z } from "zod"

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Введите корректный email"),
  password: z.string().min(8, "Пароль должен содержать минимум 8 символов"),
})

export type LoginInput = z.infer<typeof loginSchema>

export const newPasswordSchema = z.string()
  .min(12, "Введите не менее 12 символов")
  .max(72, "Пароль слишком длинный")
  .refine((password) => new TextEncoder().encode(password).length <= 72, "Пароль слишком длинный")

export const changePasswordSchema = z.object({
  password: newPasswordSchema,
  confirmation: z.string(),
}).refine(({ password, confirmation }) => password === confirmation, {
  path: ["confirmation"], message: "Пароли не совпадают",
})

export type ChangePasswordInput = z.infer<typeof changePasswordSchema>

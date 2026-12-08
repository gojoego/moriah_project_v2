import { z } from "zod";
import { newPasswordSchema } from "./auth";

export const forgotPasswordSchema = z.object({
    email: z
        .string()
        .trim()
        .toLowerCase()
        .pipe(z.email("Invalid email address")),
});

export const resetPasswordSchema = z.object({
    token: z
        .string()
        .trim()
        .regex(/^[a-f0-9]{64}$/, "Invalid or expired reset token"),
    
    password: newPasswordSchema,
});
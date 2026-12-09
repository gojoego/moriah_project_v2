import { z } from "zod";

export const newPasswordSchema = z.string()
    .min(8, "Passwords must be 8 characters or more")
    .refine(value => Buffer.byteLength(value, "utf8") <= 72, "Password must be at most 72 UTF-8 bytes");

const emailSchema = z.string().trim().toLowerCase().pipe(z.email("Invalid email address"));

export const requestSignupCodeSchema = z.object({ email: emailSchema });

export const signupSchema = z.object({
    email: emailSchema,
    verificationCode: z.string().trim().regex(/^[a-f0-9]{32}$/).optional(),

    password: newPasswordSchema,

    displayName: z
        .string()
        .trim()
        .min(1, "Display name is required")
        .max(50, "Display name must be 50 characters or less"),
    
    acceptedTerms: z.literal(true), 

    ageConfirmed: z.literal(true), 
});

export const loginSchema = z.object({
    email: z
        .string()
        .trim()
        .toLowerCase()
        .pipe(z.email("Invalid email address")),

    password: z
        .string()
        .min(1, "Password is required"),
});

export type SignupInput = z.infer<typeof signupSchema>;
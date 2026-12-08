import { z } from "zod";

export const updateDisplayNameSchema = z.object({
    displayName: z
        .string()
        .trim()
        .min(1, "Display name is required")
        .max(50, "Display name must be 50 characters or fewer"),
});

export type UpdateDisplayNameInput =
    z.infer<typeof updateDisplayNameSchema>;

export const deleteAccountSchema = z.strictObject({
    password: z.string().min(1).refine(value => Buffer.byteLength(value, "utf8") <= 72),
    remembrances: z.enum(["delete", "preserve"]),
});

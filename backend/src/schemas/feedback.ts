import { z } from "zod";

export const feedbackSchema = z.strictObject({
    category: z.enum(["feature_request", "bug_report", "design_usability", "accessibility", "resource_guide", "general"]),
    // PostgreSQL char_length counts code points, including supplementary characters.
    message: z.string().trim().refine(value => {
        const length = Array.from(value).length;
        return length >= 10 && length <= 2000 && !value.includes("\0");
    }),
    contact_email: z.string().trim().pipe(z.email()).nullish(),
    contact_consent: z.boolean().default(false),
}).refine(data => data.contact_consent === (data.contact_email != null));

export type FeedbackInput = z.infer<typeof feedbackSchema>;

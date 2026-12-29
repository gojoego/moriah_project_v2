import { z } from "zod";
import { adminPaginationSchema } from "./admin";
import { requestSignupCodeSchema } from "./auth";

export const registrationMode = z.strictObject({ mode: z.enum(["open", "invite_only", "closed"]) });
export type RegistrationMode = z.infer<typeof registrationMode>["mode"];
export const signupApproval = z.strictObject({
    email: requestSignupCodeSchema.shape.email.refine(email => email.length <= 254),
});
export const approvalPage = z.strictObject({ offset: adminPaginationSchema.shape.offset });

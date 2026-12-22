import { insertFeedback } from "../db/queries/feedback";
import { feedbackSchema } from "../schemas/feedback";

export async function submitFeedback(userId: string, body: unknown) {
    const result = feedbackSchema.safeParse(body);
    if (!result.success) return false;
    await insertFeedback(userId, result.data);
    return true;
}

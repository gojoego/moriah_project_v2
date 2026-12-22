import { pool } from "..";
import type { FeedbackInput } from "../../schemas/feedback";

export async function insertFeedback(userId: string, input: FeedbackInput) {
    await pool.query(
        `INSERT INTO public.feedback (user_id, category, message, contact_email, contact_consent)
         VALUES ($1, $2, $3, $4, $5)`,
        [userId, input.category, input.message, input.contact_email ?? null, input.contact_consent],
    );
}

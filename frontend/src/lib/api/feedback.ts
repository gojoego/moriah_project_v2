import { API_BASE_URL, handleResponse } from "./client";

interface Feedback {
    category: string;
    message: string;
    contact_email: string | null;
    contact_consent: boolean;
}

export async function submitFeedback(token: string, feedback: Feedback) {
    const response = await fetch(`${API_BASE_URL}/api/feedback`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(feedback),
    });
    return handleResponse<{ success: true }>(response);
}

import type { NextFunction, Response } from "express";
import type { AuthRequest } from "../types/auth";
import { submitFeedback } from "../services/feedbackService";

export async function createFeedbackController(req: AuthRequest, res: Response, next: NextFunction) {
    if (!req.user) return res.status(401).json({ error: "Unauthorized" });
    try {
        if (!await submitFeedback(req.user.id, req.body)) {
            return res.status(400).json({ error: "Check the category, message and contact preferences." });
        }
        return res.status(201).json({ success: true });
    } catch {
        // Database diagnostics can contain the submitted row.
        next(new Error("Feedback submission failed"));
    }
}

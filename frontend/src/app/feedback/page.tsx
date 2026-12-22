"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ROUTES } from "@/constants/routes";
import { useAuth } from "@/hooks/useAuth";
import { getToken } from "@/lib/auth";
import { ApiError } from "@/lib/api/client";
import { submitFeedback } from "@/lib/api/feedback";

const categories = {
    feature_request: "Feature request",
    bug_report: "Report a bug",
    design_usability: "Design or usability",
    accessibility: "Accessibility",
    resource_guide: "Resource guide feedback",
    general: "General feedback",
};

export default function FeedbackPage() {
    const { isLoading, sessionToken, user } = useAuth();
    const router = useRouter();

    useEffect(() => {
        if (!isLoading && !sessionToken) router.replace(ROUTES.LOGIN);
    }, [isLoading, sessionToken, router]);

    if (isLoading || !sessionToken || !user) return <p role="status">Loading…</p>;
    return <FeedbackForm key={user.id} token={sessionToken} />;
}

function FeedbackForm({ token }: { token: string }) {
    const [pending, setPending] = useState(false);
    const [error, setError] = useState("");
    const [sent, setSent] = useState(false);

    async function onSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (pending) return;
        const form = event.currentTarget;
        const data = new FormData(form);
        const category = String(data.get("category") ?? "");
        const message = String(data.get("message") ?? "").trim();
        const email = String(data.get("email") ?? "").trim();
        const consent = data.has("consent");
        setSent(false);
        const length = Array.from(message).length;
        if (length < 10 || length > 2000) {
            form.querySelector("textarea")?.focus();
            return setError("Please enter a feedback message between 10 and 2,000 characters.");
        }
        if (email && !consent) {
            form.querySelector<HTMLInputElement>("#consent")?.focus();
            return setError("Please give consent to be contacted or remove your email address.");
        }
        if (consent && !z.email().safeParse(email).success) {
            form.querySelector<HTMLInputElement>("#email")?.focus();
            return setError("Enter a valid contact email or leave both contact fields blank.");
        }
        const sessionError = "Your session has changed or expired. Please sign in again before submitting.";
        if (getToken() !== token) return setError(sessionError);
        setError("");
        setPending(true);
        try {
            await submitFeedback(token, { category, message, contact_email: email || null, contact_consent: consent });
            form.reset();
            setSent(true);
        } catch (err) {
            setError(err instanceof ApiError && err.status === 401
                ? sessionError
                : "We couldn’t submit your feedback. Please try again.");
        } finally {
            setPending(false);
        }
    }

    return (
        <div className="mx-auto max-w-2xl space-y-6 px-6 py-12">
            <h1 className="font-display text-4xl md:text-5xl">Share your feedback</h1>
            <p>Help us create a more supportive and welcoming community. Your feedback helps shape the future of the Moriah Project.</p>
            <p className="text-sm text-muted-foreground">
                Your feedback is private and is not published to the community. This form is not monitored for urgent support.
            </p>
            <form onSubmit={onSubmit} onChange={() => { setSent(false); setError(""); }}>
                <fieldset disabled={pending} className="min-w-0 space-y-5 rounded-xl border bg-card p-5 shadow-sm">
                    <div className="space-y-2">
                        <label htmlFor="category">Category (required)</label>
                        <select required id="category" name="category" defaultValue=""
                            className="block w-full rounded-md border bg-card p-2">
                            <option value="" disabled>Choose a category</option>
                            {Object.entries(categories).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                        </select>
                    </div>
                    <div className="space-y-2">
                        <label htmlFor="message">Feedback message (required)</label>
                        <Textarea required id="message" name="message" rows={6} aria-describedby="length" />
                        <p id="length" className="text-sm text-muted-foreground">10 to 2,000 characters</p>
                    </div>
                    <div className="space-y-2">
                        <label htmlFor="email">Contact email (optional)</label>
                        <Input type="email" id="email" name="email" autoComplete="email" />
                    </div>
                    <label className="flex items-start gap-3">
                        <input type="checkbox" name="consent" id="consent" className="mt-1 size-4 shrink-0" />
                        The Moriah Project may contact me about this feedback at the email above.
                    </label>
                    {error && <p role="alert" className="text-destructive">{error}</p>}
                    <Button type="submit" disabled={pending}>{pending ? "Submitting…" : "Submit feedback"}</Button>
                    <p role="status">{sent ? "Thank you for sharing your feedback." : pending ? "Sending feedback…" : ""}</p>
                </fieldset>
            </form>
        </div>
    );
}

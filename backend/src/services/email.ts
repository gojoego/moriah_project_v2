import { Resend } from "resend";

export async function sendPasswordResetEmail(
    email: string,
    resetUrl: string,
): Promise<void>  {
    const apiKey = process.env.RESEND_API_KEY;
    const fromEmail = process.env.RESEND_FROM_EMAIL;

    if (!apiKey) {
        throw new Error("RESEND_API_KEY is not configured");
    }

    if (!fromEmail) {
        throw new Error("RESEND_FROM_EMAIL is not configured")
    }

    const resend = new Resend(apiKey);

    try {
        const { error } = await resend.emails.send({
            from: fromEmail,
            to: email,
            subject: "Reset your Moriah Project password",
            text:
                [
                    "You requested a password reset.",
                    "",
                    "Reset your password here:",
                    "",
                    resetUrl,
                    "",
                    "If you did not request this, you can safely ignore this email.",
                ].join("\n"),
            html:
                `
                    <p>You requested a password reset.</p>

                    <p>
                        <a href="${resetUrl}">
                            Reset your password
                        </a>
                    </p>

                    <p>If you did not request this, you can safely ignore this email.</p>
                `
        });
        if (!error) return;
    } catch {
        // Provider failures can contain recipient or message details.
    }
    throw new Error("Email provider rejected password reset email");
}

export async function sendSignupCodeEmail(email: string, code: string): Promise<void> {
    const key = process.env.RESEND_API_KEY;
    const from = process.env.RESEND_FROM_EMAIL;
    if (!key || !from) throw new Error("Signup mail is not configured");

    try {
        const { error } = await new Resend(key).emails.send({
            from,
            to: email,
            subject: "Verify your Moriah Project email",
            text: `Your verification code is ${code}. It expires in 30 minutes. If you did not request this, ignore this email.`,
        });
        if (!error) return;
    } catch {
        // Do not expose provider metadata or challenge contents to application logs.
    }
    throw new Error("Email provider rejected signup verification");
}

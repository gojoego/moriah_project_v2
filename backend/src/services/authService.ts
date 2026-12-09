import bcrypt from "bcrypt";
import crypto from "crypto";
import { setTimeout as delay } from "node:timers/promises";
import { 
    createUser,
    storeSignupChallenge,
    hasValidPasswordResetToken,
    getUserByEmail,
    setPasswordResetToken, 
    resetUserPassword    
} from "../db/queries/users";
import { signToken } from "../utils/jwt";
import { SignupInput } from "../schemas/auth";
import { sendPasswordResetEmail, sendSignupCodeEmail } from "../services/email";
import { CURRENT_TERMS_VERSION } from "../constants/legal";
import { isBetaEmailAllowed } from "../utils/betaAllowList";

function isUniqueViolation(error: unknown): boolean {
    return (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "23505"
    );
}

function hashSignupCode(code: string) {
    return crypto.createHash("sha256").update(code).digest("hex");
}

export async function requestSignupCode(email: string) {
    const responseFloor = delay(300);
    try {
        if (!isBetaEmailAllowed(email) || await getUserByEmail(email)) return;

        const code = crypto.randomBytes(16).toString("hex");
        if (await storeSignupChallenge(email, hashSignupCode(code))) {
            try {
                await sendSignupCodeEmail(email, code);
            } catch {
                console.error("Signup verification delivery failed");
            }
        }
    } catch {
        console.error("Signup verification request failed");
    } finally {
        await responseFloor;
    }
}

export async function signupService({
    email, 
    password,
    displayName,
    verificationCode,
}: SignupInput) {
    if (!isBetaEmailAllowed(email)) {
        return {
            status: "invite_only" as const,
        };
    }

    if (!verificationCode) return { status: "invalid_verification" as const };

    try {
        const hashedPassword = await bcrypt.hash(password, 10);

        const acceptedAt = new Date();
        
        const newUser = await createUser({
            email: email, 
            password: hashedPassword, 
            displayName: displayName,
            termsAcceptedAt: acceptedAt,
            termsVersion: CURRENT_TERMS_VERSION,
            ageAttestedAt: acceptedAt,
            signupTokenHash: hashSignupCode(verificationCode),
        });

        if (!newUser) return { status: "invalid_verification" as const };

        const token = signToken({ id: newUser.id, sessionVersion: newUser.session_version });
        
        return {
            status: "success" as const,
            user: {
                id: newUser.id,
                email: newUser.email,
                displayName: newUser.display_name, 
                role: newUser.role,
            },
            token,        
        };        
    } catch(error) {
        if (isUniqueViolation(error)) {
            return {
                status: "duplicate_email" as const,
            };
        }
        throw error;        
    }

}

// A missing account still incurs the same bcrypt cost as an existing account.
const dummyPasswordHash = "$2b$10$8uw2Of4gRfyIzHkLnLg28OCS9UFFzthmdmagPB6Ndn4J2.TmH/T/K";

export async function loginService(email: string, password: string) {
    const user = await getUserByEmail(email);
    const overlong = Buffer.byteLength(password, "utf8") > 72;
    const isValid = await bcrypt.compare(
        overlong ? "invalid-password" : password,
        overlong ? dummyPasswordHash : user?.password ?? dummyPasswordHash,
    );

    if (!user || overlong || !isValid) {
        return { status: "invalid_credentials" as const };
    }

    const token = signToken({ id: user.id, sessionVersion: user.session_version });

    return {
        token: token, 
        status: "success" as const 
    }
}

const GENERIC_RESET_MESSAGE = "If an account exists, a password reset email has been sent.";

export async function forgotPasswordService(email: string) {
    const responseFloor = delay(300);
    const user = await getUserByEmail(email);

    if (user) {
        try {
            const frontendUrl = process.env.FRONTEND_URL;
            if (!frontendUrl) throw new Error("Reset URL is not configured");

            const token = crypto.randomBytes(32).toString("hex");
            const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
            const resetUrl = new URL("/auth/reset-password", frontendUrl);
            resetUrl.hash = new URLSearchParams({ token }).toString();
            const updatedUser = await setPasswordResetToken(user.id, token, expiresAt);
            if (updatedUser) await sendPasswordResetEmail(user.email, resetUrl.href);
        } catch {
            console.error("Password recovery delivery failed");
        }
    }

    await responseFloor;
    return { message: GENERIC_RESET_MESSAGE };
}

export async function resetPasswordService(
    token: string, 
    password: string
){
    const updatedUser = await hasValidPasswordResetToken(token)
        ? await resetUserPassword(token, await bcrypt.hash(password, 10))
        : null;

    if (!updatedUser){
        return {
            status: "invalid_token" as const,
            message: "Invalid or expired reset token",
        };
    }
    
    return {
        status: "success" as const,
        message: "Password reset successful",
    }
}
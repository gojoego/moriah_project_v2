import { withSignupAccess } from "./registration";
import { pool } from "..";
import crypto from "crypto";
import { UserRole } from "../../types/roles";
import { CreateUserInput } from "../../types/user"

type SessionAccount = { id: string; role: UserRole; session_version: string };

export async function getSessionAccount(id: string): Promise<SessionAccount | undefined> {
    const result = await pool.query<SessionAccount>(
        "SELECT id, role, session_version FROM users WHERE id = $1", [id],
    );
    return result.rows[0];
}

export async function revokeAccountSessions(id: string, sessionVersion: string) {
    // A delayed logout cannot revoke the new generation created by another security change.
    await pool.query(
        "UPDATE users SET session_version = gen_random_uuid() WHERE id = $1 AND session_version = $2",
        [id, sessionVersion],
    );
}

export async function getUserById(id:string) {
    const result = await pool.query(
        `
        SELECT 
            id, 
            display_name, 
            email, 
            role 
        FROM users
        WHERE id = $1
        `,
        [id]
    );

    return result.rows[0];
}

export async function getUserByEmail(email: string){
    const result = await pool.query(
        `
        SELECT 
            id, 
            display_name, 
            email,
            password,
            role,
            session_version
        FROM users
        WHERE email = $1
        `,
        [email]
    );

    return result.rows[0];
}

export async function storeSignupChallenge(email: string, tokenHash: string) {
    return withSignupAccess(email, async client => {
        const result = await client.query(
            `INSERT INTO public.signup_email_challenges (email, token_hash, expires_at)
             SELECT $1, $2, now() + interval '30 minutes'
             WHERE NOT EXISTS (SELECT FROM public.users WHERE email = $1)
             ON CONFLICT (email) DO UPDATE
             SET token_hash = EXCLUDED.token_hash, expires_at = EXCLUDED.expires_at
             WHERE signup_email_challenges.expires_at <= now() + interval '29 minutes'`,
            [email, tokenHash],
        );
        return result.rowCount === 1;
    });
}

export async function createUser({
    email, 
    password, 
    displayName,
    termsAcceptedAt, 
    termsVersion,
    ageAttestedAt,
    signupTokenHash
}: CreateUserInput){
    return withSignupAccess(email, async client => {
        const result = await client.query(
            `
            WITH verified AS (
                DELETE FROM public.signup_email_challenges
                WHERE email = $1 AND token_hash = $7 AND expires_at > clock_timestamp()
                RETURNING email
            )
            INSERT INTO users (
                email,
                password,
                display_name,
                terms_accepted_at,
                terms_version,
                age_attested_at
            )
            SELECT email, $2, $3, $4, $5, $6 FROM verified
            RETURNING id, email, display_name, role, session_version
            `,
            [
                email,
                password,
                displayName,
                termsAcceptedAt,
                termsVersion,
                ageAttestedAt,
                signupTokenHash
            ]
        );

        return result.rows[0];
    });
}

export async function setPasswordResetToken(
    userId: string, 
    token: string, 
    expiresAt: Date
) {
    const tokenHash = crypto
        .createHash("sha256")
        .update(token)
        .digest("hex");

        const result = await pool.query(
            `
            UPDATE users 
            SET password_reset_token_hash = $1,
                password_reset_expires_at = $2
            WHERE id = $3 
            RETURNING id, email    
            `,
            [tokenHash, expiresAt, userId]
        );

        return result.rows[0] ?? null;
}

export async function hasValidPasswordResetToken(token: string): Promise<boolean> {
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const result = await pool.query(
        `SELECT 1 FROM users
         WHERE password_reset_token_hash = $1 AND password_reset_expires_at > NOW()
         LIMIT 1`,
        [tokenHash],
    );
    return result.rows.length > 0;
}

export async function resetUserPassword(
    token: string, 
    hashedPassword: string
) {
    const tokenHash = crypto
        .createHash("sha256")
        .update(token)
        .digest("hex");

    const result = await pool.query(
        `
        UPDATE users
        SET password = $1,
            password_reset_token_hash = NULL,
            password_reset_expires_at = NULL
        WHERE password_reset_token_hash = $2
        AND password_reset_expires_at > NOW()
        RETURNING id
        `,
        [hashedPassword, tokenHash]
        )

    return result.rows[0] ?? null;
}

export async function updateUserDisplayName(
    userId: string, 
    displayName: string 
) {
    const result = await pool.query(
        `
        UPDATE users 
        SET 
            display_name = $1, 
            updated_at = NOW()
        WHERE id = $2
        RETURNING id, display_name, email, role 
        `,
        [displayName, userId]
    );
    
    return result.rows[0];
}


export async function getAccountDeletionPassword(id: string, sessionVersion: string): Promise<string | undefined> {
    const result = await pool.query<{ password: string }>(
        "SELECT password FROM users WHERE id = $1 AND session_version = $2",
        [id, sessionVersion],
    );
    return result.rows[0]?.password;
}

export async function deleteApplicationAccount(id: string, sessionVersion: string, preservePublished: boolean) {
    const result = await pool.query<{ deleted: boolean }>(
        "SELECT public.delete_application_account($1, $2, $3) AS deleted",
        [id, sessionVersion, preservePublished],
    );
    return result.rows[0]?.deleted === true;
}

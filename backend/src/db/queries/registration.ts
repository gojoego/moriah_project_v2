import type { PoolClient } from "pg";
import { pool } from "..";

import type { RegistrationMode } from "../../schemas/registration";
import type { AuthUser } from "../../types/auth";

interface Settings {
    id: string;
    mode: RegistrationMode;
}

// Take the policy lock before reading membership. READ COMMITTED gives the next
// statement a fresh snapshot even when acquisition waited on an administrator.
export async function withRegistrationSettings<T>(
    lock: "read" | "write",
    operation: (client: PoolClient, settings: Settings) => Promise<T>,
): Promise<T> {
    const client = await pool.connect();
    let discard = false;
    try {
        await client.query("BEGIN ISOLATION LEVEL READ COMMITTED");
        const { rows } = await client.query<Settings>(
            `SELECT id, mode FROM public.registration_settings FOR ${lock === "write" ? "UPDATE" : "SHARE"}`
        );
        if (rows.length !== 1) throw new Error("Registration settings unavailable");
        const result = await operation(client, rows[0]);
        await client.query("COMMIT");
        return result;
    } catch (error) {
        try {
            await client.query("ROLLBACK");
        } catch {
            discard = true;
        }
        throw error;
    } finally {
        client.release(discard);
    }
}

export function withSignupAccess<T>(email: string, write: (client: PoolClient) => Promise<T>) {
    return withRegistrationSettings("read", async (client, { mode }) => {
        if (mode === "invite_only") {
            const approved = await client.query("SELECT 1 FROM public.signup_allowlist WHERE email = $1", [email]);
            if (!approved.rowCount) return null;
        } else if (mode !== "open") return null;
        return write(client);
    });
}

type Change =
    | { kind: "mode"; mode: RegistrationMode }
    | { kind: "add"; email: string }
    | { kind: "remove"; id: string };

async function isCurrentAdmin(client: PoolClient, actor: AuthUser) {
    const result = await client.query(
        "SELECT 1 FROM public.users WHERE id=$1 AND session_version=$2 AND role='admin' FOR SHARE",
        [actor.id, actor.sessionVersion],
    );
    return result.rowCount === 1;
}

export function readSignupAccess(actor: AuthUser, offset: number) {
    return withRegistrationSettings("read", async (client, settings) => {
        if (!await isCurrentAdmin(client, actor)) return null;
        const limit = 25;
        const { rows } = await client.query<{ id: string; email: string }>(
            "SELECT id, email FROM public.signup_allowlist ORDER BY email LIMIT $1 OFFSET $2",
            [limit + 1, offset],
        );
        return { mode: settings.mode, emails: rows.slice(0, limit), hasMore: rows.length > limit };
    });
}

export function changeSignupAccess(actor: AuthUser, change: Change) {
    return withRegistrationSettings("write", async (client, settings) => {
        if (!await isCurrentAdmin(client, actor)) return "forbidden";
        let target: string;
        let action: string;
        if (change.kind === "mode") {
            if (settings.mode === change.mode) return "unchanged";
            await client.query("UPDATE public.registration_settings SET mode=$1 WHERE id=$2", [change.mode, settings.id]);
            target = settings.id;
            action = "registration_" + change.mode;
        } else if (change.kind === "add") {
            const result = await client.query<{ id: string }>(
                "INSERT INTO public.signup_allowlist(email) VALUES ($1) ON CONFLICT (email) DO NOTHING RETURNING id",
                [change.email],
            );
            if (!result.rowCount) return "duplicate";
            target = result.rows[0].id;
            action = "signup_email_added";
        } else {
            const result = await client.query("DELETE FROM public.signup_allowlist WHERE id=$1", [change.id]);
            if (!result.rowCount) return "missing";
            target = change.id;
            action = "signup_email_removed";
        }
        await client.query(
            "INSERT INTO public.admin_audit_events(actor_id, target_id, action) VALUES ($1, $2, $3)",
            [actor.id, target, action],
        );
        return "changed";
    });
}

import type { PoolClient } from "pg";
import { pool } from "..";

export type RegistrationMode = "open" | "invite_only" | "closed";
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

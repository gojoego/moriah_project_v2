"use client";

import { useState } from "react";
import { ROUTES } from "@/constants/routes";
import { getToken, removeToken } from "@/lib/auth";
import { deleteOwnAccount } from "@/lib/api/users";

export function DeleteAccountForm({ token }: { token: string }) {
    const [preference, setPreference] = useState<"delete" | "preserve">();
    const [password, setPassword] = useState("");
    const [pending, setPending] = useState(false);
    const [error, setError] = useState("");
    const [reloadRequired, setReloadRequired] = useState(false);

    async function submit(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!preference || pending || reloadRequired) return;
        if (getToken() !== token) {
            setError("Your session changed. Reload the profile before deleting an account.");
            setPassword("");
            setReloadRequired(true);
            return;
        }

        setPending(true);
        setError("");
        try {
            await deleteOwnAccount(token, password, preference);

            if (getToken() === token) {
                removeToken();
                window.location.replace(ROUTES.LOGIN);
            } else {
                window.alert("Your account has been successfully deleted.");
                window.location.reload();
            }
        } catch (err) {
            setError(err instanceof Error ? err.message : "Unable to delete your account.");
        } finally {
            setPending(false);
        }
    }

    return (
        <details className="rounded border p-4">
            <summary className="cursor-pointer font-medium">Delete account</summary>
            <form className="mt-4 space-y-4" onSubmit={submit}>
                <p className="text-sm">Deleting your account is permanent and signs you out on all devices.</p>
                <fieldset className="space-y-2" disabled={pending}>
                    <legend className="mb-2 font-medium">Choose what happens to your remembrances</legend>
                    <label className="flex items-center gap-2">
                        <input type="radio" name="remembrances" required onChange={() => setPreference("delete")} />
                        Delete all my remembrances
                    </label>
                    <label className="flex items-center gap-2">
                        <input type="radio" name="remembrances" required onChange={() => setPreference("preserve")} />
                        Keep published remembrances without my account name
                    </label>
                    <p className="text-sm text-muted-foreground">
                        Drafts and hidden posts are always deleted. Published text you choose to keep stays public
                        and may still contain identifying information.
                    </p>
                </fieldset>
                <label className="block space-y-1">
                    <span>Confirm your password</span>
                    <input className="form-input" type="password" autoComplete="current-password" required
                        value={password} disabled={pending} onChange={event => setPassword(event.target.value)} />
                </label>
                {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
                <button className="rounded border border-destructive px-4 py-2 text-destructive disabled:opacity-50"
                    type="submit" disabled={pending || reloadRequired || !preference || !password}>
                    {pending ? "Deleting account…" : "Permanently delete account"}
                </button>
            </form>
        </details>
    );
}

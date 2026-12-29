"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
    AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/useAuth";
import { getToken } from "@/lib/auth";
import { ApiError } from "@/lib/api/client";
import {
    fetchSignupAccess, updateSignupAccess, type RegistrationMode, type SignupAccess, type SignupChange,
} from "@/lib/api/registration";

const modes = [
    { value: "invite_only", label: "Invite only", detail: "Only people with an approved email address can register." },
    { value: "open", label: "Open", detail: "Anyone who verifies their email address can register." },
    { value: "closed", label: "Closed", detail: "Nobody can register, including people on the approved list." },
] as const;

function subscribe(update: () => void) {
    window.addEventListener("storage", update);
    window.addEventListener("focus", update);
    return () => {
        window.removeEventListener("storage", update);
        window.removeEventListener("focus", update);
    };
}

export default function SignupAccessPage() {
    const { user, sessionToken, isLoading } = useAuth();
    const stored = useSyncExternalStore(subscribe, getToken, () => null);
    if (isLoading) return <p role="status">Checking access…</p>;
    if (!sessionToken || stored !== sessionToken || user?.role !== "admin") {
        return <p role="alert">Please sign in again to manage signup access.</p>;
    }
    return <Settings key={user.id} token={sessionToken} />;
}

function Settings({ token }: { token: string }) {
    const [access, setAccess] = useState<SignupAccess>();
    const [mode, setMode] = useState<RegistrationMode>();
    const [email, setEmail] = useState("");
    const [pending, setPending] = useState(true);
    const [error, setError] = useState("");
    const [status, setStatus] = useState("");
    const feedback = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (!pending && (status || error)) feedback.current?.focus();
    }, [pending, status, error]);

    const selected = modes.find(option => option.value === mode);
    const current = modes.find(option => option.value === access?.mode);

    const load = useCallback(async (offset = 0, signal?: AbortSignal) => {
        setPending(true);
        setError("");
        try {
            const data = await fetchSignupAccess(token, offset, signal);
            if (signal?.aborted || getToken() !== token) return;
            setAccess(previous => offset && previous
                ? { ...data, emails: [...previous.emails, ...data.emails] } : data);
            setMode(data.mode);
        } catch {
            if (signal?.aborted) return;
            setAccess(undefined);
            setError("Couldn’t load signup access. Check your session and try again.");
        } finally {
            if (!signal?.aborted) setPending(false);
        }
    }, [token]);

    useEffect(() => {
        const controller = new AbortController();
        void load(0, controller.signal);
        return () => controller.abort();
    }, [load]);

    async function save(change: SignupChange) {
        if (pending) return;
        setPending(true);
        setError("");
        setStatus("");
        try {
            await updateSignupAccess(token, change);
            if (getToken() !== token) return;
            if ("email" in change) setEmail("");
            setStatus("mode" in change ? "Registration mode updated."
                : "email" in change ? "Email approved." : "Approval removed.");
            await load();
        } catch (err) {
            if (err instanceof ApiError && (err.status === 401 || err.status === 403)) setAccess(undefined);
            setError(err instanceof ApiError && err.status === 409 ? "That email is already approved."
                : err instanceof ApiError && err.status === 400 ? "Check the email address and try again."
                : "Couldn’t confirm the change. Reload to check the current settings.");
            setPending(false);
        }
    }

    return (
        <main className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-8">
            <Link href="/admin" className="underline underline-offset-4">Back to dashboard</Link>
            <h1 className="font-display text-3xl font-semibold">Signup Access</h1>
            <p>All new accounts require email verification. Existing members can still sign in and reset their passwords.</p>
            <div ref={feedback} tabIndex={-1}>
                <p role="status" className="empty:sr-only">{pending ? "Loading signup access…" : status}</p>
                {error && <p role="alert">{error}</p>}
            </div>
            {!access && !pending && <Button variant="outline" onClick={() => load()}>Try again</Button>}
            {access && (
                <>
                    <Card className="space-y-4 p-5 sm:p-7">
                        <fieldset disabled={pending} className="min-w-0 space-y-3">
                            <legend className="text-xl font-semibold">Registration mode</legend>
                            <p>Current setting <strong>{current?.label}</strong></p>
                            {modes.map(option => (
                                <label key={option.value} className="flex cursor-pointer items-start gap-3 py-1">
                                    <input type="radio" name="mode" className="mt-1 size-4 shrink-0 accent-background"
                                        value={option.value} checked={mode === option.value} onChange={() => setMode(option.value)} />
                                    <span><strong>{option.label}</strong><span className="block text-sm">{option.detail}</span></span>
                                </label>
                            ))}
                        </fieldset>
                        <AlertDialog>
                            <AlertDialogTrigger asChild>
                                <Button disabled={pending || mode === access.mode} className="bg-background text-foreground hover:bg-background/90">
                                    Save mode
                                </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent className="bg-card text-card-foreground">
                                <AlertDialogHeader>
                                    <AlertDialogTitle>Change registration to {selected?.label}?</AlertDialogTitle>
                                    <AlertDialogDescription className="text-card-foreground">
                                        {selected?.detail} Any verification codes that lose access will stop working.
                                    </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                                    <AlertDialogAction className="bg-background text-foreground" onClick={() => mode && save({ mode })}>
                                        Confirm change
                                    </AlertDialogAction>
                                </AlertDialogFooter>
                            </AlertDialogContent>
                        </AlertDialog>
                    </Card>
                    <Card className="space-y-4 p-5 sm:p-7">
                        <h2 className="text-xl font-semibold">Approved emails</h2>
                        <p className="text-sm">This list applies only in Invite only mode. Adding an address does not send an email.</p>
                        <form className="space-y-2" onSubmit={event => { event.preventDefault(); void save({ email }); }}>
                            <Label htmlFor="approval-email">Email address</Label>
                            <div className="flex flex-col gap-3 sm:flex-row">
                                <Input id="approval-email" type="email" required maxLength={254} autoComplete="off"
                                    disabled={pending} value={email} onChange={event => setEmail(event.target.value)} />
                                <Button disabled={pending} className="bg-background text-foreground">Approve email</Button>
                            </div>
                        </form>
                        {!access.emails.length && <p>No approved emails yet.</p>}
                        <ul className="divide-y divide-border">
                            {access.emails.map(entry => (
                                <li key={entry.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                                    <span className="[overflow-wrap:anywhere]">{entry.email}</span>
                                    <Button disabled={pending} variant="outline" aria-label={`Remove ${entry.email}`}
                                        onClick={() => save({ removeId: entry.id })}>Remove</Button>
                                </li>
                            ))}
                        </ul>
                        {access.hasMore && <Button variant="outline" disabled={pending}
                            onClick={() => { setStatus(""); void load(access.emails.length); }}>Load more emails</Button>}
                    </Card>
                </>
            )}
        </main>
    );
}

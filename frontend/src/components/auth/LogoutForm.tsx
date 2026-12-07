"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { ROUTES } from "@/constants/routes";

export function LogoutButton() {
    const router = useRouter();
    const { logout } = useAuth();

    const [pending, setPending] = useState(false);
    const [error, setError] = useState(false);

    const handleLogout = async () => {
        setPending(true);
        setError(false);
        try {
            await logout();
            router.push(ROUTES.LOGIN);
        } catch {
            setError(true);
        } finally {
            setPending(false);
        }
    }

    return (
        <>
            <Button
                type="button"
                variant="outline"
                disabled={pending}
                onClick={handleLogout}
            >
                Log Out
            </Button>
            {error && <p role="alert">Could not sign out. Please try again.</p>}
        </>
    )
}

"use client";

import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { ROUTES } from "@/constants/routes";

export function LogoutButton() {
    const router = useRouter();
    const { logout } = useAuth();

    const handleLogout = () => {
        logout();
        router.push(ROUTES.LOGIN);
    }

    return (
        <Button
            type="button"
            variant="outline"
            onClick={handleLogout}
        >
            Log Out
        </Button>
    )
}

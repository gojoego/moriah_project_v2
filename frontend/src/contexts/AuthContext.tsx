"use client";

import {
    createContext,
    useCallback,
    useEffect,
    useRef,
    useState,
    type ReactNode,
} from "react";

import { getCurrentUser } from "@/lib/api/users";
import { ApiError } from "@/lib/api/client";
import { revokeSessions } from "@/lib/api/auth";
import { getToken, removeToken } from "@/lib/auth";

import type {
    AuthContextValue,
    CurrentUser,
} from "@/types/auth";

export const AuthContext =
    createContext<AuthContextValue | undefined>(
        undefined
    );

type AuthProviderProps = {
    children: ReactNode;
};

export function AuthProvider({
    children,
}: AuthProviderProps) {
    const [session, setSession] =
        useState<{ user: CurrentUser; token: string } | null>(null);

    const [isLoading, setIsLoading] =
        useState(true);

    const refreshVersionRef = useRef(0);

    const refreshUser = useCallback(async () => {
        const requestVersion =
            ++refreshVersionRef.current;

        const token = getToken();
        try {
            if (!token) {
                setSession(null);
                return;
            }
            const currentUser = await getCurrentUser(token);

            if (
                requestVersion !==
                refreshVersionRef.current
            ) {
                return;
            }

            if (getToken() === token) setSession({ user: currentUser, token });
        } catch (error) {
            if (
                requestVersion !==
                refreshVersionRef.current
            ) {
                return;
            }

            if (
                error instanceof ApiError &&
                (error.status === 401 ||
                    error.status === 403)
            ) {
                if (getToken() === token) setSession(null);
                return;
            }

            throw error;
        } finally {
            if (
                requestVersion ===
                refreshVersionRef.current
            ) {
                setIsLoading(false);
            }
        }
    }, []);

    const logout = useCallback(async () => {
        const token = getToken();
        if (token) await revokeSessions(token);
        if (getToken() !== token) return;

        refreshVersionRef.current += 1;

        removeToken();
        setSession(null);
        setIsLoading(false);
    }, []);

    useEffect(() => {
        void refreshUser().catch(() => {
            setIsLoading(false);
        });
    }, [refreshUser]);

    return (
        <AuthContext.Provider
            value={{
                user: session?.user ?? null,
                sessionToken: session?.token ?? null,
                isLoading,
                isAuthenticated: session !== null,
                refreshUser,
                logout,
            }}
        >
            {children}
        </AuthContext.Provider>
    );
}
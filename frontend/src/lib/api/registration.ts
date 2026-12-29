import { getToken } from "@/lib/auth";
import { API_BASE_URL, ApiError, handleResponse } from "./client";

export type RegistrationMode = "open" | "invite_only" | "closed";
export interface SignupAccess {
    mode: RegistrationMode;
    emails: { id: string; email: string }[];
    hasMore: boolean;
}

const endpoint = API_BASE_URL + "/api/admin/signup-access";

function headers(token: string) {
    if (getToken() !== token) throw new ApiError("Session changed", 401);
    return { Authorization: "Bearer " + token, "Content-Type": "application/json" };
}

export async function fetchSignupAccess(token: string, offset: number, signal?: AbortSignal) {
    const response = await fetch(endpoint + "?offset=" + offset, {
        headers: headers(token), cache: "no-store", signal,
    });
    return handleResponse<SignupAccess>(response);
}

export type SignupChange =
    | { mode: RegistrationMode }
    | { email: string }
    | { removeId: string };

export async function updateSignupAccess(token: string, change: SignupChange) {
    const path = "removeId" in change ? "/emails/" + encodeURIComponent(change.removeId)
        : "email" in change ? "/emails" : "";
    const response = await fetch(endpoint + path, {
        method: "removeId" in change ? "DELETE" : "email" in change ? "POST" : "PATCH",
        headers: headers(token),
        body: "removeId" in change ? undefined : JSON.stringify(change),
        cache: "no-store",
    });
    if (!response.ok) await handleResponse(response);
}

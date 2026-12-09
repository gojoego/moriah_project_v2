import { 
    LoginInput, 
    LoginResponse, 
    SignupInput, 
    SignupResponse 
} from "@/types/auth"
import { API_BASE_URL, handleResponse } from "./client";

export async function loginUser(
        data: LoginInput
    ): Promise<LoginResponse> {
    const response = await fetch(
        `${API_BASE_URL}/api/auth/login`,
        {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify(data),
        }
    );

    return handleResponse<LoginResponse>(response);
}

export async function requestSignupCode(email: string): Promise<{ message: string }> {
    const response = await fetch(`${API_BASE_URL}/api/auth/signup/code`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
    });
    return handleResponse<{ message: string }>(response);
}

export async function signupUser(data: SignupInput): Promise<SignupResponse> {
    const response = await fetch(
        `${API_BASE_URL}/api/auth/signup`,
        {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify(data),
        }
    );

    return handleResponse<SignupResponse>(response);
}

export async function forgotPassword(email: string): Promise<{message: string}> {
    const response = await fetch(`${API_BASE_URL}/api/auth/forgot-password`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
        },
        body: JSON.stringify({ email }),
    });

    return handleResponse<{message: string}>(response);
}

export async function resetPassword( data: {
    token: string;
    password: string;
}): Promise<{ message: string }> {
    const response = await fetch(`${API_BASE_URL}/api/auth/reset-password`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
        },
        body: JSON.stringify(data),  
    })

    return handleResponse<{ message: string }>(response);
}

export async function revokeSessions(token: string): Promise<void> {
    const response = await fetch(`${API_BASE_URL}/api/auth/logout`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
    });
    if (response.status === 204 || response.status === 401) return;
    throw new Error("Could not sign out. Please try again.");
}

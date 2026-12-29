import { getToken } from "@/lib/auth";
import type { CommentCursor, CommentPreview, PublicComment } from "@/types/comment";
import { ApiError, API_BASE_URL, handleResponse } from "./client";

export const commentPageSize = 20;

function threadUrl(postId: string) {
    return new URL(`${API_BASE_URL}/api/posts/${encodeURIComponent(postId)}/comments`);
}

export async function fetchCommentPreviews(postIds: string[], signal: AbortSignal) {
    const response = await fetch(`${API_BASE_URL}/api/comments/previews`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ postIds }),
        cache: "no-store",
        signal,
    });
    return handleResponse<Record<string, CommentPreview>>(response);
}

export async function fetchComments(postId: string, after?: CommentCursor, signal?: AbortSignal) {
    const url = threadUrl(postId);
    url.searchParams.set("limit", String(commentPageSize));
    if (after) {
        url.searchParams.set("after", after.id);
        url.searchParams.set("afterCreatedAt", after.created_at);
    }
    return handleResponse<PublicComment[]>(await fetch(url, { cache: "no-store", signal }));
}

function sessionHeaders(token: string) {
    if (getToken() !== token) throw new ApiError("Session changed", 401);
    return { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
}

export async function createComment(postId: string, content: string, token: string) {
    const response = await fetch(threadUrl(postId), {
        method: "POST",
        headers: sessionHeaders(token),
        body: JSON.stringify({ content }),
    });
    return handleResponse<PublicComment>(response);
}

export async function fetchOwnedCommentIds(ids: string[], token: string, signal: AbortSignal) {
    const owned = new Set<string>();
    for (let i = 0; i < ids.length; i += 50) {
        const response = await fetch(`${API_BASE_URL}/api/comments/me/ownership`, {
            method: "POST",
            cache: "no-store",
            headers: sessionHeaders(token),
            body: JSON.stringify({ ids: ids.slice(i, i + 50) }),
            signal,
        });
        for (const id of await handleResponse<string[]>(response)) owned.add(id);
    }
    return owned;
}

export async function deleteComment(id: string, token: string) {
    const response = await fetch(`${API_BASE_URL}/api/comments/${encodeURIComponent(id)}`, {
        method: "DELETE", headers: sessionHeaders(token),
    });
    if (!response.ok) await handleResponse(response);
}

export async function hideComment(id: string, token: string) {
    const response = await fetch(`${API_BASE_URL}/api/admin/comments/${encodeURIComponent(id)}/status`, {
        method: "PATCH", headers: sessionHeaders(token),
        body: JSON.stringify({ status: "hidden" }),
    });
    if (!response.ok) await handleResponse(response);
}

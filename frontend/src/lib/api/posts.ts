import { API_BASE_URL, handleResponse } from "./client";
import { getAuthHeaders, getToken } from "@/lib/auth";
import {
    CreatePostInput,
    CreatePostResponse,
    Post,
    PublicPost,
    PublicPostListItem,
} from "@/types/post";

export const publicPostPageSize = 20;
export type PostCursor = {
    id: string;
    created_at: string;
};

export async function fetchPosts(
    limit = publicPostPageSize,
    before?: PostCursor
) {
    const url = new URL(`${API_BASE_URL}/api/posts`);

    url.searchParams.set("limit", String(limit));

    if (before) {
        url.searchParams.set("before", before.id);
        url.searchParams.set(
            "beforeCreatedAt",
            before.created_at
        );
    }

    const res = await fetch(url, { cache: "no-store" });

    return handleResponse<PublicPostListItem[]>(res);
}

export async function fetchPostById(id:string): Promise<PublicPost> {
    const res = await fetch(`${API_BASE_URL}/api/posts/${id}`, { cache: "no-store" });

    return handleResponse<PublicPost>(res);
}

export async function fetchMyPostById(id: string): Promise<Post> {
    const res = await fetch(`${API_BASE_URL}/api/posts/me/${id}`, {
        cache: "no-store",
        headers: getAuthHeaders(),
    });
    return handleResponse<Post>(res);
}

export async function fetchMyPosts(): Promise<Post[]> {
    const url = `${API_BASE_URL}/api/posts/me`
    const res = await fetch(url, {
        headers: getAuthHeaders(),
    });

    return handleResponse<Post[]>(res);
}

export async function fetchOwnedPostIds(ids: string[], token: string | null): Promise<ReadonlySet<string>> {
    if (!token || ids.length === 0 || getToken() !== token) return new Set();
    const response = await fetch(`${API_BASE_URL}/api/posts/me/ownership`, {
        method: "POST",
        cache: "no-store",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ ids }),
    });
    const ownedIds = await handleResponse<string[]>(response);
    return new Set(getToken() === token ? ownedIds : []);
}

export async function createPost(
    data: CreatePostInput
): Promise<CreatePostResponse> {
    const response = await fetch(`${API_BASE_URL}/api/posts`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify(data),
    });

    return handleResponse<CreatePostResponse>(response);
}

export async function updatePostById(
    id: string,
    data: Partial<CreatePostInput>
): Promise<Post> {
    const response = await fetch(`${API_BASE_URL}/api/posts/${id}`, {
        method: "PUT",
        headers: getAuthHeaders(),
        body: JSON.stringify(data),
    });

    return handleResponse<Post>(response)
}

export async function deletePostById(id: string): Promise<void> {
    const response = await fetch(`${API_BASE_URL}/api/posts/${id}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
    });

    return handleResponse<void>(response);
}
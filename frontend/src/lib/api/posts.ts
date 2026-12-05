import { API_BASE_URL, handleResponse } from "./client";
import { getAuthHeaders } from "@/lib/auth";
import { CreatePostInput, CreatePostResponse, Post } from "@/types/post";

export async function fetchPosts(limit?: number) {
    const baseUrl = `${API_BASE_URL}/api/posts`

    const url = limit ? `${baseUrl}?limit=${limit}` : baseUrl;

    const res = await fetch(url, { cache: "no-store" });

    return handleResponse<Post[]>(res);
}

export async function fetchPostById(id:string): Promise<Post> {
    const res = await fetch(`${API_BASE_URL}/api/posts/${id}`, { cache: "no-store" });

    return handleResponse<Post>(res);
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
import { 
    getAllPosts, 
    getPostsByAuthorId, 
    getPublishedPostById,
    getOwnedPostById,
    insertPost,
    updatePost,
    deletePost
} from "../db/queries/posts";

import { CreatePostInput, UpdatePostInput } from "../schemas/posts"

import { Pagination } from "../schemas/pagination";

function publicPost({ id, deceased_name, background, content, status, created_at, author_name }:
    NonNullable<Awaited<ReturnType<typeof getPublishedPostById>>>) {
    return { id, deceased_name, background, content, status, created_at, author_name };
}

export async function getAllPostsService(options: Pagination) {
    return (await getAllPosts(options)).map(post => ({
        ...publicPost(post),
        cursor_created_at: post.cursor_created_at
    }));
}

export async function getMyPostsService(userId: string) {
    return getPostsByAuthorId(userId);
} 

export async function getPostsByIdService(id: string) {
    const post = await getPublishedPostById(id);
    return post && publicPost(post);
}

export async function createPostService(
    userId: string, 
    input: CreatePostInput
) {
    return insertPost(userId, input);
}

export async function getMyPostByIdService(id: string, userId: string) {
    return getOwnedPostById(id, userId);
}

async function ownerMutationDenied(id: string) {
    // Preserve the existing 403 for public posts without revealing unpublished IDs.
    const publishedPost = await getPublishedPostById(id);
    return publishedPost
        ? { status: "forbidden" as const }
        : { status: "not_found" as const };
}

export async function updatePostService(id: string, userId: string, updates: UpdatePostInput) {
    const post = await updatePost(id, userId, updates);
    if (!post) return ownerMutationDenied(id);
    return { status: "success" as const, post };
}

export async function deletePostService(id: string, userId: string) {
    const post = await deletePost(id, userId);
    if (!post) return ownerMutationDenied(id);
    return { status: "success" as const };
}

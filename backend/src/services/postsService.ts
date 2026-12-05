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

export async function getAllPostsService(options?: {
    limit?: number;
    offset?: number;
}) {
    return getAllPosts(options);
}

export async function getMyPostsService(userId: string) {
    return getPostsByAuthorId(userId);
} 

export async function getPostsByIdService(id: string) {
    return getPublishedPostById(id);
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

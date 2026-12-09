export interface Post { 
    id: string;
    author_id: string;
    deceased_name: string;
    background: string;
    content: string;
    status: string;
    created_at: string;   
    author_name: string;
}
export type PublicPost = Omit<Post, "author_id">;
export type PublicPostListItem = PublicPost & {
    cursor_created_at: string;
};

export interface CreatePostInput {
    deceased_name: string;
    content: string;
    background?: string;
}

export type CreatePostResponse = Post
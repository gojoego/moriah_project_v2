export interface PublicComment {
    id: string;
    author_name: string;
    content: string;
    created_at: string;
}

export interface CommentPreview {
    comments: PublicComment[];
    hasMore: boolean;
}

export type CommentCursor = Pick<PublicComment, "id" | "created_at">;

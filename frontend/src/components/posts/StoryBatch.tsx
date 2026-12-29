import { useEffect, useState } from "react";
import { CommentThread, type useCommentSession } from "@/components/comments/CommentsSection";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { ApiError } from "@/lib/api/client";
import { fetchCommentPreviews, fetchOwnedCommentIds } from "@/lib/api/comments";
import { getToken } from "@/lib/auth";
import type { CommentPreview } from "@/types/comment";
import type { PublicPostListItem } from "@/types/post";
import { PostList } from "./PostList";

interface StoryBatchProps {
    posts: PublicPostListItem[];
    ownedPostIds?: ReadonlySet<string>;
    session: ReturnType<typeof useCommentSession>;
}

interface Batch {
    previews: Record<string, CommentPreview>;
    owned: ReadonlySet<string>;
    ownershipError: boolean;
    expired: boolean;
}

// Keep one batch mounted per feed page so loading more stories preserves drafts and expanded threads.
export function StoryBatch({ posts, ownedPostIds, session }: StoryBatchProps) {
    const { token, admin, isLoading } = session;
    const { refreshUser } = useAuth();
    const [batch, setBatch] = useState<Batch>();
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        if (failed || isLoading || !posts.length) return;
        const controller = new AbortController();
        const { signal } = controller;
        async function load() {
            const previews = await fetchCommentPreviews(posts.map(post => post.id), signal);
            if (signal.aborted) return;
            const result: Batch = { previews, owned: new Set(), ownershipError: false, expired: false };
            if (token && getToken() === token) {
                const ids = Object.values(previews).flatMap(page => page.comments.map(comment => comment.id));
                try {
                    result.owned = await fetchOwnedCommentIds(ids, token, signal);
                } catch (error) {
                    if (signal.aborted) return;
                    if (error instanceof ApiError && error.status === 401) {
                        result.expired = true;
                        if (getToken() === token) void refreshUser().catch(() => {});
                    } else result.ownershipError = true;
                }
            }
            if (signal.aborted) return;
            if (token && getToken() !== token) {
                result.owned = new Set();
                result.expired = true;
            }
            setBatch(result);
        }
        queueMicrotask(() => {
            if (signal.aborted) return;
            void load().catch(() => {
                if (!signal.aborted) setFailed(true);
            });
        });
        return () => controller.abort();
    }, [posts, token, isLoading, failed, refreshUser]);

    return (
        <PostList posts={posts} ownedPostIds={ownedPostIds} renderComments={post => (
            <section aria-label={`Comments on ${post.deceased_name}`} className="mt-5 border-t border-border/50 pt-2">
                {failed ? (
                    <p role="alert">We couldn’t load comments. <Button variant="outline" onClick={() => setFailed(false)}>Try again</Button></p>
                ) : batch ? (
                    <CommentThread postId={post.id} token={batch.expired ? null : token} admin={!batch.expired && admin}
                        preview={{
                            ...(batch.previews[post.id] ?? { comments: [], hasMore: false }),
                            owned: batch.owned,
                            ownershipError: batch.ownershipError && !!batch.previews[post.id],
                        }} />
                ) : <p role="status">Loading comments…</p>}
            </section>
        )} />
    );
}

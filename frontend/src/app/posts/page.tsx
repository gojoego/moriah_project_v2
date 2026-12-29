"use client";

import { useEffect, useState, useCallback } from "react";
import { StoryBatch } from "@/components/posts/StoryBatch";
import { useCommentSession } from "@/components/comments/CommentsSection";
import type { PublicPostListItem } from "@/types/post";
import { fetchOwnedPostIds, fetchPosts, publicPostPageSize } from "@/lib/api/posts";
import { ErrorState } from "@/components/ui/ErrorState";
import Link from "next/link";
import { getToken } from "@/lib/auth";

export default function PostsPage() {
    const [pages, setPages] = useState<PublicPostListItem[][]>([]);
    const session = useCommentSession();
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [ownedPostIds, setOwnedPostIds] = useState<ReadonlySet<string>>(new Set());
    const [ownershipToken, setOwnershipToken] = useState<string | null>(null);
    const [hasMore, setHasMore] = useState(false);
    const [loadingMore, setLoadingMore] = useState(false);
    const [pageError, setPageError] = useState(false);

    const loadPosts = useCallback(async () => {
        setLoading(true);
        setError(null); 

        try {
            const token = getToken();
            const posts = await fetchPosts();
            setPages([posts]);
            setHasMore(posts.length === publicPostPageSize);

            try {
                setOwnedPostIds(await fetchOwnedPostIds(posts.map(post => post.id), token));
                setOwnershipToken(token);
            } catch {
                setOwnedPostIds(new Set());
            }
        } catch (err: unknown) {
            if (err instanceof Error) {
                setError(err.message);
            } else {
                setError("Something went wrong");
            }
        } finally {
            setLoading(false);
        }                      
    }, []);

    useEffect(() => {
        // Skip discarded mounts before they can start a second feed and preview load.
        let cancelled = false;
        queueMicrotask(() => {
            if (!cancelled) void loadPosts();
        });
        return () => { cancelled = true; };
    }, [loadPosts]);

    async function loadMore() {
        const lastPost = pages.at(-1)?.at(-1);

        if (!lastPost || loadingMore) return;

        setLoadingMore(true);
        setPageError(false);

        try {
            const token = getToken();
            const next = await fetchPosts(publicPostPageSize, {
                id: lastPost.id,
                created_at: lastPost.cursor_created_at
            });

            if (next.length) setPages(previous => [...previous, next]);
            setHasMore(next.length === publicPostPageSize);
            try {
                const owned = await fetchOwnedPostIds(next.map(post => post.id), token);
                if (getToken() === token) {
                    setOwnedPostIds(previous => new Set([
                        ...(ownershipToken === token ? previous : []),
                        ...owned,
                    ]));
                    setOwnershipToken(token);
                }
            } catch {
                // A failed lookup leaves the newly displayed posts without owner actions.
            }
        } catch {
            setPageError(true);
        } finally {
            setLoadingMore(false);
        }
    }

    if (loading) {
        return <div className="text-center py-12">Loading posts...</div>;
    }

    if (error) {
        return (
            <ErrorState
                message="cannot load stories right now"
                onRetry={loadPosts}
            />
        )
    }

    return (
        <main className="max-w-4xl mx-auto py-12 px-4">
            <header className="mb-8 flex items-center justify-between">
                <div>
                    <h1 className="font-display text-3xl font-bold">
                        Stories
                    </h1> 
                    <p className="mt-2 text-sm text-slate-400">
                        recent posts 
                    </p>                      
                </div>
                <Link
                    href={`/posts/new`}
                    className="px-5 py-2.5 bg-primary text-white rounded-md hover:opacity-90"
                >
                    Write a message
                </Link>                
            </header>


            <div className="space-y-6">
                {pages.map(posts => (
                    <StoryBatch key={posts[0]?.id + ":" + session.revision}
                        posts={posts} session={session}
                        ownedPostIds={getToken() === ownershipToken ? ownedPostIds : undefined} />
                ))}
            </div>
            {hasMore && (
                <button className="mt-6 rounded border px-4 py-2" type="button" disabled={loadingMore} onClick={loadMore}>
                    {loadingMore ? "Loading stories…" : "Load more stories"}
                </button>
            )}
            {pageError && <p role="alert" className="mt-2 text-sm">Could not load more stories. Please try again.</p>}
        </main>
    )
}
"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ROUTES } from "@/constants/routes";
import { useAuth } from "@/hooks/useAuth";
import { getToken } from "@/lib/auth";
import { ApiError } from "@/lib/api/client";
import {
    commentPageSize, createComment, deleteComment, fetchComments, fetchOwnedCommentIds, hideComment,
} from "@/lib/api/comments";
import type { CommentCursor, CommentPreview, PublicComment } from "@/types/comment";
import { CommentForm } from "./CommentForm";
import { CommentItem } from "./CommentItem";

function subscribeSession(update: () => void) {
    window.addEventListener("storage", update);
    window.addEventListener("focus", update);
    return () => {
        window.removeEventListener("storage", update);
        window.removeEventListener("focus", update);
    };
}

export function useCommentSession() {
    const { user, sessionToken, isLoading } = useAuth();
    const stored = useSyncExternalStore(subscribeSession, getToken, () => null);
    const token = user && stored === sessionToken ? sessionToken : null;

    // Reset the entire thread on session replacement without putting bearer values in React keys.
    const [session, setSession] = useState({ token, revision: 0 });
    if (session.token !== token) {
        setSession({ token, revision: session.revision + 1 });
    }

    return { token, revision: session.revision, admin: !!token && user?.role === "admin", isLoading };
}

export function CommentsSection({ postId }: { postId: string }) {
    const { token, revision, admin, isLoading } = useCommentSession();
    return (
        <section aria-labelledby="comments-title">
            <Card className="px-5 py-6 sm:p-8">
                <h2 id="comments-title" className="font-display text-3xl font-semibold">Comments</h2>
                <p className="mb-6 mt-1 leading-relaxed">Share a kind word, a memory, or a message of support.</p>
                {isLoading ? <p role="status">Loading comments…</p> : (
                    <CommentThread key={postId + ":" + revision} postId={postId} token={token} admin={admin} />
                )}
            </Card>
        </section>
    );
}

interface ThreadProps {
    postId: string;
    token: string | null;
    admin: boolean;
    preview?: CommentPreview & { owned: ReadonlySet<string>; ownershipError: boolean };
}

export function CommentThread({ postId, token, admin, preview }: ThreadProps) {
    const { refreshUser } = useAuth();
    const [comments, setComments] = useState<PublicComment[]>(preview?.comments ?? []);
    const [cursor, setCursor] = useState<CommentCursor | undefined>(
        preview?.hasMore ? preview.comments.at(-1) : undefined
    );
    const [pageRequest, setPageRequest] = useState<{ after?: CommentCursor } | null>(preview ? null : {});
    const [loading, setLoading] = useState(!preview);
    const [composing, setComposing] = useState(false);
    const [loadError, setLoadError] = useState(false);
    const [owned, setOwned] = useState<ReadonlySet<string>>(() => preview?.owned ?? new Set());
    const [ownershipError, setOwnershipError] = useState(preview?.ownershipError ?? false);
    const checkedPreviewIds = useRef(preview?.comments.map(comment => comment.id));
    const [pending, setPending] = useState<"post" | "delete" | "hide">();
    const [status, setStatus] = useState("");
    const [expired, setExpired] = useState(false);
    const announcement = useRef<HTMLParagraphElement>(null);

    useEffect(() => {
        if (!pageRequest) return;
        const controller = new AbortController();
        fetchComments(postId, pageRequest.after, controller.signal).then(page => {
            if (controller.signal.aborted) return;
            // The next boundary belongs to the server page, even if a newer local post is visible.
            setCursor(page.length === commentPageSize ? page[page.length - 1] : undefined);
            setComments(previous => {
                const merged = new Map(previous.map(row => [row.id, row]));
                for (const row of page) merged.set(row.id, row);
                return Array.from(merged.values()).sort((a, b) =>
                    a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
            });
            setLoading(false);
        }).catch(() => {
            if (!controller.signal.aborted) { setLoadError(true); setLoading(false); }
        });
        return () => controller.abort();
    }, [postId, pageRequest]);

    const expireSession = useCallback(() => {
        setExpired(true);
        if (token && getToken() === token) {
            // Keep the invitation visible even if revalidation is offline.
            void refreshUser().catch(() => {});
        }
    }, [token, refreshUser]);

    // Pages can overlap in flight. Only a mutation or thread reset invalidates all checks.
    const ownership = useRef<{ requested: Set<string>; controller: AbortController } | null>(null);
    useEffect(() => () => {
        ownership.current?.controller.abort();
        ownership.current = null;
    }, [token, expired]);

    useEffect(() => {
        if (!token || expired || !comments.length) return;
        ownership.current ??= { requested: new Set(checkedPreviewIds.current), controller: new AbortController() };
        const { requested, controller } = ownership.current;
        const unchecked = comments.map(c => c.id).filter(id => !requested.has(id));
        if (!unchecked.length) return;
        for (const id of unchecked) requested.add(id);
        fetchOwnedCommentIds(unchecked, token, controller.signal).then(ids => {
            if (controller.signal.aborted) return;
            if (getToken() !== token) {
                setExpired(true);
                return;
            }
            setOwned(previous => new Set([...previous, ...ids]));
        }).catch(error => {
            if (controller.signal.aborted) return;
            if (error instanceof ApiError && error.status === 401) expireSession();
            else setOwnershipError(true);
        });
    }, [comments, token, expired, expireSession]);

    // Move focus after the dialog and its trigger have left the document.
    useEffect(() => {
        if (status) announcement.current?.focus();
    }, [status]);

    async function mutate(action: "post" | "delete" | "hide", value: string) {
        if (!token || expired || pending) throw new Error("Please sign in again.");
        setPending(action);
        setStatus("");
        try {
            let created: PublicComment | undefined;
            if (action === "post") created = await createComment(postId, value, token);
            else if (action === "delete") await deleteComment(value, token);
            else await hideComment(value, token);
            if (getToken() !== token) throw new ApiError("Session changed", 401);
            ownership.current?.controller.abort();
            ownership.current = null;
            checkedPreviewIds.current = undefined;
            if (created) setComposing(false);
            setOwned(new Set());
            setOwnershipError(false);
            setComments(previous => created ? [...previous, created] : previous.filter(c => c.id !== value));
            setStatus(created ? "Comment posted." : action === "delete" ? "Comment deleted." : "Comment hidden from the community.");
        } catch (error) {
            if (getToken() !== token || (error instanceof ApiError && (error.status === 401 || error.status === 403))) {
                if (error instanceof ApiError && error.status === 401) expireSession();
                else setExpired(true);
                throw new Error("Please sign in again.");
            }
            if (error instanceof ApiError && error.status === 429) {
                throw new Error("Please wait a little before you try again.");
            }
            throw new Error(`Couldn’t ${action} this comment. Please try again.`);
        } finally {
            setPending(undefined);
        }
    }

    const disabled = loading || !!pending;
    const addStyle = "inline-flex min-h-10 items-center rounded-sm px-0 text-sm font-medium text-card-foreground/80 underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-card-foreground";
    return (
        <>
            {preview && (
                <div className="flex flex-wrap items-center justify-between gap-x-3">
                    <h3 className="text-sm text-card-foreground/90 sm:text-base">
                        {comments.length === 0 && cursor ? "Comments" : (
                            <>{comments.length}{cursor && "+"} {comments.length === 1 && !cursor ? "comment" : "comments"}</>
                        )}
                    </h3>
                    {token && !expired ? (
                        <Button variant="ghost" className={addStyle} aria-expanded={composing} disabled={!!pending}
                            onClick={() => setComposing(!composing)}>
                            {composing ? "Cancel" : "Add a comment"}
                        </Button>
                    ) : (
                        <Link className={addStyle} href={ROUTES.LOGIN} aria-label="Add a comment (sign in)">Add a comment</Link>
                    )}
                </div>
            )}
            {token && (!preview || (composing && !expired)) && (
                <CommentForm inline={!!preview} disabled={disabled || expired || (loadError && !pageRequest?.after)} pending={pending === "post"}
                    onPost={content => mutate("post", content)} />
            )}
            {!preview && (!token || expired) && (
                <Link className="font-medium underline underline-offset-4" href={ROUTES.LOGIN}>
                    Sign in to share a comment
                </Link>
            )}
            <p ref={announcement} tabIndex={-1} role="status" className="mt-4 text-sm font-medium empty:sr-only">
                {loading ? "Loading comments…" : status}
            </p>
            {ownershipError && <p role="alert">We couldn’t check which comments are yours. Please reload to try again.</p>}
            {comments.length > 0 && (
                <div className={preview
                    ? "mb-4 ml-1 mt-2 space-y-5 border-l-2 border-primary/60 py-1 pl-4 sm:ml-2 sm:pl-7"
                    : "mt-5 divide-y divide-border border-t border-border"}>
                    {comments.map(comment => (
                        <CommentItem inline={!!preview} key={comment.id} comment={comment} disabled={disabled}
                            owned={!expired && owned.has(comment.id)} admin={!expired && admin}
                            onRemove={action => mutate(action, comment.id)} />
                    ))}
                </div>
            )}
            {!preview && !comments.length && !loading && !loadError && <p className="mt-6">No comments yet.</p>}
            {loadError && <p role="alert" className="my-4">We couldn’t load comments.</p>}
            {(cursor || loadError) && (
                <Button variant="outline" className={preview ? "ml-1 focus-visible:ring-card-foreground sm:ml-2" : undefined}
                    disabled={disabled} onClick={() => {
                    setLoading(true);
                    setStatus("");
                    setPageRequest(loadError ? { ...pageRequest } : { after: cursor });
                    setLoadError(false);
                }}>
                    {loadError ? "Try again" : preview ? "View more comments" : "Load more"}
                </Button>
            )}
        </>
    );
}

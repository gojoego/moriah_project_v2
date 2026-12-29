import { useState } from "react";
import {
    AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
    AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import type { PublicComment } from "@/types/comment";

interface CommentItemProps {
    comment: PublicComment;
    inline?: boolean;
    owned: boolean;
    admin: boolean;
    disabled: boolean;
    onRemove: (action: "delete" | "hide") => Promise<void>;
}

export function CommentItem({ comment, owned, admin, disabled, onRemove, inline }: CommentItemProps) {
    const [open, setOpen] = useState(false);
    const [pending, setPending] = useState<"delete" | "hide">();
    const [error, setError] = useState("");

    async function remove(action: "delete" | "hide") {
        if (disabled || pending) return;
        setError("");
        setPending(action);
        try {
            await onRemove(action);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Please try again.");
        } finally {
            setPending(undefined);
        }
    }

    return (
        <article className={inline ? "[overflow-wrap:anywhere]" : "space-y-3 py-5 [overflow-wrap:anywhere]"}>
            <header className={`flex flex-wrap items-baseline gap-x-4 gap-y-1 ${inline ? "" : "justify-between"}`}>
                {inline ? <h4 className="font-display text-xl font-semibold">{comment.author_name}</h4>
                    : <h3 className="font-semibold">{comment.author_name}</h3>}
                <time className="text-sm text-card-foreground/80" dateTime={comment.created_at}>
                    {new Date(comment.created_at).toLocaleDateString(undefined, { dateStyle: "medium" })}
                </time>
            </header>
            <p className={`whitespace-pre-wrap leading-relaxed ${inline ? "text-card-foreground/85" : ""}`}>{comment.content}</p>
            {(owned || admin || open) && (
                <div className={`flex flex-wrap gap-2 ${inline ? "mt-2" : ""}`}>
                    {(owned || open) && (
                        <AlertDialog open={open} onOpenChange={next => {
                            if (!pending) { setError(""); setOpen(next); }
                        }}>
                            <AlertDialogTrigger asChild>
                                <Button variant="outline" size="sm" disabled={disabled}>Delete</Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent className="w-[calc(100%-2rem)] max-w-md border-border bg-card text-card-foreground">
                                <AlertDialogHeader>
                                    <AlertDialogTitle>Delete your comment?</AlertDialogTitle>
                                    <AlertDialogDescription className="text-card-foreground">
                                        Deletion is permanent. You won’t be able to recover this comment.
                                    </AlertDialogDescription>
                                </AlertDialogHeader>
                                {error && <p role="alert">{error}</p>}
                                <AlertDialogFooter>
                                    <AlertDialogCancel disabled={!!pending}>Cancel</AlertDialogCancel>
                                    <Button disabled={disabled || !owned} onClick={() => remove("delete")}
                                        className="bg-background text-foreground hover:bg-background/90">
                                        {pending ? "Deleting…" : "Delete"}
                                    </Button>
                                </AlertDialogFooter>
                            </AlertDialogContent>
                        </AlertDialog>
                    )}
                    {admin && (
                        <Button variant="outline" size="sm" disabled={disabled} onClick={() => remove("hide")}>
                            {pending === "hide" ? "Hiding…" : "Hide from community"}
                        </Button>
                    )}
                </div>
            )}
            {!open && error && <p role="alert" className="text-sm">{error}</p>}
        </article>
    );
}

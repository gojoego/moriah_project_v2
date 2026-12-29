import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

interface CommentFormProps {
    inline?: boolean;
    disabled: boolean;
    pending: boolean;
    onPost: (content: string) => Promise<void>;
}

export function CommentForm({ disabled, pending, onPost, inline }: CommentFormProps) {
    const id = useId();
    const countId = id + "-count";
    const errorId = id + "-error";
    const [draft, setDraft] = useState("");
    const [error, setError] = useState("");
    const content = draft.trim();
    const count = Array.from(content).length;

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (disabled) return;
        if (!count || count > 2000 || content.includes("\0")) {
            setError("Please write between 1 and 2,000 characters.");
            return;
        }
        setError("");
        try {
            await onPost(content);
            setDraft("");
        } catch (err) {
            setError(err instanceof Error ? err.message : "Couldn’t post your comment. Please try again.");
        }
    }

    return (
        <form onSubmit={submit} className={inline ? "my-3 space-y-3" : "space-y-3"}>
            <div className="flex items-center justify-between gap-2 text-sm">
                <label htmlFor={id} className="font-semibold">Your comment</label>
                <span id={countId} className="tabular-nums">{count.toLocaleString()} / 2,000</span>
            </div>
            <Textarea id={id} autoFocus={inline} rows={inline ? 2 : 4} value={draft} disabled={pending}
                placeholder="Write a message of support..."
                aria-required="true" aria-invalid={!!error}
                aria-describedby={error ? countId + " " + errorId : countId}
                className="block border-card-foreground/60 placeholder:text-card-foreground/75 focus-visible:ring-card-foreground"
                onChange={event => { setDraft(event.target.value); setError(""); }} />
            {error && <p id={errorId} role="alert" className="text-sm font-medium">{error}</p>}
            <Button type="submit" disabled={disabled}
                className="bg-background text-foreground hover:bg-background/90 focus-visible:ring-card-foreground">
                {pending ? "Posting…" : "Post comment"}
            </Button>
        </form>
    );
}

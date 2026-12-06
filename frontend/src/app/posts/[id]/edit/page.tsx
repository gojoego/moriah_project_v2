"use client"

import React, { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { fetchMyPostById, updatePostById } from "@/lib/api/posts";
import { ErrorMessage } from "@/components/ui/ErrorMessage";
import { Button } from "@/components/ui/button";
import { ROUTES } from "@/constants/routes";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export default function EditPostPage() {
    const router = useRouter();
    const params = useParams();
    
    const postId = params.id as string;

    const [deceased_name, setDeceasedName] = useState("");
    const [background, setBackground] = useState("");
    const [content, setContent] = useState("");
    const [isPublished, setIsPublished] = useState(false);

    const [loadError, setLoadError] = useState<string | null>(null);
    const [submitError, setSubmitError] = useState<string | null>(null);

    const [isLoading, setIsLoading] = useState(true);
    const [isSubmitting, setIsSubmitting] = useState(false);
    
    useEffect (() => {
        let isCurrent = true;

        async function loadPost(){
            setIsLoading(true);
            setSubmitError(null);

            try {
                const post = await fetchMyPostById(postId);

                if (!isCurrent) return;

                setDeceasedName(post.deceased_name);
                setBackground(post.background ?? "");
                setContent(post.content);
                setIsPublished(post.status === "published");
            } catch (error) {
                if (!isCurrent) return;

                if (error instanceof Error){
                    setLoadError(error.message);
                    setLoadError("Failed to load post.");
                }
                if (error instanceof Error) {
                    setLoadError(error.message);
                } else {
                    setLoadError("Failed to load post.")
                }
            } finally {
                if (isCurrent) {
                    setIsLoading(false);
                }
            }
        }

        if (postId) {
            loadPost();
        } else {
            setLoadError("Invalid post id.");
            setIsLoading(false);
        }

        return () => {
            isCurrent = false;
        };
    }, [postId]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        setSubmitError(null);

        if (isSubmitting) return;

        if (!deceased_name.trim() || !content.trim()) {
            setSubmitError("Please fill in all required fields.");
            return;
        }

        setIsSubmitting(true);

        try {
            const updatedPost = await updatePostById(postId, {
                deceased_name: deceased_name.trim(),
                content: content.trim(), 
                background: background.trim(),
            });

            router.push(updatedPost.status === "published" ? `/posts/${updatedPost.id}` : ROUTES.PROFILE);
        } catch (error) {
            if (error instanceof Error) {
                if (
                    error.message === "Missing or invalid auth header" ||
                    error.message === "No token provided" ||
                    error.message === "Invalid token" ||
                    error.message === "Unauthorized"
                ) {
                    setSubmitError("Please log in to edit this post.");
                    return;
                }

                if (error.message === "Forbidden") {
                    setSubmitError("You can only edit posts that you created.");
                    return;
                }

                setSubmitError(error.message);
            } else {
                setSubmitError("Failed to update post.");
            }
        } finally {
            setIsSubmitting(false);
        }
    };

    if (isLoading) {
        return (
            <main className="mx-auto max-w-2xl px-4 py-8">
                <p className="text-sm text-muted-foreground">
                    Loading post...
                </p>
            </main>
        );
    }

    if (loadError) {
        return (
            <main className="mx-auto max-w-2xl px-4 py-8 space-y-4">
                <p className="text-sm text-red-600 text-center">
                    {loadError}
                </p>
                <button
                    type="button"
                    onClick={() => router.push(ROUTES.PROFILE)}
                    className="px-4 py-2 rounded border"
                >
                    Back to profile
                </button>
            </main>
        )
    }

    return (
        <main className="mx-auto max-w-2xl px-4 py-8">
            <form 
                onSubmit={handleSubmit}
                className="space-y-8"
            >
                <header className="space-y-2 text-center">
                    <h1 className="text-3xl font-semibold">
                        Edit post 
                    </h1>
                    <p className="text-muted-foreground">
                        update the message you shared with us
                    </p>
                </header>
                <section className="form-section">
                    <div className="space-y-1">
                        <label 
                            className="form-label"
                            htmlFor="name"
                        >
                            name of the loved one you are writing to
                        </label>                        
                        <Input
                            type="name"
                            id="name"
                            value={deceased_name}
                            onChange={(e) => setDeceasedName(e.target.value)}
                            required
                            disabled={isSubmitting}
                        />
                    </div>
                    <div className="space-y-1">
                        <label
                            className="form-label" 
                            htmlFor="background"
                        >
                            background or context
                        </label>
                        <Textarea
                            id="background"
                            value={background}
                            onChange={(e) => setBackground(e.target.value)}
                            className="min-h-32"
                            disabled={isSubmitting}
                        />     
                    </div>
                    <div className="space-y-1">
                        <label 
                            htmlFor="content"
                            className="form-label"
                        >
                            what I wish I could say 
                        </label>
                        <Textarea
                            id="content"
                            value={content}
                            onChange={(e) => setContent(e.target.value)}
                            className="min-h-64"
                            required
                            disabled={isSubmitting}
                        />                   
                    </div>
                </section>

                <ErrorMessage message={submitError} />

                <div className="flex gap-3">
                    <Button
                        type="submit"
                        disabled={isSubmitting}
                    >
                        {isSubmitting ? "Saving..." : "Save changes"}
                    </Button>
                    
                    <Button
                        type="button"
                        variant="outline"
                        disabled={isSubmitting}
                        onClick={() => router.push(isPublished ? `/posts/${postId}` : ROUTES.PROFILE)}

                    >
                        Cancel
                    </Button>
                </div>
            </form>
        </main>
    );
}
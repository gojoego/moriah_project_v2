
import Link from "next/link";
import { notFound } from "next/navigation";
import { ApiError } from "@/lib/api/client";

import {
    Card,
    CardContent,
    CardHeader,
    CardTitle,
} from "@/components/ui/card";

import { CommentsSection } from "@/components/comments/CommentsSection";
import { EditPostButton } from "@/components/posts/EditPostButton";

import { fetchPostById } from "@/lib/api/posts";

import { ROUTES } from "@/constants/routes";

export default async function PostDetailPage({
    params,
}: {
    readonly params: Promise<{ id: string }>;
}) {
    const { id } = await params;

    let post;

    try {
        post = await fetchPostById(id);
    } catch (error) {
        if (error instanceof ApiError && error.status === 404) {
            notFound();
        }

        throw error;
    }

    const dateLabel = new Date(post.created_at).toLocaleDateString(
        undefined,
        {
            year: "numeric",
            month: "long",
            day: "numeric",
        }
    );

    return (
        <main className="mx-auto max-w-2xl space-y-8 px-5 py-10 sm:px-6">

            <Link
                href={ROUTES.POSTS}
                className="moriah-link text-sm"
            >
                ← Back to stories
            </Link>

            <header>
                <div className="flex flex-col items-start gap-4 sm:flex-row sm:justify-between">

                    <div>
                        <h1 className="font-display text-5xl tracking-tight md:text-6xl">
                            {post.deceased_name}
                        </h1>

                        <p className="moriah-muted mt-3 text-sm">
                            {dateLabel}
                        </p>
                    </div>

                    <EditPostButton postId={post.id} />

                </div>
            </header>

            <Card className="space-y-5 py-6 hover:shadow-sm sm:py-8">
                <CardHeader className="px-6 sm:px-8">
                    <CardTitle className="font-display text-2xl font-semibold leading-snug">
                        <h2>Background</h2>
                    </CardTitle>
                </CardHeader>

                <CardContent className="px-6 sm:px-8">
                    <p className="whitespace-pre-line break-words text-base leading-loose">
                        {post.background}
                    </p>
                </CardContent>
            </Card>

            <Card className="space-y-5 py-6 hover:shadow-sm sm:py-8">
                <CardHeader className="px-6 sm:px-8">
                    <CardTitle className="font-display text-2xl font-semibold italic leading-snug">
                        <h2>
                            What I wish I could say to {post.deceased_name}
                        </h2>
                    </CardTitle>
                </CardHeader>

                <CardContent className="px-6 sm:px-8">
                    <p className="whitespace-pre-line break-words text-base leading-loose">
                        {post.content}
                    </p>
                </CardContent>
            </Card>

            <CommentsSection postId={post.id} />
        </main>
    );
}

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

import { Button } from "@/components/ui/button";

import { fetchMyPostById } from "@/lib/api/posts";
import { useAuth } from "@/hooks/useAuth";

export function EditPostButton({ postId }: { postId: string }) {
    const { user } = useAuth();
    const actorId = user?.id;
    const [permission, setPermission] = useState<{ postId: string; actorId: string }>();

    useEffect(() => {
        if (!actorId) return;
        let active = true;
        fetchMyPostById(postId)
            .then(() => { if (active) setPermission({ postId, actorId }); })
            .catch(() => { if (active) setPermission(undefined); });
        return () => { active = false; };
    }, [postId, actorId]);

    if (!permission || permission.postId !== postId || permission.actorId !== actorId) return null;

    return (
        <Button
            asChild
            variant="outline"
            size="sm"
        >
            <Link href={`/posts/${postId}/edit`}>
                Edit remembrance
            </Link>
        </Button>
    );
}
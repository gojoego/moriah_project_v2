import { pool } from "..";
import { Post } from "../../types/post";

import { Pagination } from "../../schemas/pagination";

type PublicPostRow = Post & { author_name: string | null };

export async function getAllPosts({ limit, offset, before }: Pagination) {
    const result = await pool.query<PublicPostRow>(`
        SELECT p.id, p.deceased_name, p.background, left(p.content, 4096) AS content, p.status,
               p.created_at, u.display_name AS author_name
        FROM posts p
        LEFT JOIN users u ON p.author_id = u.id
        WHERE p.status = 'published' AND (
            $1::uuid IS NULL OR (p.created_at, p.id) < (
                SELECT created_at, id FROM posts WHERE id = $1 AND status = 'published'
            )
        )
        ORDER BY p.created_at DESC, p.id DESC
        LIMIT $2 OFFSET $3
    `, [before ?? null, limit, offset]);
    return result.rows;
}

export async function getPostsByAuthorId(id: string): Promise<Post[]> {
    const result = await pool.query(
        `
        SELECT
            p.id,
            p.author_id,
            p.deceased_name,
            p.background,
            p.content,
            p.status,
            p.created_at,
            u.display_name as author_name
        FROM posts p
        JOIN users u on p.author_id = u.id
        WHERE p.author_id = $1
        ORDER BY p.created_at DESC
        `,
        [id]
    );

    return result.rows;
}

const postDetail = `
    SELECT p.id, p.author_id, p.deceased_name, p.background, p.content,
           p.status, p.created_at, u.display_name AS author_name
    FROM posts p
    LEFT JOIN users u ON p.author_id = u.id
    WHERE p.id = $1
`;

export async function getPublishedPostById(id: string): Promise<PublicPostRow | undefined> {
    const result = await pool.query<PublicPostRow>(`${postDetail} AND p.status = 'published'`, [id]);
    return result.rows[0];
}

export async function getOwnedPostById(id: string, actorId: string): Promise<Post | undefined> {
    const result = await pool.query<Post>(`${postDetail} AND p.author_id = $2`, [id, actorId]);
    return result.rows[0];
}

export async function insertPost(
    author_id: string,
    input: {
        deceased_name: string;
        background?: string;
        content: string;   
    }
): Promise<Post>{
    const query =
        `
        INSERT INTO Posts (author_id,deceased_name, background, content) 
        VALUES ($1, $2, $3, $4)
        RETURNING *
        `;

    const values = [
        author_id, 
        input.deceased_name, 
        input.background ?? null, 
        input.content
    ];

    const result = await pool.query(query, values);

    return result.rows[0];
}

export async function updatePost(
    postId: string,
    actorId: string,
    data: {
        deceased_name?: string;
        background?: string;
        content?: string;   
    }
) {
    const fields: string[] = [];
    const values: unknown[] = [];

    let index = 1;

    if (data.deceased_name !== undefined) {
        fields.push(`deceased_name = $${index++}`);
        values.push(data.deceased_name);
    }

    if (data.content !== undefined) {
        fields.push(`content = $${index++}`);
        values.push(data.content);
    }

    if (data.background !== undefined) {
        fields.push(`background = $${index++}`);
        values.push(data.background);
    }

    values.push(postId, actorId);

    const query = 
        `
        UPDATE posts 
        SET ${fields.join(", ")}
        WHERE id = $${index} AND author_id = $${index + 1}
        RETURNING *
        `;       

    const result = await pool.query(query, values);

    return result.rows[0] ?? null;
}

export async function deletePost(id: string, actorId: string) {
    const result = await pool.query(
        `
        DELETE FROM posts
        WHERE id = $1 AND author_id = $2
        RETURNING *
        `,
        [id, actorId]
    )

    return result.rows[0] ?? null;
}
import { pool } from "..";
import { AuthUser } from "../../types/auth";
import { UserRole } from "../../types/roles";
import { AdminStats } from "../../types/stats";
import { PaginationOptions } from "../../types/pagination";

export async function getAllUsersAdmin(options?: PaginationOptions){
    let query =
        `
        SELECT 
            id, 
            display_name,
            email, 
            role, 
            created_at
        FROM users 
        ORDER BY created_at DESC
        `;

    const values: number[] = [];

    if (options?.limit !== undefined) {
        values.push(options.limit);
        query += ` LIMIT $${values.length}`;
    }

    if (options?.offset !== undefined) {
        values.push(options.offset);
        query += ` OFFSET $${values.length}`;
    }

    const result = await pool.query(query, values);

    return result.rows;
}

export async function getAllPostsAdmin(options?: PaginationOptions) {
    let query = `
        SELECT
            p.id,
            p.author_id,
            p.deceased_name,
            p.background,
            p.content,
            p.status,
            p.created_at,
            u.display_name AS author_name
        FROM posts p
        LEFT JOIN users u ON p.author_id = u.id
        ORDER BY p.created_at DESC
    `;

    const values: number[] = [];

    if (options?.limit !== undefined) {
        values.push(options.limit);
        query += ` LIMIT $${values.length}`;
    }

    if (options?.offset !== undefined) {
        values.push(options.offset);
        query += ` OFFSET $${values.length}`;
    }

    const result = await pool.query(query, values);

    return result.rows;
}

export async function deletePostAdmin(id: string, actor: AuthUser) {
    const result = await pool.query(
        `WITH deleted AS (
            DELETE FROM posts
            WHERE id = $1 AND EXISTS (
                SELECT 1 FROM users WHERE id = $2 AND role = 'admin' AND session_version = $3
            )
            RETURNING *
        ), audit AS (
            INSERT INTO public.admin_audit_events (actor_id, target_id, action)
            SELECT $2::uuid, id, 'post_deleted' FROM deleted
        )
        SELECT * FROM deleted`,
        [id, actor.id, actor.sessionVersion],
    );
    return result.rows[0] ?? null;
}

export async function updateUserRole(id: string, role: UserRole, actor: AuthUser) {
    const result = await pool.query(
        `WITH target AS MATERIALIZED (
            SELECT id, role FROM users WHERE id = $2 FOR UPDATE
        ), changed AS (
            UPDATE users
            SET role = $1, updated_at = NOW()
            FROM target
            WHERE users.id = target.id AND EXISTS (
                SELECT 1 FROM users AS actor WHERE actor.id = $3
                    AND actor.role = 'admin' AND actor.session_version = $4
            )
            RETURNING users.id, users.email, users.role, target.role AS previous_role
        ), audit AS (
            INSERT INTO public.admin_audit_events (actor_id, target_id, action)
            SELECT $3::uuid, id, CASE WHEN role = 'admin' THEN 'role_promoted' ELSE 'role_demoted' END
            FROM changed WHERE previous_role IS DISTINCT FROM role
        )
        SELECT id, email, role FROM changed`,
        [role, id, actor.id, actor.sessionVersion],
    );
    return result.rows[0] ?? null;
}

export async function getAdminStats(): Promise<AdminStats> {
    const query = 
        `
            SELECT 
            (
                SELECT COUNT(*)
                from users
            ) AS total_users,
            
            (
                SELECT COUNT(*)
                from posts
            ) AS total_posts,

            (
                SELECT COUNT(*)
                from users 
                WHERE created_at >= NOW() - INTERVAL '7 days' 
            ) AS new_users,

            (
                SELECT COUNT(*)
                from posts
                WHERE created_at >= NOW() - INTERVAL '7 days'            
            ) AS recent_posts;
        `;

        const result = await pool.query(query);

        const row = result.rows[0];

        return {
            totalUsers: Number(row.total_users),
            totalPosts: Number(row.total_posts),
            newUsers: Number(row.new_users),
            recentPosts: Number(row.recent_posts),
        };
}
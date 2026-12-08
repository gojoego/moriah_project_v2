import {
    getAllUsersAdmin,
    getAllPostsAdmin,
    deletePostAdmin,
    updateUserRole,
    getAdminStats
} from "../db/queries/admin";

import { AuthUser } from "../types/auth";
import { UserRole } from "../types/roles";

import { PaginationOptions } from "../types/pagination"

export async function getAllUsersAdminService(options?: PaginationOptions){
    return getAllUsersAdmin(options);
}

export async function getAllPostsAdminService(options?: PaginationOptions){
    return getAllPostsAdmin(options);
}

export async function deletePostAdminService(id: string, actor: AuthUser) {
    return deletePostAdmin(id, actor);
}

export async function updateUserRoleService(
    id: string, 
    role: UserRole,
    actor: AuthUser,
) {
    return updateUserRole(id, role, actor)
}

export async function getAdminStatsService() {
    return getAdminStats();
}
import bcrypt from "bcrypt";
import type { AuthUser } from "../types/auth";
import { getUserById, updateUserDisplayName, getAccountDeletionPassword, deleteApplicationAccount } from "../db/queries/users";

export async function getUserByIdService(userId: string) {
    return getUserById(userId);
}

export async function updateDisplayNameService(
    userId: string,
    displayName: string
) {
    return updateUserDisplayName(userId, displayName);
}

export async function deleteOwnAccount(actor: AuthUser, password: string, preservePublished: boolean) {
    const storedPassword = await getAccountDeletionPassword(actor.id, actor.sessionVersion);
    if (!storedPassword || !await bcrypt.compare(password, storedPassword)) return false;

    return deleteApplicationAccount(actor.id, actor.sessionVersion, preservePublished);
}

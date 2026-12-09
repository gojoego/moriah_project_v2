import { Response, NextFunction } from "express";

import { AuthRequest } from "../types/auth";

import { getUserByIdService, updateDisplayNameService, deleteOwnAccount } from "../services/usersService";

import { getZodErrorMessage } from "../utils/zod"

import { updateDisplayNameSchema, deleteAccountSchema } from "../schemas/users"

export async function getUserByIdController(
    req: AuthRequest,
    res: Response, 
    next: NextFunction
) {
    try {
        if (!req.user) {
            return res.status(401).json({
                error: "Unauthorized",
            });
        }

        const userId = req.user.id;

        const user = await getUserByIdService(userId);

        if (!user) {
            return res.status(404).json({ error: "User not found"});
        }

        return res.json({
            id: user.id,
            displayName: user.display_name,
            email: user.email,
            role: user.role
        });
    } catch (error) {
        next(error);
    }
}

export async function updateDisplayNameController(
    req: AuthRequest,
    res: Response
) {
    const parsed = updateDisplayNameSchema.safeParse(req.body);

    if (!parsed.success) {
        return res.status(400).json({
            error: getZodErrorMessage(parsed.error),
        });
    }

    if (!req.user) {
        return res.status(401).json({
            error: "Unauthorized",
        });
    }

    const updatedUser = await updateDisplayNameService(
        req.user.id,
        parsed.data.displayName
    );
    
    return res.status(200).json({
        id: updatedUser.id,
        displayName: updatedUser.display_name,
        email: updatedUser.email,
        role: updatedUser.role,
    });
}

export async function deleteOwnAccountController(req: AuthRequest, res: Response, next: NextFunction) {
    if (!req.user) return res.status(401).json({ error: "Unauthorized" });
    const parsed = deleteAccountSchema.safeParse(req.body);
    if (!parsed.success) {
        return res.status(400).json({ error: "Provide your password and a remembrance preference." });
    }

    try {
        const { password, remembrances } = parsed.data;
        const deleted = await deleteOwnAccount(req.user, password, remembrances === "preserve");
        if (!deleted) return res.status(403).json({ error: "Unable to verify your account or password." });
        return res.status(204).end();
    } catch (error) {
        if (error && typeof error === "object" && "constraint" in error &&
            error.constraint === "last_administrator") {
            return res.status(409).json({ error: "The last administrator cannot delete their account." });
        }
        next(error);
    }
}

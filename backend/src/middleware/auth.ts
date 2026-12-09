import { Response, NextFunction } from "express";
import { getSessionAccount } from "../db/queries/users";
import { verifyToken } from "../utils/jwt";
import { AuthRequest } from "../types/auth";

export async function authMiddleware(req: AuthRequest, res: Response, next: NextFunction) {
    res.set("Cache-Control", "no-store");
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith("Bearer ")) {
        return res.status(401).json({ error: "Missing or invalid auth header" });
    }

    const token = authHeader.slice("Bearer ".length).trim();
    if (!token) return res.status(401).json({ error: "No token provided" });

    let claims;
    try {
        claims = verifyToken(token);
    } catch {
        return res.status(401).json({ error: "Unauthorized" });
    }

    try {
        const account = await getSessionAccount(claims.sub);
        if (!account || account.session_version !== claims.sv) {
            return res.status(401).json({ error: "Unauthorized" });
        }
        req.user = { id: account.id, role: account.role, sessionVersion: account.session_version };
        next();
    } catch (error) {
        next(error);
    }
}

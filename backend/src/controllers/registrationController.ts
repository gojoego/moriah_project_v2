import type { Response } from "express";
import type { AuthRequest } from "../types/auth";
import { changeSignupAccess, readSignupAccess } from "../db/queries/registration";
import { idSchema } from "../schemas/admin";
import { approvalPage, registrationMode, signupApproval } from "../schemas/registration";

export async function getSignupAccess(req: AuthRequest, res: Response) {
    if (!req.user) return res.sendStatus(401);
    const page = approvalPage.safeParse(req.query);
    if (!page.success) return res.status(400).json({ error: "Invalid page" });
    const access = await readSignupAccess(req.user, page.data.offset);
    if (!access) return res.status(403).json({ error: "Forbidden" });
    return res.json(access);
}

export async function changeRegistrationMode(req: AuthRequest, res: Response) {
    if (!req.user) return res.sendStatus(401);
    const input = registrationMode.safeParse(req.body);
    if (!input.success) return res.status(400).json({ error: "Invalid registration mode" });
    const result = await changeSignupAccess(req.user, { kind: "mode", mode: input.data.mode });
    if (result === "forbidden") return res.status(403).json({ error: "Forbidden" });
    return res.status(204).send();
}

export async function approveSignupEmail(req: AuthRequest, res: Response) {
    if (!req.user) return res.sendStatus(401);
    const input = signupApproval.safeParse(req.body);
    if (!input.success) return res.status(400).json({ error: "Invalid email address" });
    const result = await changeSignupAccess(req.user, { kind: "add", email: input.data.email });
    if (result === "forbidden") return res.status(403).json({ error: "Forbidden" });
    if (result === "duplicate") return res.status(409).json({ error: "Email already approved" });
    return res.status(201).send();
}

export async function removeSignupEmail(req: AuthRequest, res: Response) {
    if (!req.user) return res.sendStatus(401);
    const id = idSchema.safeParse(req.params.id);
    if (!id.success) return res.status(400).json({ error: "Invalid approval ID" });
    const result = await changeSignupAccess(req.user, { kind: "remove", id: id.data });
    if (result === "forbidden") return res.status(403).json({ error: "Forbidden" });
    if (result === "missing") return res.status(404).json({ error: "Approval not found" });
    return res.status(204).send();
}

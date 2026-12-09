import { AuthRequest } from "../types/auth";
import { revokeAccountSessions } from "../db/queries/users";

import { Request, Response, NextFunction } from "express";

import { signupSchema, loginSchema, requestSignupCodeSchema } from "../schemas/auth";
import { getZodErrorMessage } from "../utils/zod";
import { 
    signupService,
    requestSignupCode,
    loginService, 
    forgotPasswordService, 
    resetPasswordService
} from "../services/authService";
import { forgotPasswordSchema, resetPasswordSchema } from "../schemas/passwordReset";

export async function signupCodeController(req: Request, res: Response, next: NextFunction) {
    const parsed = requestSignupCodeSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid email address" });

    try {
        await requestSignupCode(parsed.data.email);
        return res.status(202).json({ message: "If this email can register, a verification code will be sent." });
    } catch (error) {
        next(error);
    }
}

export async function signupController(
    req: Request, 
    res: Response,
    next: NextFunction
) {
    try {
        const parsed = signupSchema.safeParse(req.body);

        if (!parsed.success) {
            return res.status(400).json({
                error: getZodErrorMessage(parsed.error),
            });
        }

        const result = await signupService(parsed.data);

        if (result.status === "invite_only") {
            return res.status(403).json({
                error: "Signups are currently invite-only.",
            });
        }

        if (result.status === "duplicate_email" || result.status === "invalid_verification") {
            return res.status(400).json({
                error: "Invalid or expired signup verification code",
            });
        }
        
        return res.status(201).json({
            user: result.user,
            token: result.token,
        });
    } catch (error) {
        next(error);
    }
}

export async function loginController(
    req: Request,
    res: Response, 
    next: NextFunction
) {
    try {
        if (!req.body) {
            return res.status(400).json({ error: "Missing request body" });
        }

        const parsed = loginSchema.safeParse(req.body);

        if (!parsed.success) {
            return res.status(400).json({
                error: getZodErrorMessage(parsed.error),
            });
        }

        const { email, password } = parsed.data;

        const result = await loginService(email, password);

        if (result.status === "invalid_credentials") {
            return res.status(401).json({
                error: "Invalid credentials",
            });
        }

        return res.json({ 
            token: result.token
        });        
    } catch(error) {
        next(error);
    }
}

export async function forgotPasswordController(
    req: Request, 
    res: Response, 
    next: NextFunction
){
    try {
        if (!req.body) {
            return res.status(400).json({ error: "Missing request body" });
        }

        const parsed = forgotPasswordSchema.safeParse(req.body);

        if (!parsed.success) {
            return res.status(400).json({
                error: getZodErrorMessage(parsed.error),
            });
        }

        const { email } = parsed.data;

        const result = await forgotPasswordService(email);

        return res.json({
            message: result.message,
        });
    } catch (error) {
        next(error);
    }  
}

export async function resetPasswordController(
    req: Request, 
    res: Response, 
    next: NextFunction    
){
    try {
        if (!req.body) {
            return res.status(400).json({
                error: "Missing request body"
            });
        }

        const parsed = resetPasswordSchema.safeParse(req.body);

        if (!parsed.success) {
            return res.status(400).json({
                error: getZodErrorMessage(parsed.error),
            });
        }

        const { token, password } = parsed.data;

        const result = await resetPasswordService(token, password);

        if (result.status === "invalid_token") {
            return res.status(400).json({
                error: result.message,
            });
        }

        return res.json({
            message: result.message,
        });

    } catch (error) {
        next(error);
    }    
}

export async function logoutController(req: AuthRequest, res: Response, next: NextFunction) {
    const account = req.user;
    if (!account) return res.status(401).json({ error: "Unauthorized" });

    try {
        await revokeAccountSessions(account.id, account.sessionVersion);
        return res.status(204).end();
    } catch (error) {
        next(error);
    }
}

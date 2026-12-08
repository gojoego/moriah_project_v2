import { randomUUID } from "node:crypto";
import { NextFunction, Request, Response } from "express";

export function requestIdMiddleware(_req: Request, res: Response, next: NextFunction) {
    const requestId = randomUUID();
    res.setHeader("x-request-id", requestId);
    res.locals.requestId = requestId;
    next();
}

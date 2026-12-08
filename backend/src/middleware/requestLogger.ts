import { NextFunction, Request, Response } from "express";

export function requestLogger(
    req: Request,
    res: Response,
    next: NextFunction
) {
    const start = Date.now();

    res.on("finish", () => {
        const durationMs = Date.now() - start;

        console.log(
            JSON.stringify({
                level: "info",
                message: "HTTP request completed",
                requestId: res.locals.requestId,
                method: req.method,
                statusCode: res.statusCode,
                durationMs,
            })
        );
    });

    next();
}
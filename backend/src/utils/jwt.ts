import jwt from "jsonwebtoken";
import { z } from "zod";

const SECRET = process.env.JWT_SECRET;
if (!SECRET && !["development", "test"].includes(process.env.NODE_ENV ?? "")) {
    throw new Error("JWT_SECRET is required in production");
}

const signingKey = SECRET ?? "dev-only-secret";
const algorithm = "HS256";
const issuer = "moriah-api";
const audience = "moriah-web";
const lifetime = "24h";

const sessionClaims = z.object({
    sub: z.guid(),
    sv: z.uuid(),
    iat: z.number().int(),
    exp: z.number().int(),
});

export function signToken({ id, sessionVersion }: { id: string; sessionVersion: string }): string {
    return jwt.sign({ sv: sessionVersion }, signingKey, {
        algorithm,
        issuer,
        audience,
        subject: id,
        expiresIn: lifetime,
    });
}

export function verifyToken(token: string) {
    return sessionClaims.parse(jwt.verify(token, signingKey, {
        algorithms: [algorithm],
        issuer,
        audience,
        maxAge: lifetime,
    }));
}

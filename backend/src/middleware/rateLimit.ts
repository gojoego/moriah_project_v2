import rateLimit from "express-rate-limit";

const generalIpOptions = {
    windowMs: 15 * 60 * 1000,
    max: 100,
    standardHeaders: true,
    legacyHeaders: false,
};

export const rateLimiter = rateLimit(generalIpOptions);
export const feedbackRateLimiter = rateLimit(generalIpOptions);

export const commentCreationLimiter = rateLimit(generalIpOptions);
export const commentAccessLimiter = rateLimit(generalIpOptions);

export const postsLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 100
});

export const loginAccountRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,

    keyGenerator: (req) => {
        const email =
            typeof req.body?.email === "string"
                ? req.body.email.trim().toLowerCase()
                : "unknown";

        return email;
    },
    standardHeaders: true,
    legacyHeaders: false,
});

export const forgotPasswordAccountRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5,

    keyGenerator: (req) => {
        const email =
            typeof req.body?.email === "string"
                ? req.body.email.trim().toLowerCase()
                : "unknown";

        return email;
    },
    standardHeaders: true,
    legacyHeaders: false,
});

export const resourceRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 60,
    standardHeaders: true,
    legacyHeaders: false,
});

export const chatResourceRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: true,
    legacyHeaders: false,
});

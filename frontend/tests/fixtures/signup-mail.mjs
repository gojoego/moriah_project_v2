import { createServer } from "node:http";

const mailbox = new Map();

createServer(async (request, response) => {
    const url = new URL(request.url, "http://127.0.0.1");
    response.setHeader("Content-Type", "application/json");

    if (request.method === "GET" && url.pathname === "/health") {
        response.end("{}");
        return;
    }
    if (request.method === "GET" && url.pathname === "/mail") {
        const code = mailbox.get(url.searchParams.get("email"));
        response.statusCode = code ? 200 : 404;
        response.end(JSON.stringify({ code }));
        return;
    }
    if (request.method === "POST" && url.pathname === "/emails") {
        try {
            let body = "";
            for await (const chunk of request) body += chunk;
            const { to, text } = JSON.parse(body);
            const code = text.match(/verification code is ([a-f0-9]{32})\./)?.[1];
            const email = Array.isArray(to) ? to[0] : to;
            if (code && /^e2e-signup-(chromium|firefox|webkit)@moriahproject\.org$/.test(email)) {
                mailbox.set(email, code);
                response.end(JSON.stringify({ id: "synthetic-email" }));
                return;
            }
        } catch {
            // The isolated test provider responds with a fixed failure.
        }
    }

    response.statusCode = 400;
    response.end(JSON.stringify({ message: "Unexpected synthetic mail request" }));
}).listen(45991, "127.0.0.1");

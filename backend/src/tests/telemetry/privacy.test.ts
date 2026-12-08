import * as Sentry from "@sentry/node";
import { errorOnlyTelemetry } from "../../instrumentation";

test("backend Sentry transport emits only sanitized exception envelopes", async () => {
    const send = jest.fn(async () => ({}));
    const client = Sentry.init({
        ...errorOnlyTelemetry,
        dsn: "http://synthetic@127.0.0.1:1/1",
        enabled: true,
        transport: () => ({ send, flush: async () => true }),
    });
    const transport = client?.getTransport();
    expect(transport).toBeDefined();

    const canary = "synthetic-private-content";
    Sentry.withScope(scope => {
        scope.setUser({ email: `${canary}@example.invalid` });
        scope.setExtra("privateConversation", canary);
        scope.setContext("ai", { input: canary, output: canary });
        scope.addAttachment({ filename: canary, data: canary });
        Sentry.addBreadcrumb({ message: canary });
        Sentry.captureException(new Error(canary));
    });
    await Sentry.flush();
    expect(send).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(send.mock.calls)).toContain("Backend exception");
    expect(JSON.stringify(send.mock.calls)).not.toContain(canary);
    expect(JSON.stringify(send.mock.calls)).not.toContain("stacktrace");

    send.mockClear();
    await transport?.send([{ event_id: "1".repeat(32), sent_at: new Date().toISOString() }, [
        [{ type: "transaction" }, { transaction: canary }],
        [{ type: "attachment", filename: canary, length: Buffer.byteLength(canary) }, Buffer.from(canary)],
    ]]);
    expect(send).not.toHaveBeenCalled();
    await Sentry.close();
});

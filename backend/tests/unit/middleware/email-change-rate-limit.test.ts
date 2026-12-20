import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createAccountRateLimiter } from "../../../src/middleware/rate-limit.middleware";

describe("Authenticated account rate limiting", () => {
    it("groups requests by authenticated account, not by target email or session", async () => {
        const app = express();
        app.use(express.json());

        // Simulate the trusted auth middleware only in this test app.
        app.post(
            "/:userId/:sessionId",
            (req, _res, next) => {
                req.user = {
                    userId: String(req.params.userId),
                    sessionId: String(req.params.sessionId),
                };
                next();
            },
            createAccountRateLimiter({
                identifier: "test-authenticated-email-change",
                limit: 1,
                source: "user",
                kind: "userId",
                field: "userId",
            }),
            (_req, res) => { res.status(204).send(); },
        );

        const first = await request(app).post("/101/201")
            .send({ newEmail: "first@splitly.test", userId: "999" });
        const second = await request(app).post("/101/202")
            .send({ newEmail: "other@splitly.test", userId: "998" });
        const other = await request(app).post("/102/203")
            .send({ newEmail: "first@splitly.test" });

        expect(first.status).toBe(204);
        expect(second.status).toBe(429);
        expect(second.body.error.code).toBe("RATE_LIMIT_EXCEEDED");
        expect(other.status).toBe(204);
    });
});

import { describe, expect, it } from "vitest";

import {
    hashEmailChangeCode,
    verifyEmailChangeCode,
    hashEmailVerificationCode,
    verifyEmailVerificationCode,
} from "../../../src/utils/auth/emailVerificationCode";

const SECRET = "email-change-test-secret";
const CODE = "483921";

const context = {
    userId: "101",
    sessionId: "201",
    requestId: "8bf3ebe0-b50d-42d5-8945-e7dd044dbdc0",
    newEmail: "new@example.com",
};

describe("email change verification code", () => {
    it("generates a deterministic hash and verifies the correct code", () => {
        const hash = hashEmailChangeCode(CODE, context, SECRET);

        expect(hash).toMatch(/^[a-f0-9]{64}$/);
        expect(hashEmailChangeCode(CODE, context, SECRET))
            .toBe(hash);

        expect(verifyEmailChangeCode(CODE, hash, context, SECRET))
            .toBe(true);
    });

    it("rejects an incorrect code", () => {
        const hash = hashEmailChangeCode(CODE, context, SECRET);

        expect(verifyEmailChangeCode("123456", hash, context, SECRET))
            .toBe(false);
    });

    it("rejects an incorrect secret", () => {
        const hash = hashEmailChangeCode(CODE, context, SECRET);

        expect(
            verifyEmailChangeCode(
                CODE, hash, context, "different-secret",
            ),
        ).toBe(false);
    });

    it.each([
        ["user", { ...context, userId: "102" }],
        ["session", { ...context, sessionId: "202" }],
        [
            "request",
            {
                ...context,
                requestId: "6d7632d6-2810-484a-9519-77ed00b25481",
            },
        ],
        ["email", { ...context, newEmail: "other@example.com" }],
    ])("rejects a different %s", (_description, changedContext) => {
        const hash = hashEmailChangeCode(CODE, context, SECRET);

        expect(
            verifyEmailChangeCode(CODE, hash, changedContext, SECRET),
        ).toBe(false);
    });

    it("isolates registration and email-change codes", () => {
        const registrationHash =
            hashEmailVerificationCode(CODE, SECRET);

        const emailChangeHash =
            hashEmailChangeCode(CODE, context, SECRET);

        expect(registrationHash).not.toBe(emailChangeHash);

        expect(
            verifyEmailChangeCode(
                CODE, registrationHash, context, SECRET,
            ),
        ).toBe(false);

        expect(
            verifyEmailVerificationCode(
                CODE, emailChangeHash, SECRET,
            ),
        ).toBe(false);
    });

    it.each(["", "invalid-hash", "a".repeat(65)])(
        "rejects a malformed stored hash",
        (storedHash) => {
            expect(
                verifyEmailChangeCode(
                    CODE, storedHash, context, SECRET,
                ),
            ).toBe(false);
        },
    );

    it("rejects malformed verification codes", () => {
        const hash = hashEmailChangeCode(CODE, context, SECRET);

        expect(() => hashEmailChangeCode("123", context, SECRET))
            .toThrow();

        expect(
            verifyEmailChangeCode("123", hash, context, SECRET),
        ).toBe(false);
    });
});
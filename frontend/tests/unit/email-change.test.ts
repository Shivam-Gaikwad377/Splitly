import { AxiosError, AxiosHeaders } from "axios";
import { describe, expect, it } from "vitest";
import {
    validateEmailChangeRequest,
    validateEmailChangeCode,
    getEmailChangeError,
} from "../../src/features/users/email-change";

const input = { newEmail: " NEW@Example.COM ", currentPassword: "  PaSsWoRd  " };

function apiError(status: number, code: string, retryAfter?: string) {
    const headers = new AxiosHeaders();
    if (retryAfter !== undefined) headers.set("Retry-After", retryAfter);
    return new AxiosError("Request failed", undefined, undefined, undefined, {
        status,
        statusText: "",
        data: { success: false, error: { code } },
        headers,
        config: { headers: new AxiosHeaders() },
    });
}

describe("email change validation", () => {
    it("normalizes the email but preserves the exact current password", () => {
        expect(validateEmailChangeRequest(input, "old@example.com")).toEqual({
            data: { newEmail: "new@example.com", currentPassword: input.currentPassword },
        });
    });

    it.each(["", "not-an-email", "a..b@example.com", "a@localhost", `${"a".repeat(250)}@example.com`])(
        "rejects an invalid email: %s", (newEmail) => {
            expect(validateEmailChangeRequest({ ...input, newEmail }, "old@example.com"))
                .toMatchObject({ error: { field: "newEmail" } });
        },
    );

    it("rejects the current email after normalization", () => {
        expect(validateEmailChangeRequest(input, "new@example.com"))
            .toMatchObject({ error: { field: "newEmail" } });
    });

    it("rejects only an empty current password", () => {
        expect(validateEmailChangeRequest({ ...input, currentPassword: "" }, "old@example.com"))
            .toMatchObject({ error: { field: "currentPassword" } });
        expect(validateEmailChangeRequest({ ...input, currentPassword: " " }, "old@example.com"))
            .toHaveProperty("data.currentPassword", " ");
    });

    it.each(["", "12345", "1234567", "12345a", " 012345", "１２３４５６"])("rejects invalid code %s", (code) => {
        expect(validateEmailChangeCode(code)).toBe(false);
    });

    it("accepts six digits with a leading zero", () => {
        expect(validateEmailChangeCode("012345")).toBe(true);
    });
});

describe("email change error handling", () => {
    it.each([
        [403, "INCORRECT_PASSWORD", "currentPassword"],
        [409, "EMAIL_UNCHANGED", "newEmail"],
        [409, "EMAIL_UNAVAILABLE", "newEmail"],
    ] as const)("maps %s %s to the affected field", (status, code, field) => {
        expect(getEmailChangeError(apiError(status, code), "request")).toMatchObject({ field });
    });

    it("explains invalid codes without claiming why the code failed", () => {
        expect(getEmailChangeError(apiError(400, "INVALID_EMAIL_CHANGE_CODE"), "confirm"))
            .toMatchObject({ field: "code", message: expect.stringContaining("start over") });
    });

    it("requires restarting when the email becomes unavailable during confirmation", () => {
        expect(getEmailChangeError(apiError(409, "EMAIL_UNAVAILABLE"), "confirm"))
            .toMatchObject({ restartRequired: true });
    });

    it("explains that the email must be verified first", () => {
        expect(getEmailChangeError(apiError(403, "EMAIL_NOT_VERIFIED"), "request").message)
            .toMatch(/verify your current email/i);
    });

    it("uses the server's retry-after seconds", () => {
        const now = 1_000_000;
        expect(getEmailChangeError(apiError(429, "RATE_LIMIT_EXCEEDED", "42"), "request", now))
            .toMatchObject({ retryAt: now + 42_000 });
    });

    it("uses the documented 15-minute window when retry information is unavailable", () => {
        const now = 1_000_000;
        expect(getEmailChangeError(apiError(429, "RATE_LIMIT_EXCEEDED"), "confirm", now))
            .toMatchObject({ retryAt: now + 900_000 });
    });

    it("honors a Retry-After HTTP date", () => {
        const now = 1_000_000;
        expect(getEmailChangeError(apiError(429, "RATE_LIMIT_EXCEEDED", new Date(now + 60_000).toUTCString()), "confirm", now))
            .toMatchObject({ retryAt: now + 60_000 });
    });

    it("reports delivery failure without treating the request as successful", () => {
        expect(getEmailChangeError(apiError(503, "EMAIL_DELIVERY_FAILED"), "request").message)
            .toMatch(/deliver/i);
    });

    it("does not report success or suggest blindly retrying an ambiguous confirmation", () => {
        expect(getEmailChangeError(new AxiosError("Network Error"), "confirm"))
            .toMatchObject({ outcomeUnknown: true, message: expect.stringContaining("signing in") });
        expect(getEmailChangeError(apiError(500, "INTERNAL_ERROR"), "confirm"))
            .toMatchObject({ outcomeUnknown: true });
    });
});

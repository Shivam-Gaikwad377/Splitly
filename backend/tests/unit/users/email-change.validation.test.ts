import { describe, expect, it } from "vitest";

import {
    requestEmailChangeSchema,
    confirmEmailChangeSchema,
} from "../../../src/modules/users/users.validation";

describe("requestEmailChangeSchema", () => {
    const validInput = {
        newEmail: "new@example.com",
        currentPassword: "Test@12345",
    };

    it("normalizes the new email address", () => {
        expect(
            requestEmailChangeSchema.parse({
                ...validInput,
                newEmail: "  NEW@Example.com  ",
            }),
        ).toEqual(validInput);
    });

    it("preserves the current password exactly", () => {
        const input = {
            ...validInput,
            currentPassword: "  Test@12345  ",
        };

        expect(requestEmailChangeSchema.parse(input))
            .toEqual(input);
    });

    it.each([
        ["missing email", { currentPassword: "Test@12345" }],
        ["missing password", { newEmail: "new@example.com" }],
        ["invalid email", { ...validInput, newEmail: "invalid" }],
        ["empty email", { ...validInput, newEmail: "" }],
        ["empty password", { ...validInput, currentPassword: "" }],
        ["numeric password", { ...validInput, currentPassword: 12345 }],
        [
            "oversized email",
            { ...validInput, newEmail: `${"a".repeat(255)}@example.com` },
        ],
        ["unknown field", { ...validInput, userId: "123" }],
    ])("rejects %s", (_description, input) => {
        expect(
            requestEmailChangeSchema.safeParse(input).success,
        ).toBe(false);
    });
});

describe("confirmEmailChangeSchema", () => {
    const validInput = {
        requestId: "8bf3ebe0-b50d-42d5-8945-e7dd044dbdc0",
        code: "483921",
    };

    it("accepts a valid confirmation request", () => {
        expect(confirmEmailChangeSchema.parse(validInput))
            .toEqual(validInput);
    });

    it.each([
        ["missing request ID", { code: "483921" }],
        ["missing code", { requestId: validInput.requestId }],
        ["invalid request ID", { ...validInput, requestId: "invalid" }],
        ["short code", { ...validInput, code: "12345" }],
        ["long code", { ...validInput, code: "1234567" }],
        ["alphabetical code", { ...validInput, code: "abcdef" }],
        ["numeric code", { ...validInput, code: 483921 }],
        ["unknown field", { ...validInput, userId: "123" }],
    ])("rejects %s", (_description, input) => {
        expect(
            confirmEmailChangeSchema.safeParse(input).success,
        ).toBe(false);
    });
});
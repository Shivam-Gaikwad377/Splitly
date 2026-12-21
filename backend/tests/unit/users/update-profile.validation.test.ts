import { describe, expect, it } from "vitest";
import { updateProfileSchema } from "../../../src/modules/users/users.validation";

describe("updateProfileSchema", () => {
    it("trims a valid name and preserves an omitted phone field", () => {
        expect(updateProfileSchema.parse({ name: "  Updated Name  " }))
            .toEqual({ name: "Updated Name" });
    });

    it.each([
        ["direct update", { phone: "+12025550124" }],
        ["direct removal", { phone: null }],
        ["mixed update", { name: "Changed", phone: null }],
        ["empty update", {}],
        ["blank name", { name: "   " }],
        ["name longer than 100 characters", { name: "a".repeat(101) }],
        ["invalid phone", { phone: "invalid" }],
        ["missing country code", { phone: "2025550124" }],
        ["attempted email update", { name: "Updated Name", email: "other@example.com" }],
    ])("rejects %s", (_description, input) => {
        expect(updateProfileSchema.safeParse(input).success).toBe(false);
    });

});

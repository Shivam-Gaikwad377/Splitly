import { describe, expect, it } from "vitest";
import { requestPhoneChangeSchema } from "../../../src/modules/users/users.validation";
import { hashPhoneChangeCode, verifyPhoneChangeCode } from "../../../src/utils/auth/emailVerificationCode";

describe("phone change", () => {
    const currentPassword = "  unchanged  ";
    it("normalizes additions, supports explicit removal and preserves passwords", () => {
        expect(requestPhoneChangeSchema.parse({ currentPassword, newPhone: "+1 202 555 0126" }))
            .toEqual({ currentPassword, newPhone: "+12025550126" });
        expect(requestPhoneChangeSchema.parse({ currentPassword, newPhone: null }).newPhone).toBeNull();
    });
    it.each([undefined, "", "2025550126", "invalid"])("rejects %s", newPhone => {
        expect(requestPhoneChangeSchema.safeParse({ currentPassword, newPhone }).success).toBe(false);
    });
    const context = { userId: "1", sessionId: "2", requestId: "abc", newPhone: null };
    const hash = hashPhoneChangeCode("012345", context, "test");
    it("binds a removal to the exact account, session, request and target", () => {
        expect(verifyPhoneChangeCode("012345", hash, context, "test")).toBe(true);
        for (const change of [{ userId: "2" }, { sessionId: "3" }, { requestId: "xyz" }, { newPhone: "+12025550126" }]) {
            expect(verifyPhoneChangeCode("012345", hash, { ...context, ...change }, "test")).toBe(false);
        }
        expect(verifyPhoneChangeCode("123456", hash, context, "test")).toBe(false);
    });
});

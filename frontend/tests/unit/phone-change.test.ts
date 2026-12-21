import { expect, it } from "vitest";
import { validatePhoneChangeRequest, validatePhoneChangeCode, getPhoneChangeError } from "../../src/features/users/phone-change";

it("requires explicit removal and preserves password whitespace", () => {
    const currentPassword = "  test  ";
    const data = { newPhone: null, currentPassword };
    expect(validatePhoneChangeRequest(data, "+12025550124")).toEqual({ data });
    expect(validatePhoneChangeRequest({ ...data, newPhone: "" }, null)).toHaveProperty("error");
    expect(validatePhoneChangeRequest(data, null)).toHaveProperty("error");
});
it("keeps leading zeroes and warns after ambiguous confirmation", () => {
    expect(validatePhoneChangeCode("012345")).toBe(true);
    expect(validatePhoneChangeCode("12345")).toBe(false);
    expect(getPhoneChangeError(new Error(), "confirm").outcomeUnknown).toBe(true);
});

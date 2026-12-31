import { describe, expect, it } from "vitest";
import { resourceIdSchema } from "../../../src/modules/shared/resource";
import {
    createContactSchema,
    updateContactSchema,
} from "../../../src/modules/contacts/contacts.validation";
import { groupSchema } from "../../../src/modules/groups/groups.validation";
import { addMemberSchema } from "../../../src/modules/group-members/group-members.validation";
import {
    createExpenseSchema,
    updateExpenseSchema,
    updateParticipantSchema,
} from "../../../src/modules/expenses/expenses.validation";

describe("MVP request validation", () => {
    it("preserves BIGINT IDs and accepts safe integer identifiers", () => {
        expect(resourceIdSchema.parse("9223372036854775807")).toBe("9223372036854775807");
        expect(resourceIdSchema.parse(123)).toBe("123");
    });
    it.each(["0", "-1", "01", "1.1", "9223372036854775808", "foo", 9007199254740992, null])(
        "rejects invalid ID %s",
        (id) => {
            expect(resourceIdSchema.safeParse(id).success).toBe(false);
        },
    );
    it("normalizes and validates contacts", () => {
        expect(
            createContactSchema.parse({
                name: "  Friend  ",
                email: " FRIEND@EXAMPLE.COM ",
                phone: "+12025550125",
            }),
        ).toEqual({ name: "Friend", email: "friend@example.com", phone: "+12025550125" });
        expect(createContactSchema.safeParse({ name: " ", ownerUserId: "1" }).success).toBe(false);
        expect(updateContactSchema.safeParse({}).success).toBe(false);
        expect(updateContactSchema.parse({ phone: null, email: null })).toEqual({
            phone: null,
            email: null,
        });
    });
    it("rejects supplied ownership and unsupported fields", () => {
        expect(groupSchema.safeParse({ name: "Trip", createdBy: "1" }).success).toBe(false);
        expect(groupSchema.parse({ name: " Trip " })).toEqual({ name: "Trip" });
        expect(addMemberSchema.safeParse({ contactId: "1", userId: "1" }).success).toBe(false);
    });
    it("requires a complete participant set and protects status changes", () => {
        expect(
            createExpenseSchema.safeParse({
                amount: "1.00",
                splitMethod: "equal",
                paidByGroupMemberId: "1",
            }).success,
        ).toBe(false);
        expect(updateExpenseSchema.safeParse({ amount: "10" }).success).toBe(false);
        expect(updateExpenseSchema.safeParse({ description: null }).success).toBe(true);
        expect(
            updateParticipantSchema.safeParse({ amountOwed: "1", status: "settled" }).success,
        ).toBe(false);
    });
});

import { describe, expect, it } from "vitest";
import { buildExpenseInput, type ExpenseDraft } from "../../src/features/groups/expense-draft";
import { formatAmount, balanceLabel } from "../../src/features/splitly/format";

const base: ExpenseDraft = {
    description: " Dinner ",
    paidByGroupMemberId: "1",
    amount: "100.01",
    splitMethod: "equal",
    selected: ["1", "2"],
    shares: {},
};
describe("expense form request", () => {
    it("sends only selected participants and trims descriptions", () => {
        expect(buildExpenseInput(base)).toEqual({
            description: "Dinner",
            paidByGroupMemberId: "1",
            amount: "100.01",
            splitMethod: "equal",
            participants: [{ groupMemberId: "1" }, { groupMemberId: "2" }],
        });
    });
    it("creates exact splits using decimal strings", () => {
        expect(
            buildExpenseInput({
                ...base,
                splitMethod: "exact",
                amount: "0.30",
                shares: { "1": "0.10", "2": "0.20" },
            }).participants,
        ).toEqual([
            { groupMemberId: "1", amountOwed: "0.10" },
            { groupMemberId: "2", amountOwed: "0.20" },
        ]);
        expect(() =>
            buildExpenseInput({ ...base, splitMethod: "exact", shares: { "1": "50", "2": "50" } }),
        ).toThrow();
    });
    it("validates percentage totals", () => {
        expect(
            buildExpenseInput({
                ...base,
                splitMethod: "percentage",
                shares: { "1": "33.33", "2": "66.67" },
            }).participants,
        ).toEqual([
            { groupMemberId: "1", percentage: "33.33" },
            { groupMemberId: "2", percentage: "66.67" },
        ]);
        expect(() =>
            buildExpenseInput({
                ...base,
                splitMethod: "percentage",
                shares: { "1": "50", "2": "49" },
            }),
        ).toThrow();
    });
    it.each(["0", "-1", "1.001", "1e4", "Infinity"])("rejects invalid amount %s", (amount) =>
        expect(() => buildExpenseInput({ ...base, amount })).toThrow(),
    );
    it("rejects empty or duplicate participants and missing payer", () => {
        expect(() => buildExpenseInput({ ...base, selected: [] })).toThrow();
        expect(() => buildExpenseInput({ ...base, selected: ["1", "1"] })).toThrow();
        expect(() => buildExpenseInput({ ...base, paidByGroupMemberId: "" })).toThrow();
    });
});
describe("financial display", () => {
    it("formats signed decimal strings without losing precision", () => {
        expect(formatAmount("-123456789123456789.01")).toBe("-123,456,789,123,456,789.01");
        expect(formatAmount("0")).toBe("0.00");
        expect(balanceLabel("0.00")).toBe("Settled");
        expect(balanceLabel("-2.00")).toBe("Member owes");
        expect(balanceLabel("2.00")).toBe("Owed to member");
    });
});

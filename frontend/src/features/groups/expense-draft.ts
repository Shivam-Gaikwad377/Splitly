import type { ExpenseInput, SplitMethod } from "../splitly/splitly-api";

export interface ExpenseDraft {
    description: string;
    amount: string;
    paidByGroupMemberId: string;
    splitMethod: SplitMethod;
    selected: string[];
    shares: Record<string, string>;
}
function cents(value: string): bigint {
    if (!/^\d{1,10}(\.\d{1,2})?$/.test(value))
        throw new Error("Enter a valid amount with up to two decimal places.");
    const [whole, fraction = ""] = value.split(".");
    return BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
}
export function buildExpenseInput(draft: ExpenseDraft): ExpenseInput {
    const amount = cents(draft.amount);
    if (amount <= 0n) throw new Error("Amount must be positive.");
    if (!draft.paidByGroupMemberId) throw new Error("Select the payer.");
    if (
        !draft.selected.length ||
        draft.selected.length > 100 ||
        new Set(draft.selected).size !== draft.selected.length
    )
        throw new Error("Select between 1 and 100 unique participants.");
    const participants = draft.selected.map((groupMemberId) => {
        if (draft.splitMethod === "equal") return { groupMemberId };
        const share = draft.shares[groupMemberId] ?? "";
        if (cents(share) <= 0n) throw new Error("Every share must be positive.");
        return draft.splitMethod === "exact"
            ? { groupMemberId, amountOwed: share }
            : { groupMemberId, percentage: share };
    });
    if (draft.splitMethod === "equal" && amount < BigInt(participants.length))
        throw new Error("Amount is too small for the selected participants.");
    if (draft.splitMethod !== "equal") {
        const total = draft.selected.reduce((sum, id) => sum + cents(draft.shares[id]), 0n);
        if (draft.splitMethod === "exact" && total !== amount)
            throw new Error("Exact shares must equal the expense amount.");
        if (draft.splitMethod === "percentage" && total !== 10000n)
            throw new Error("Percentages must total 100.");
    }
    return {
        description: draft.description.trim() || null,
        amount: draft.amount,
        paidByGroupMemberId: draft.paidByGroupMemberId,
        splitMethod: draft.splitMethod,
        participants,
    };
}

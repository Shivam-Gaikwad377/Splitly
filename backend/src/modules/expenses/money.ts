import { invalid } from "../shared/resource";

export const MAX_AMOUNT_CENTS = 999999999999n;

export function toCents(value: string | number): bigint {
    const text = String(value);
    if (!/^\d{1,10}(\.\d{1,2})?$/.test(text))
        invalid("Use up to two decimal places for monetary amounts.");
    const [whole, decimal = ""] = text.split(".");
    const cents = BigInt(whole) * 100n + BigInt(decimal.padEnd(2, "0"));
    if (cents > MAX_AMOUNT_CENTS) invalid("Amount exceeds the supported limit.");
    return cents;
}

export function fromCents(cents: bigint): string {
    const sign = cents < 0n ? "-" : "";
    const absolute = cents < 0n ? -cents : cents;
    return sign + String(absolute / 100n) + "." + String(absolute % 100n).padStart(2, "0");
}

export interface SplitParticipant {
    groupMemberId: string;
    amountOwed?: string | number;
    percentage?: string | number;
}
export type SplitMethod = "equal" | "exact" | "percentage";

export function calculateSplit(
    amount: string | number,
    method: SplitMethod,
    participants: SplitParticipant[],
) {
    const total = toCents(amount);
    if (total <= 0n) invalid("Amount must be positive.");
    if (!participants.length || participants.length > 100)
        invalid("Select between 1 and 100 participants.");
    if (new Set(participants.map((p) => p.groupMemberId)).size !== participants.length)
        invalid("Duplicate participants are not allowed.");
    const count = BigInt(participants.length);
    let shares: bigint[];
    if (method === "equal") {
        if (participants.some((p) => p.amountOwed !== undefined || p.percentage !== undefined))
            invalid("Equal splitting does not accept custom shares.");
        shares = participants.map((_, i) => total / count + (BigInt(i) < total % count ? 1n : 0n));
    } else if (method === "exact") {
        shares = participants.map((p) => {
            if (p.amountOwed === undefined || p.percentage !== undefined)
                invalid("Exact splitting requires an amount for each participant.");
            return toCents(p.amountOwed);
        });
    } else {
        const weights = participants.map((p) => {
            if (p.percentage === undefined || p.amountOwed !== undefined)
                invalid("Percentage splitting requires a percentage for each participant.");
            return toCents(p.percentage); // 100.00% = 10,000 basis points
        });
        if (weights.reduce((sum, n) => sum + n, 0n) !== 10000n)
            invalid("Percentages must total 100.");
        const products = weights.map((weight) => total * weight);
        shares = products.map((product) => product / 10000n);
        const remainder = Number(total - shares.reduce((sum, n) => sum + n, 0n));
        // Largest remainder method: deterministic ties follow request order.
        const order = products
            .map((product, index) => ({ index, remainder: product % 10000n }))
            .sort((a, b) =>
                a.remainder === b.remainder
                    ? a.index - b.index
                    : a.remainder > b.remainder
                      ? -1
                      : 1,
            );
        for (const entry of order.slice(0, remainder)) shares[entry.index] += 1n;
    }
    if (shares.some((share) => share <= 0n))
        invalid("Every selected participant must owe at least 0.01.");
    if (shares.reduce((sum, n) => sum + n, 0n) !== total)
        invalid("Participant shares must equal the expense amount.");
    return participants.map((p, i) => ({
        groupMemberId: p.groupMemberId,
        amountOwed: fromCents(shares[i]),
    }));
}

import { describe, expect, it } from "vitest";
import { calculateSplit, toCents, fromCents } from "../../../src/modules/expenses/money";

const three = ["1", "2", "3"].map((groupMemberId) => ({ groupMemberId }));
describe("exact monetary allocation", () => {
    it("uses integer cents and preserves the total", () => {
        expect(toCents("9999999999.99")).toBe(999999999999n);
        expect(fromCents(-12345n)).toBe("-123.45");
        expect(calculateSplit("100.00", "equal", three).map((p) => p.amountOwed)).toEqual([
            "33.34",
            "33.33",
            "33.33",
        ]);
    });
    it("supports exact splits without binary floating point errors", () => {
        expect(
            calculateSplit("0.30", "exact", [
                { groupMemberId: "1", amountOwed: "0.10" },
                { groupMemberId: "2", amountOwed: "0.20" },
            ]).map((p) => p.amountOwed),
        ).toEqual(["0.10", "0.20"]);
    });
    it("allocates percentage rounding by largest remainder", () => {
        expect(
            calculateSplit("10.01", "percentage", [
                { groupMemberId: "1", percentage: "33.33" },
                { groupMemberId: "2", percentage: "33.33" },
                { groupMemberId: "3", percentage: "33.34" },
            ]).map((p) => p.amountOwed),
        ).toEqual(["3.34", "3.33", "3.34"]);
    });
    it("supports the maximum allowed amount", () => {
        const shares = calculateSplit("9999999999.99", "percentage", [
            { groupMemberId: "1", percentage: "50" },
            { groupMemberId: "2", percentage: "50" },
        ]);
        expect(shares.reduce((sum, p) => sum + toCents(p.amountOwed), 0n)).toBe(999999999999n);
    });
    it.each(["0", "-1", "1.001", "10000000000", "NaN", "Infinity", "1e4"])(
        "rejects invalid total %s",
        (amount) => {
            expect(() => calculateSplit(amount, "equal", three)).toThrow();
        },
    );
    it("rejects invalid participant sets", () => {
        expect(() => calculateSplit("1", "equal", [])).toThrow();
        expect(() => calculateSplit("1", "equal", [three[0], three[0]])).toThrow();
        expect(() => calculateSplit("0.02", "equal", three)).toThrow();
        expect(() =>
            calculateSplit("10", "equal", [{ groupMemberId: "1", amountOwed: "10" }]),
        ).toThrow();
    });
    it("rejects exact or percentage totals that do not match", () => {
        expect(() =>
            calculateSplit("10", "exact", [{ groupMemberId: "1", amountOwed: "9.99" }]),
        ).toThrow();
        expect(() =>
            calculateSplit("10", "percentage", [{ groupMemberId: "1", percentage: "99.99" }]),
        ).toThrow();
        expect(() =>
            calculateSplit("10", "percentage", [
                { groupMemberId: "1", percentage: "0" },
                { groupMemberId: "2", percentage: "100" },
            ]),
        ).toThrow();
    });
});

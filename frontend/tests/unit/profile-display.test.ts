import { describe, expect, it } from "vitest";

import {
    getProfileInitials,
    getProfileNameError,
    hasProfileNameChanged,
    MAX_PROFILE_NAME_LENGTH,
} from "../../src/features/users/profile-display";

describe("profile initials", () => {
    it.each([
        ["Shivam Gaikwad", "SG"],
        ["  Shivam   Raj Gaikwad  ", "SG"],
        ["shivam", "S"],
        ["", "?"],
        ["  ", "?"],
        ["शिवम गायकवाड", "शग"],
        ["😀 Test", "😀T"],
    ])("derives initials from %j", (name, initials) => {
        expect(getProfileInitials(name)).toBe(initials);
    });
});

describe("profile name editing", () => {
    it.each(["", "   "])("rejects a blank name %j", (name) => {
        expect(getProfileNameError(name)).toBe("Enter your full name.");
    });

    it("enforces the 100-character limit after trimming", () => {
        const maximum = "a".repeat(MAX_PROFILE_NAME_LENGTH);
        expect(getProfileNameError(`  ${maximum}  `)).toBeNull();
        expect(getProfileNameError(maximum + "a")).not.toBeNull();
    });

    it("accepts valid names without imposing restrictions on language or punctuation", () => {
        expect(getProfileNameError("  शिवम गायकवाड  ")).toBeNull();
        expect(getProfileNameError("Anne-Marie O'Neil")).toBeNull();
    });

    it("does not treat surrounding whitespace as an update", () => {
        expect(hasProfileNameChanged("  Shivam Gaikwad  ", "Shivam Gaikwad")).toBe(false);
        expect(hasProfileNameChanged("Shivam G", "Shivam Gaikwad")).toBe(true);
    });
});

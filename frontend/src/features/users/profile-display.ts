/** Derive an avatar from the first and last words without storing new data. */
export function getProfileInitials(name: string): string {
    const words = name.trim().split(/\s+/u).filter(Boolean);
    const first = words[0];
    if (!first) return "?";

    const firstLetter = Array.from(first)[0];
    const last = words.length > 1 ? Array.from(words[words.length - 1])[0] : "";
    return (firstLetter + last).toUpperCase();
}

export const MAX_PROFILE_NAME_LENGTH = 100;

/** Match the existing backend name contract before submitting a patch. */
export function getProfileNameError(name: string): string | null {
    const length = name.trim().length;
    if (length === 0) return "Enter your full name.";
    if (length > MAX_PROFILE_NAME_LENGTH) {
        return "Your name must be 100 characters or fewer.";
    }
    return null;
}

export function hasProfileNameChanged(draft: string, currentName: string): boolean {
    return draft.trim() !== currentName;
}

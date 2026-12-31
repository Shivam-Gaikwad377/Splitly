import axios, { AxiosHeaders } from "axios";
import type { RequestEmailChangeInput } from "./users-api";

type Phase = "request" | "confirm";

export interface EmailChangeFeedback {
    message: string;
    field?: "newEmail" | "currentPassword" | "code";
    retryAt?: number;
    restartRequired?: boolean;
    outcomeUnknown?: boolean;
}

// Match the backend's Zod email format without adding a frontend dependency.
// The backend remains authoritative.
const EMAIL_PATTERN = /^(?:[A-Za-z0-9_'+-]+\.)*[A-Za-z0-9_'+-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9-]*\.)+[A-Za-z]{2,}$/;

export function validateEmailChangeRequest(
    input: RequestEmailChangeInput,
    currentEmail: string,
): { data: RequestEmailChangeInput } | { error: EmailChangeFeedback } {
    const newEmail = input.newEmail.trim().toLowerCase();

    if (!newEmail || newEmail.length > 254 || !EMAIL_PATTERN.test(newEmail)) {
        return { error: { field: "newEmail", message: "Enter a valid email address (up to 254 characters)." } };
    }

    if (newEmail === currentEmail.trim().toLowerCase()) {
        return { error: { field: "newEmail", message: "Enter an email different from your current email." } };
    }

    if (input.currentPassword.length === 0) {
        return { error: { field: "currentPassword", message: "Enter your current password." } };
    }

    return { data: { newEmail, currentPassword: input.currentPassword } };
}

export function validateEmailChangeCode(code: string): boolean {
    return /^\d{6}$/.test(code);
}

interface ApiErrorResponse {
    error?: { code?: string; message?: string };
}

function retryDeadline(header: unknown, now: number): number {
    if (typeof header === "string") {
        const value = header.trim();
        if (/^\d+$/.test(value)) {
            const deadline = now + Number(value) * 1000;
            if (Number.isSafeInteger(deadline)) return Math.max(now + 1000, deadline);
        }

        const deadline = Date.parse(value);
        if (Number.isFinite(deadline) && deadline > now) return deadline;
    }

    return now + 15 * 60 * 1000;
}

export function getEmailChangeError(
    error: unknown,
    phase: Phase,
    now = Date.now(),
): EmailChangeFeedback {
    const response = axios.isAxiosError<ApiErrorResponse>(error) ? error.response : undefined;

    if (response?.status === 429) {
        const header = response.headers instanceof AxiosHeaders
            ? response.headers.get("Retry-After")
            : Object.entries(response.headers).find(([name]) => name.toLowerCase() === "retry-after")?.[1];
        return {
            message: "Too many attempts. Wait before trying again.",
            retryAt: retryDeadline(header, now),
        };
    }

    if (phase === "confirm" && (!response || response.status >= 500)) {
        return {
            message: "The confirmation result is unknown. Do not submit again. Sign out and try signing in with your new email first, then your previous email if needed.",
            outcomeUnknown: true,
        };
    }

    switch (response?.data?.error?.code) {
        case "INCORRECT_PASSWORD":
            return { field: "currentPassword", message: "Your current password is incorrect." };
        case "EMAIL_NOT_VERIFIED":
            return { message: "Please verify your current email before changing it." };
        case "EMAIL_UNCHANGED":
        case "EMAIL_UNAVAILABLE":
            return phase === "request"
                ? { field: "newEmail", message: "This email is unavailable. Enter a different email." }
                : { message: "This email is no longer available. Start over with a different email.", restartRequired: true };
        case "INVALID_EMAIL_CHANGE_CODE":
            return { field: "code", message: "The verification code is invalid or no longer usable. Check the code or start over." };
        case "VALIDATION_ERROR":
            return { message: "Check the form values and try again." };
        case "EMAIL_DELIVERY_FAILED":
            return { message: "We could not deliver the verification email. Try again later." };
        case "ROUTE_NOT_FOUND":
            return { message: "Email change is not available on this server yet. Try again later." };
    }

    if (response?.status === 401) {
        return { message: "Your session is no longer valid. Please sign in again." };
    }

    return {
        message: response
            ? "Unable to change your email. Please try again."
            : "Unable to connect to the server. Check your connection and try again.",
    };
}

import axios, { AxiosHeaders } from "axios";
import type { RequestPhoneChangeInput } from "./users-api";

type Phase = "request" | "confirm";

export interface PhoneChangeFeedback {
    message: string;
    field?: "newPhone" | "currentPassword" | "code";
    retryAt?: number;
    restartRequired?: boolean;
    outcomeUnknown?: boolean;
}

export function validatePhoneChangeRequest(
    input: RequestPhoneChangeInput, current: string | null,
): { data: RequestPhoneChangeInput } | { error: PhoneChangeFeedback } {
    const newPhone = input.newPhone === null ? null : input.newPhone.trim();
    if (newPhone !== null && !/^\+[0-9 ().-]{7,39}$/.test(newPhone)) {
        return { error: { field: "newPhone", message: "Include the country code, e.g. +91." } };
    }
    if (newPhone === current) return { error: { field: "newPhone", message: "Enter a different number." } };
    if (!input.currentPassword) return { error: { field: "currentPassword", message: "Enter your current password." } };
    return { data: { newPhone, currentPassword: input.currentPassword } };
}

export function validatePhoneChangeCode(code: string): boolean {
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

export function getPhoneChangeError(
    error: unknown,
    phase: Phase,
    now = Date.now(),
): PhoneChangeFeedback {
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
            message: "The confirmation result is unknown. Do not submit again. Sign out and sign in with your email to check your profile.",
            outcomeUnknown: true,
        };
    }

    switch (response?.data?.error?.code) {
        case "INCORRECT_PASSWORD":
            return { field: "currentPassword", message: "Your current password is incorrect." };
        case "EMAIL_NOT_VERIFIED":
            return { message: "Please verify your current email before changing your number." };
        case "PHONE_UNCHANGED":
        case "PHONE_ALREADY_IN_USE":
            return phase === "request"
                ? { field: "newPhone", message: "This number is unavailable. Enter a different number." }
                : { message: "This number is no longer available. Start over with a different number.", restartRequired: true };
        case "INVALID_PHONE_CHANGE_CODE":
            return { field: "code", message: "The verification code is invalid or no longer usable. Check the code or start over." };
        case "VALIDATION_ERROR":
            return { message: "Check the form values and try again." };
        case "EMAIL_DELIVERY_FAILED":
            return { message: "We could not deliver the verification email. Try again later." };
        case "ROUTE_NOT_FOUND":
            return { message: "Phone change is not available on this server yet. Try again later." };
    }

    if (response?.status === 401) {
        return { message: "Your session is no longer valid. Please sign in again." };
    }

    return {
        message: response
            ? "Unable to change your number. Please try again."
            : "Unable to connect to the server. Check your connection and try again.",
    };
}

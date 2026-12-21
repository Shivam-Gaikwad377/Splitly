import crypto from "node:crypto";
export interface EmailChangeCodeContext {
    userId: string;
    sessionId: string;
    requestId: string;
    newEmail: string;
}

function buildEmailChangeCodePayload(
    code: string,
    context: EmailChangeCodeContext,
): string {
    return JSON.stringify([
        "splitly:email-change:v1",
        context.userId,
        context.sessionId,
        context.requestId,
        context.newEmail,
        code,
    ]);
}

export function hashEmailChangeCode(
    code: string,
    context: EmailChangeCodeContext,
    secret: string,
): string {
    if (!/^\d{6}$/.test(code)) {
        throw new Error("Invalid email change verification code.");
    }

    return hashEmailVerificationCode(
        buildEmailChangeCodePayload(code, context),
        secret,
    );
}

export function verifyEmailChangeCode(
    code: string,
    hashedCode: string,
    context: EmailChangeCodeContext,
    secret: string,
): boolean {
    if (
        !/^\d{6}$/.test(code) ||
        !/^[a-f0-9]{64}$/.test(hashedCode)
    ) {
        return false;
    }

    return verifyEmailVerificationCode(
        buildEmailChangeCodePayload(code, context),
        hashedCode,
        secret,
    );
}
export function generateEmailVerificationCode(): string {
    const code = crypto.randomInt(100000, 1_000_000);
    return code.toString();
}

export function hashEmailVerificationCode(
    code: string,
    secret: string
): string {
    if (!code || !secret) {
        throw new Error("Code and secret must be provided for hashing.");
    }
    return crypto
        .createHmac("sha256", secret)
        .update(code)
        .digest("hex");
}

export function verifyEmailVerificationCode(
    code: string,
    hashedCode: string,
    secret: string
): boolean {
    if (!code || !hashedCode || !secret) {
        throw new Error("Code, hashed code, and secret must be provided for verification.");
    }
    const hash = Buffer.from(
        hashEmailVerificationCode(code, secret),
        "hex"
    );

    const storedHash = Buffer.from(hashedCode, "hex");

    if (hash.length !== storedHash.length) {
        return false;
    }

    return crypto.timingSafeEqual(hash, storedHash);
}
export interface PhoneChangeCodeContext {
    userId: string;
    sessionId: string;
    requestId: string;
    newPhone: string | null;
}

function buildPhoneChangeCodePayload(
    code: string,
    context: PhoneChangeCodeContext,
): string {
    return JSON.stringify([
        "splitly:phone-change:v1",
        context.userId,
        context.sessionId,
        context.requestId,
        context.newPhone,
        code,
    ]);
}

export function hashPhoneChangeCode(
    code: string,
    context: PhoneChangeCodeContext,
    secret: string,
): string {
    if (!/^\d{6}$/.test(code)) {
        throw new Error("Invalid phone change verification code.");
    }

    return hashEmailVerificationCode(
        buildPhoneChangeCodePayload(code, context),
        secret,
    );
}

export function verifyPhoneChangeCode(
    code: string,
    hashedCode: string,
    context: PhoneChangeCodeContext,
    secret: string,
): boolean {
    if (
        !/^\d{6}$/.test(code) ||
        !/^[a-f0-9]{64}$/.test(hashedCode)
    ) {
        return false;
    }

    return verifyEmailVerificationCode(
        buildPhoneChangeCodePayload(code, context),
        hashedCode,
        secret,
    );
}

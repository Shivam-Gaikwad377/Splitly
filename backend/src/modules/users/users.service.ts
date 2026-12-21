import bcrypt from "bcryptjs";
import { randomUUID } from "node:crypto";
import { pool } from "../../config/database";
import { env } from "../../config/env";
import {
    deleteUserAccount,
    updateUserProfile,
    findPhoneChangeUser,
    findEmailChangeUser,
    savePhoneChangeRequest,
    saveEmailChangeRequest,
    clearPhoneChangeRequest,
    clearEmailChangeRequest,
    completePhoneChange,
    completeEmailChange,
} from "./users.repository";
import {
    findUserByPhone,
    findUserByEmail,
    hasActiveAuthSession,
    revokeAllAuthSessions,
} from "../auth/auth.repository";
import {
    generateEmailVerificationCode,
    hashPhoneChangeCode,
    hashEmailChangeCode,
    verifyPhoneChangeCode,
    verifyEmailChangeCode,
} from "../../utils/auth/emailVerificationCode";
import {
    sendEmailChangeVerificationEmail,
    sendPhoneChangeEmail,
    sendEmailChangeNotification,
} from "../../utils/emails/brevoEmail";
import type {
    RequestPhoneChangeInput,
    RequestEmailChangeInput,
    ConfirmEmailChangeInput,
} from "./users.validation";
import { AppError } from "../../utils/app-error";

function isPostgresUniqueViolation(
    error: unknown
): error is { code: "23505"; constraint?: string } {
    return (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "23505"
    );
}

export async function updateUserProfileService(
    userId: string,
    updates: { name: string },
) {
    const user = await updateUserProfile(userId, updates);
    if (!user) throw new AppError("User not found", 404, "USER_NOT_FOUND");
    return {
        id: String(user.id), name: user.name, email: user.email,
        emailVerified: Boolean(user.email_isverified), phone: user.phone ?? null,
    };
}

export async function deleteUserAccountService(
    userId: string
): Promise<void> {
    const deletedUserId = await deleteUserAccount(userId);

    if (!deletedUserId) {
        throw new AppError(
            "User not found.",
            404,
            "USER_NOT_FOUND"
        );
    }
}

const EMAIL_CHANGE_EXPIRY_MS = 10 * 60 * 1000;

export async function requestEmailChangeService(
    userId: string,
    sessionId: string,
    input: RequestEmailChangeInput,
): Promise<{ requestId: string; expiresIn: number }> {
    const user = await findEmailChangeUser(userId);

    if (!user) {
        throw new AppError("Invalid session.", 401, "INVALID_ACCESS_TOKEN");
    }

    if (!user.email_isverified) {
        throw new AppError("Email not verified.", 403, "EMAIL_NOT_VERIFIED");
    }

    if (!(await bcrypt.compare(input.currentPassword, user.password_hash))) {
        throw new AppError("Incorrect current password.", 403, "INCORRECT_PASSWORD");
    }

    if (input.newEmail === user.email) {
        throw new AppError("New email is unchanged.", 409, "EMAIL_UNCHANGED");
    }

    if (await findUserByEmail(input.newEmail)) {
        throw new AppError("Email is unavailable.", 409, "EMAIL_UNAVAILABLE");
    }

    const requestId = randomUUID();
    const code = generateEmailVerificationCode();
    const codeHash = hashEmailChangeCode(code, {
        userId,
        sessionId,
        requestId,
        newEmail: input.newEmail,
    }, env.emailVerification.secret);
    const expiresAt = new Date(Date.now() + EMAIL_CHANGE_EXPIRY_MS);

    // Recheck the email and password snapshot when writing. A pending
    // request is not a change of identity and cannot be confirmed by a
    // revoked session because the hash is bound to that session.
    const saved = await saveEmailChangeRequest(
        userId, user.email, user.password_hash,
        input.newEmail, codeHash, expiresAt,
    );

    if (!saved) {
        throw new AppError("Account state changed. Please sign in again.",
            401, "INVALID_ACCESS_TOKEN");
    }

    try {
        await sendEmailChangeVerificationEmail(input.newEmail, code);
    } catch {
        try {
            await clearEmailChangeRequest(userId, codeHash);
        } catch {
            console.error("Email change challenge cleanup failed.");
        }
        throw new AppError("Unable to send verification email.",
            503, "EMAIL_DELIVERY_FAILED");
    }

    try {
        await sendEmailChangeNotification(user.email, "requested");
    } catch {
        console.error("Email change request notification failed.");
    }

    const expiresIn = Math.ceil((expiresAt.getTime() - Date.now()) / 1000);
    if (expiresIn <= 0) {
        await clearEmailChangeRequest(userId, codeHash);
        throw new AppError("Verification code expired during email delivery.",
            503, "EMAIL_DELIVERY_FAILED");
    }

    return { requestId, expiresIn };
}

export async function confirmEmailChangeService(
    userId: string,
    sessionId: string,
    input: ConfirmEmailChangeInput,
): Promise<void> {
    const client = await pool.connect();
    let previousEmail: string;
    let discardClient = false;

    try {
        await client.query("BEGIN");

        // Match the lock order in password reset: user before session.
        const user = await findEmailChangeUser(userId, client);

        if (!user || !(await hasActiveAuthSession(userId, sessionId, client))) {
            throw new AppError("Invalid session.", 401, "INVALID_ACCESS_TOKEN");
        }

        if (
            !user.email_isverified ||
            !user.pending_email ||
            !user.email_verification_token_hash ||
            !user.email_verification_token_expiresat ||
            user.email_verification_token_expiresat.getTime() <= Date.now() ||
            !verifyEmailChangeCode(
                input.code,
                user.email_verification_token_hash,
                {
                    userId,
                    sessionId,
                    requestId: input.requestId,
                    newEmail: user.pending_email,
                },
                env.emailVerification.secret,
            )
        ) {
            throw new AppError("Invalid or expired verification code.",
                400, "INVALID_EMAIL_CHANGE_CODE");
        }

        // users_email_key is the final, concurrency-safe availability check.
        const changed = await completeEmailChange(
            client, userId, user.pending_email, user.email_verification_token_hash,
        );

        if (!changed) {
            throw new AppError("Invalid or expired verification code.",
                400, "INVALID_EMAIL_CHANGE_CODE");
        }

        await revokeAllAuthSessions(userId, client);
        previousEmail = user.email;
        await client.query("COMMIT");
    } catch (error: unknown) {
        try {
            await client.query("ROLLBACK");
        } catch {
            discardClient = true;
            console.error("Email change transaction rollback failed.");
        }

        if (isPostgresUniqueViolation(error) && error.constraint === "users_email_key") {
            throw new AppError("Email is unavailable.", 409, "EMAIL_UNAVAILABLE");
        }
        throw error;
    } finally {
        client.release(discardClient);
    }

    // Notification failure must not turn a committed change into an API failure.
    try {
        await sendEmailChangeNotification(previousEmail, "completed");
    } catch {
        console.error("Email change completion notification failed.");
    }
}

export async function requestPhoneChangeService(
    userId: string,
    sessionId: string,
    input: RequestPhoneChangeInput,
): Promise<{ requestId: string; expiresIn: number }> {
    const user = await findPhoneChangeUser(userId);

    if (!user || !(await hasActiveAuthSession(userId, sessionId))) {
        throw new AppError("Invalid session.", 401, "INVALID_ACCESS_TOKEN");
    }

    if (!user.email_isverified) {
        throw new AppError("Email not verified.", 403, "EMAIL_NOT_VERIFIED");
    }

    if (!(await bcrypt.compare(input.currentPassword, user.password_hash))) {
        throw new AppError("Incorrect current password.", 403, "INCORRECT_PASSWORD");
    }

    if (input.newPhone === user.phone) {
        throw new AppError("Phone is unchanged.", 409, "PHONE_UNCHANGED");
    }

    if (input.newPhone !== null && await findUserByPhone(input.newPhone)) {
        throw new AppError("Phone is unavailable.", 409, "PHONE_ALREADY_IN_USE");
    }

    const requestId = randomUUID();
    const code = generateEmailVerificationCode();
    const codeHash = hashPhoneChangeCode(code, {
        userId,
        sessionId,
        requestId,
        newPhone: input.newPhone,
    }, env.emailVerification.secret);
    const expiresAt = new Date(Date.now() + EMAIL_CHANGE_EXPIRY_MS);

    // Recheck the email and password snapshot when writing. A pending
    // request is not a change of identity and cannot be confirmed by a
    // revoked session because the hash is bound to that session.
    const saved = await savePhoneChangeRequest(
        userId, user.email, user.password_hash,
        input.newPhone, user.phone, codeHash, expiresAt,
    );

    if (!saved) {
        throw new AppError("Account state changed. Please sign in again.",
            401, "INVALID_ACCESS_TOKEN");
    }

    try {
        await sendPhoneChangeEmail(user.email, input.newPhone, code);
    } catch {
        try {
            await clearPhoneChangeRequest(userId, codeHash);
        } catch {
            console.error("Phone change challenge cleanup failed.");
        }
        throw new AppError("Unable to send verification email.",
            503, "EMAIL_DELIVERY_FAILED");
    }

    const expiresIn = Math.ceil((expiresAt.getTime() - Date.now()) / 1000);
    if (expiresIn <= 0) {
        await clearPhoneChangeRequest(userId, codeHash);
        throw new AppError("Verification code expired during email delivery.",
            503, "EMAIL_DELIVERY_FAILED");
    }

    return { requestId, expiresIn };
}

export async function confirmPhoneChangeService(
    userId: string,
    sessionId: string,
    input: ConfirmEmailChangeInput,
): Promise<void> {
    const client = await pool.connect();
    let previousEmail: string;
    let target: string | null;
    let discardClient = false;

    try {
        await client.query("BEGIN");

        // Match the lock order in password reset: user before session.
        const user = await findPhoneChangeUser(userId, client);

        if (!user || !(await hasActiveAuthSession(userId, sessionId, client))) {
            throw new AppError("Invalid session.", 401, "INVALID_ACCESS_TOKEN");
        }

        if (
            !user.email_isverified ||
            !user.phone_change_token_hash ||
            !user.phone_change_token_expires_at ||
            user.phone_change_token_expires_at.getTime() <= Date.now() ||
            !verifyPhoneChangeCode(
                input.code,
                user.phone_change_token_hash,
                {
                    userId,
                    sessionId,
                    requestId: input.requestId,
                    newPhone: user.pending_phone,
                },
                env.emailVerification.secret,
            )
        ) {
            throw new AppError("Invalid or expired verification code.",
                400, "INVALID_PHONE_CHANGE_CODE");
        }

        // users_phone_key is the final, concurrency-safe availability check.
        const changed = await completePhoneChange(
            client, userId, user.pending_phone, user.phone_change_token_hash,
        );

        if (!changed) {
            throw new AppError("Invalid or expired verification code.",
                400, "INVALID_PHONE_CHANGE_CODE");
        }

        await revokeAllAuthSessions(userId, client);
        previousEmail = user.email;
        target = user.pending_phone;
        await client.query("COMMIT");
    } catch (error: unknown) {
        try {
            await client.query("ROLLBACK");
        } catch {
            discardClient = true;
            console.error("Phone change transaction rollback failed.");
        }

        if (isPostgresUniqueViolation(error) && error.constraint === "users_phone_key") {
            throw new AppError("Phone is unavailable.", 409, "PHONE_ALREADY_IN_USE");
        }
        throw error;
    } finally {
        client.release(discardClient);
    }

    // Notification failure must not turn a committed change into an API failure.
    try {
        await sendPhoneChangeEmail(previousEmail, target);
    } catch {
        console.error("Phone change completion notification failed.");
    }
}

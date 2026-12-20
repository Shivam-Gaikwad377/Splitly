import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { pool } from "../../../src/config/database";
import {
    createAuthSession,
    savePasswordResetCode,
    updatePasswordAndConsumeResetCode,
} from "../../../src/modules/auth/auth.repository";

describe("Email change authentication regressions", () => {
    let userId: string | undefined;
    let email: string;
    let replacementEmail: string;
    const passwordHash = "test-password-hash";

    beforeEach(async () => {
        email = `old-${randomUUID()}@splitly.test`;
        replacementEmail = `new-${randomUUID()}@splitly.test`;
        const result = await pool.query<{ id: string }>(
            `INSERT INTO users (name, email, password_hash, email_isverified)
             VALUES ($1, $2, $3, TRUE) RETURNING id::text AS id`,
            ["Email change regression", email, passwordHash],
        );
        userId = result.rows[0].id;
    });

    afterEach(async () => {
        if (userId) {
            await pool.query("DELETE FROM users WHERE id = $1", [userId]);
            userId = undefined;
        }
    });

    afterAll(async () => {
        await pool.end();
    });

    it("does not issue a session from outdated credentials after an email change", async () => {
        await pool.query("UPDATE users SET email = $1 WHERE id = $2", [
            replacementEmail, userId,
        ]);

        const result = await createAuthSession(userId!, randomUUID(), {
            email,
            phone: null,
            passwordHash,
        });
        expect(result).toBeNull();

        const sessions = await pool.query(
            "SELECT id FROM auth_sessions WHERE user_id = $1", [userId],
        );
        expect(sessions.rowCount).toBe(0);
    });

    it("does not save a reset code requested for an outdated email", async () => {
        await pool.query("UPDATE users SET email = $1 WHERE id = $2", [
            replacementEmail, userId,
        ]);

        expect(await savePasswordResetCode(
            userId!, "test-reset-hash", new Date(Date.now() + 60_000), email,
        )).toBe(false);

        const user = await pool.query(
            "SELECT password_reset_token_hash FROM users WHERE id = $1", [userId],
        );
        expect(user.rows[0].password_reset_token_hash).toBeNull();
    });

    it("clears the pending email change when a password reset succeeds", async () => {
        await pool.query(
            `UPDATE users
             SET pending_email = $1,
                 email_verification_token_hash = 'test-change-hash',
                 email_verification_token_expiresat = NOW() + INTERVAL '10 minutes',
                 password_reset_token_hash = 'test-reset-hash',
                 password_reset_token_expires_at = NOW() + INTERVAL '10 minutes'
             WHERE id = $2`,
            [replacementEmail, userId],
        );

        expect(await updatePasswordAndConsumeResetCode(
            userId!, "test-reset-hash", "new-test-password-hash", email,
        )).toBe(true);

        const user = await pool.query(
            `SELECT email, pending_email, email_verification_token_hash,
                    email_verification_token_expiresat, password_reset_token_hash
             FROM users WHERE id = $1`,
            [userId],
        );
        expect(user.rows[0]).toEqual({
            email,
            pending_email: null,
            email_verification_token_hash: null,
            email_verification_token_expiresat: null,
            password_reset_token_hash: null,
        });
    });
});

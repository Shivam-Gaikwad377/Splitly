import type { PoolClient } from "pg";
import { pool } from "../../config/database";

export async function updateUserProfile(
    userId: string,
    updates: {
        name?: string;
        phone?: string | null;
    }
) {
    const result = await pool.query(
        `UPDATE users
            SET name = CASE WHEN $1 THEN $2 ELSE name END,
    phone = CASE WHEN $3 THEN $4 ELSE phone END,
    updated_at = NOW()
WHERE id = $5
RETURNING id, name, email, phone, email_isverified`,
        [
            updates.name !== undefined,
            updates.name ?? null,
            updates.phone !== undefined,
            updates.phone ?? null,
            userId
        ]
    );

    return result.rows[0] ?? null;
}

export async function deleteUserAccount(
    userId: string
): Promise<boolean> {
    const client = await pool.connect();

    try {
        await client.query("BEGIN");

        // Verify the account exists and lock it during deletion.
        const userResult = await client.query(
            `SELECT id
             FROM users
             WHERE id = $1
             FOR UPDATE`,
            [userId]
        );

        if (userResult.rowCount !== 1) {
            await client.query("ROLLBACK");
            return false;
        }

        // Delete groups created by this user first.
        // Related expenses, participants, and memberships
        // are handled by the existing foreign-key rules.
        await client.query(
            `DELETE FROM groups
             WHERE created_by = $1`,
            [userId]
        );

        // Delete the account.
        // Dependent records such as authentication sessions
        // and owned contacts follow the existing FK rules.
        await client.query(
            `DELETE FROM users
             WHERE id = $1`,
            [userId]
        );

        await client.query("COMMIT");

        return true;
    } catch (error: unknown) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }
}

interface EmailChangeUser {
    email: string;
    password_hash: string;
    email_isverified: boolean;
    pending_email: string | null;
    email_verification_token_hash: string | null;
    email_verification_token_expiresat: Date | null;
}

export async function findEmailChangeUser(
    userId: string,
    client?: PoolClient,
): Promise<EmailChangeUser | null> {
    const result = await (client ?? pool).query<EmailChangeUser>(
        `SELECT email, password_hash, email_isverified, pending_email,
                email_verification_token_hash,
                email_verification_token_expiresat
         FROM users
         WHERE id = $1${client ? " FOR UPDATE" : ""}`,
        [userId],
    );
    return result.rows[0] ?? null;
}

export async function saveEmailChangeRequest(
    userId: string,
    expectedEmail: string,
    expectedPasswordHash: string,
    newEmail: string,
    codeHash: string,
    expiresAt: Date,
): Promise<boolean> {
    const result = await pool.query(
        `UPDATE users
         SET pending_email = $1,
             email_verification_token_hash = $2,
             email_verification_token_expiresat = $3
         WHERE id = $4
           AND email = $5
           AND password_hash = $6
           AND email_isverified = TRUE
           AND email <> $1`,
        [newEmail, codeHash, expiresAt, userId,
         expectedEmail, expectedPasswordHash],
    );
    return result.rowCount === 1;
}

export async function clearEmailChangeRequest(
    userId: string,
    expectedCodeHash: string,
): Promise<boolean> {
    const result = await pool.query(
        `UPDATE users
         SET pending_email = NULL,
             email_verification_token_hash = NULL,
             email_verification_token_expiresat = NULL
         WHERE id = $1
           AND email_isverified = TRUE
           AND pending_email IS NOT NULL
           AND email_verification_token_hash = $2`,
        [userId, expectedCodeHash],
    );
    return result.rowCount === 1;
}

export async function completeEmailChange(
    client: PoolClient,
    userId: string,
    expectedPendingEmail: string,
    expectedCodeHash: string,
): Promise<boolean> {
    const result = await client.query(
        `UPDATE users
         SET email = pending_email,
             pending_email = NULL,
             email_verification_token_hash = NULL,
             email_verification_token_expiresat = NULL,
             password_reset_token_hash = NULL,
             password_reset_token_expires_at = NULL,
             updated_at = clock_timestamp()
         WHERE id = $1
           AND email_isverified = TRUE
           AND pending_email = $2
           AND email_verification_token_hash = $3
           AND email_verification_token_expiresat > clock_timestamp()
         RETURNING id`,
        [userId, expectedPendingEmail, expectedCodeHash],
    );
    return result.rowCount === 1;
}

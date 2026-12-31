import { z } from "zod";
import type { PoolClient } from "pg";
import { pool } from "../../config/database";
import { AppError } from "../../utils/app-error";

export const resourceIdSchema = z
    .union([z.string(), z.number().int().positive().max(Number.MAX_SAFE_INTEGER).transform(String)])
    .refine(
        (value) => /^[1-9]\d{0,18}$/.test(value) && BigInt(value) <= 9223372036854775807n,
        "Invalid ID.",
    );

export function resourceId(value: unknown): string {
    const parsed = resourceIdSchema.safeParse(value);
    if (!parsed.success) throw new AppError("Invalid ID.", 400, "VALIDATION_ERROR");
    return parsed.data;
}

export const nameSchema = z.string().trim().min(1).max(100);

export function notFound(resource: string): never {
    throw new AppError(
        resource + " not found.",
        404,
        resource.toUpperCase().replaceAll(" ", "_") + "_NOT_FOUND",
    );
}

export function conflict(message: string, code: string): never {
    throw new AppError(message, 409, code);
}

export function invalid(message: string): never {
    throw new AppError(message, 400, "VALIDATION_ERROR");
}

export function postgresCode(error: unknown): string | undefined {
    return typeof error === "object" && error !== null && "code" in error
        ? String(error.code)
        : undefined;
}

export async function transaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        const result = await work(client);
        await client.query("COMMIT");
        return result;
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }
}

// All group writes acquire this same lock before modifying membership or finances.
export async function lockOwnedGroup(
    client: PoolClient,
    ownerId: string,
    groupId: string,
): Promise<void> {
    const result = await client.query(
        "SELECT id FROM groups WHERE id=$1 AND created_by=$2 FOR UPDATE",
        [groupId, ownerId],
    );
    if (!result.rowCount) notFound("Group");
}

export async function requireOwnedGroup(ownerId: string, groupId: string): Promise<void> {
    const result = await pool.query("SELECT id FROM groups WHERE id=$1 AND created_by=$2", [
        groupId,
        ownerId,
    ]);
    if (!result.rowCount) notFound("Group");
}

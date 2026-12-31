import { pool } from "../../config/database";
import type { CreateContact, UpdateContact } from "./contacts.validation";

const columns = 'id, name, email, phone, created_at AS "createdAt", updated_at AS "updatedAt"';

export interface Contact {
    id: string;
    name: string;
    email: string | null;
    phone: string | null;
    createdAt: Date;
    updatedAt: Date;
}

export async function insertContact(ownerId: string, input: CreateContact) {
    const result = await pool.query<Contact>(
        `INSERT INTO contacts(owner_user_id,name,email,phone) VALUES($1,$2,$3,$4) RETURNING ${columns}`,
        [ownerId, input.name, input.email ?? null, input.phone ?? null],
    );
    return result.rows[0];
}

export async function listContacts(ownerId: string) {
    return (
        await pool.query<Contact>(
            `SELECT ${columns} FROM contacts WHERE owner_user_id=$1 AND NOT is_self ORDER BY name,id`,
            [ownerId],
        )
    ).rows;
}

export async function findContact(ownerId: string, id: string) {
    return (
        await pool.query<Contact>(
            `SELECT ${columns} FROM contacts WHERE owner_user_id=$1 AND id=$2 AND NOT is_self`,
            [ownerId, id],
        )
    ).rows[0];
}

export async function updateContact(ownerId: string, id: string, input: UpdateContact) {
    // Presence flags distinguish omission from an explicit null.
    return (
        await pool.query<Contact>(
            `UPDATE contacts SET name=COALESCE($3,name),
         email=CASE WHEN $4::boolean THEN $5 ELSE email END,
         phone=CASE WHEN $6::boolean THEN $7 ELSE phone END, updated_at=NOW()
         WHERE owner_user_id=$1 AND id=$2 AND NOT is_self RETURNING ${columns}`,
            [
                ownerId,
                id,
                input.name ?? null,
                input.email !== undefined,
                input.email ?? null,
                input.phone !== undefined,
                input.phone ?? null,
            ],
        )
    ).rows[0];
}

export async function deleteContact(ownerId: string, id: string) {
    return (
        (
            await pool.query(
                "DELETE FROM contacts WHERE owner_user_id=$1 AND id=$2 AND NOT is_self",
                [ownerId, id],
            )
        ).rowCount === 1
    );
}

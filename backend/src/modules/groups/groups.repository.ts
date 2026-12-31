import type { PoolClient } from "pg";
import { pool } from "../../config/database";

const columns = 'id, name, created_at AS "createdAt", updated_at AS "updatedAt"';
export interface Group {
    id: string;
    name: string;
    createdAt: Date;
    updatedAt: Date;
}

export async function insertGroup(client: PoolClient, ownerId: string, name: string) {
    return (
        await client.query<Group>(
            `INSERT INTO groups(name,created_by) VALUES($1,$2) RETURNING ${columns}`,
            [name, ownerId],
        )
    ).rows[0];
}

export async function addCreatorMember(client: PoolClient, ownerId: string, groupId: string) {
    // The current database is contact-based. Reuse one private self-contact per owner.
    const self = await client.query<{ id: string }>(
        `INSERT INTO contacts(owner_user_id,name,is_self)
         SELECT id,name,true FROM users WHERE id=$1
         ON CONFLICT(owner_user_id) WHERE is_self DO UPDATE SET name=EXCLUDED.name
         RETURNING id`,
        [ownerId],
    );
    await client.query("INSERT INTO group_members(group_id,contact_id) VALUES($1,$2)", [
        groupId,
        self.rows[0].id,
    ]);
}

export async function listGroups(ownerId: string) {
    return (
        await pool.query<Group>(
            `SELECT ${columns} FROM groups WHERE created_by=$1 ORDER BY created_at DESC,id DESC`,
            [ownerId],
        )
    ).rows;
}

export async function findGroup(ownerId: string, id: string) {
    return (
        await pool.query<Group>(`SELECT ${columns} FROM groups WHERE created_by=$1 AND id=$2`, [
            ownerId,
            id,
        ])
    ).rows[0];
}

export async function updateGroup(client: PoolClient, id: string, name: string) {
    return (
        await client.query<Group>(
            `UPDATE groups SET name=$2,updated_at=NOW() WHERE id=$1 RETURNING ${columns}`,
            [id, name],
        )
    ).rows[0];
}

export async function deleteGroup(client: PoolClient, id: string) {
    await client.query("DELETE FROM groups WHERE id=$1", [id]);
}

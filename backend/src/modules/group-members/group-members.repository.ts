import type { PoolClient } from "pg";
import { pool } from "../../config/database";

export interface GroupMember {
    id: string;
    groupId: string;
    contactId: string;
    name: string;
    isSelf: boolean;
}

const select = `SELECT m.id,m.group_id AS "groupId",m.contact_id AS "contactId",
    CASE WHEN c.is_self THEN u.name ELSE c.name END AS name,c.is_self AS "isSelf"
    FROM group_members m JOIN contacts c ON c.id=m.contact_id
    JOIN users u ON u.id=c.owner_user_id`;

export async function listMembers(groupId: string) {
    return (
        await pool.query<GroupMember>(
            select + " WHERE m.group_id=$1 ORDER BY c.is_self DESC,m.id",
            [groupId],
        )
    ).rows;
}

export async function findOwnedContact(client: PoolClient, ownerId: string, contactId: string) {
    return (
        (
            await client.query(
                "SELECT id FROM contacts WHERE owner_user_id=$1 AND id=$2 AND NOT is_self FOR KEY SHARE",
                [ownerId, contactId],
            )
        ).rowCount === 1
    );
}

export async function insertMember(client: PoolClient, groupId: string, contactId: string) {
    const result = await client.query<{ id: string }>(
        "INSERT INTO group_members(group_id,contact_id) VALUES($1,$2) ON CONFLICT(group_id,contact_id) DO NOTHING RETURNING id",
        [groupId, contactId],
    );
    if (!result.rowCount) return undefined;
    return (await client.query<GroupMember>(select + " WHERE m.id=$1", [result.rows[0].id]))
        .rows[0];
}

export async function findMember(client: PoolClient, groupId: string, memberId: string) {
    return (
        await client.query<GroupMember>(select + " WHERE m.group_id=$1 AND m.id=$2", [
            groupId,
            memberId,
        ])
    ).rows[0];
}

export async function memberHasExpenses(client: PoolClient, memberId: string) {
    return (
        (
            await client.query(
                `SELECT 1 FROM expenses WHERE paid_by_group_member_id=$1
         UNION ALL SELECT 1 FROM expense_participant WHERE group_member_id=$1 LIMIT 1`,
                [memberId],
            )
        ).rowCount !== 0
    );
}

export async function deleteMember(client: PoolClient, memberId: string) {
    await client.query("DELETE FROM group_members WHERE id=$1", [memberId]);
}

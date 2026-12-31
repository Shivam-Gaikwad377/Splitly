import type { PoolClient } from "pg";
import { pool } from "../../config/database";
import type { ExpenseInput } from "./expenses.validation";
import type { calculateSplit } from "./money";

type Db = typeof pool | PoolClient;
export interface ExpenseParticipant {
    groupMemberId: string;
    amountOwed: string;
    status: "unsettled" | "settled";
}
export interface Expense {
    id: string;
    groupId: string;
    paidByGroupMemberId: string;
    description: string | null;
    amount: string;
    splitMethod: ExpenseInput["splitMethod"];
    createdAt: Date;
    updatedAt: Date;
    participants: ExpenseParticipant[];
}

const select = `SELECT e.id,e.group_id AS "groupId",e.paid_by_group_member_id AS "paidByGroupMemberId",
    e.description,e.amount::numeric(12,2)::text AS amount,e.split_method AS "splitMethod",
    e.created_at AS "createdAt",e.updated_at AS "updatedAt",
    COALESCE((SELECT jsonb_agg(jsonb_build_object('groupMemberId',p.group_member_id::text,
      'amountOwed',p.amount_owed::text,'status',p.status) ORDER BY p.group_member_id)
      FROM expense_participant p WHERE p.expense_id=e.id),'[]'::jsonb) AS participants
    FROM expenses e JOIN groups g ON g.id=e.group_id`;

export async function listExpenses(ownerId: string, groupId: string) {
    return (
        await pool.query<Expense>(
            select +
                " WHERE g.created_by=$1 AND e.group_id=$2 ORDER BY e.created_at DESC,e.id DESC",
            [ownerId, groupId],
        )
    ).rows;
}

export async function findExpense(db: Db, ownerId: string, id: string, groupId?: string) {
    return (
        await db.query<Expense>(
            select + " WHERE g.created_by=$1 AND e.id=$2 AND ($3::bigint IS NULL OR e.group_id=$3)",
            [ownerId, id, groupId ?? null],
        )
    ).rows[0];
}

export async function findExpenseGroup(ownerId: string, id: string) {
    return (
        await pool.query<{ groupId: string }>(
            'SELECT e.group_id AS "groupId" FROM expenses e JOIN groups g ON g.id=e.group_id WHERE g.created_by=$1 AND e.id=$2',
            [ownerId, id],
        )
    ).rows[0]?.groupId;
}

export async function allMembersBelong(client: PoolClient, groupId: string, ids: string[]) {
    const uniqueIds = [...new Set(ids)];
    const result = await client.query(
        "SELECT id FROM group_members WHERE group_id=$1 AND id=ANY($2::bigint[])",
        [groupId, uniqueIds],
    );
    return result.rowCount === uniqueIds.length;
}

export async function insertExpense(
    client: PoolClient,
    groupId: string,
    input: ExpenseInput,
    amount: string,
) {
    return (
        await client.query<{ id: string }>(
            `INSERT INTO expenses(group_id,paid_by_group_member_id,description,amount,split_method)
         VALUES($1,$2,$3,$4,$5) RETURNING id`,
            [
                groupId,
                input.paidByGroupMemberId,
                input.description ?? null,
                amount,
                input.splitMethod,
            ],
        )
    ).rows[0].id;
}

export async function replaceParticipants(
    client: PoolClient,
    expenseId: string,
    shares: ReturnType<typeof calculateSplit>,
) {
    await client.query("DELETE FROM expense_participant WHERE expense_id=$1", [expenseId]);
    await client.query(
        `INSERT INTO expense_participant(expense_id,group_member_id,amount_owed)
         SELECT $1,member_id,amount FROM unnest($2::bigint[],$3::numeric[]) AS s(member_id,amount)`,
        [expenseId, shares.map((p) => p.groupMemberId), shares.map((p) => p.amountOwed)],
    );
}

export async function updateExpense(
    client: PoolClient,
    expenseId: string,
    input: ExpenseInput,
    amount: string,
) {
    await client.query(
        `UPDATE expenses SET paid_by_group_member_id=$2,description=$3,amount=$4,split_method=$5,updated_at=NOW() WHERE id=$1`,
        [
            expenseId,
            input.paidByGroupMemberId,
            input.description ?? null,
            amount,
            input.splitMethod,
        ],
    );
}
export async function updateDescription(
    client: PoolClient,
    expenseId: string,
    description: string | null,
) {
    await client.query("UPDATE expenses SET description=$2,updated_at=NOW() WHERE id=$1", [
        expenseId,
        description,
    ]);
}
export async function deleteExpense(client: PoolClient, id: string) {
    await client.query("DELETE FROM expenses WHERE id=$1", [id]);
}
export async function updateParticipantStatus(
    client: PoolClient,
    id: string,
    memberId: string,
    status: ExpenseParticipant["status"],
) {
    return (
        await client.query<ExpenseParticipant>(
            `UPDATE expense_participant SET status=$3 WHERE expense_id=$1 AND group_member_id=$2
         RETURNING group_member_id AS "groupMemberId",amount_owed::text AS "amountOwed",status`,
            [id, memberId, status],
        )
    ).rows[0];
}

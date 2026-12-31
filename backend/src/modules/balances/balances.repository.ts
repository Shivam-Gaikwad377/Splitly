import { pool } from "../../config/database";
export interface Balance {
    groupMemberId: string;
    name: string;
    isSelf: boolean;
    netBalance: string;
}
export async function readBalances(ownerId: string, groupId: string) {
    // Each outstanding obligation produces +share for the payer, -share for the debtor.
    // Self-shares have no outstanding financial relationship.
    return (
        await pool.query<Balance>(
            `WITH obligations AS (
           SELECT e.paid_by_group_member_id AS payer,p.group_member_id AS debtor,p.amount_owed AS amount
           FROM expenses e JOIN expense_participant p ON p.expense_id=e.id
           WHERE e.group_id=$1 AND p.status='unsettled' AND p.group_member_id<>e.paid_by_group_member_id
         ), entries AS (
           SELECT payer AS member_id,amount FROM obligations
           UNION ALL SELECT debtor,-amount FROM obligations
         ), totals AS (SELECT member_id,SUM(amount) AS amount FROM entries GROUP BY member_id)
         SELECT m.id AS "groupMemberId",CASE WHEN c.is_self THEN u.name ELSE c.name END AS name,
           c.is_self AS "isSelf",COALESCE(t.amount,0.00)::text AS "netBalance"
         FROM group_members m JOIN groups g ON g.id=m.group_id JOIN contacts c ON c.id=m.contact_id
         JOIN users u ON u.id=c.owner_user_id LEFT JOIN totals t ON t.member_id=m.id
         WHERE m.group_id=$1 AND g.created_by=$2 ORDER BY c.is_self DESC,m.id`,
            [groupId, ownerId],
        )
    ).rows;
}

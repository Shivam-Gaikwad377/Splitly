import { pool } from "../../config/database";

interface DashboardSummary {
    groupCount: number;
    contactCount: number;
    expenseCount: number;
    youAreOwed: string;
    youOwe: string;
}
interface RecentExpense {
    id: string;
    groupId: string;
    groupName: string;
    description: string | null;
    amount: string;
    createdAt: Date;
}

export async function readDashboard(ownerId: string) {
    const result = await pool.query<DashboardSummary>(
        `
        WITH owned_groups AS (SELECT id FROM groups WHERE created_by=$1),
        self_members AS (
            SELECT m.id FROM group_members m JOIN contacts c ON c.id=m.contact_id
            JOIN owned_groups g ON g.id=m.group_id WHERE c.owner_user_id=$1 AND c.is_self
        ), obligations AS (
            SELECT p.amount_owed, e.paid_by_group_member_id AS payer, p.group_member_id AS debtor
            FROM expense_participant p JOIN expenses e ON e.id=p.expense_id
            JOIN owned_groups g ON g.id=e.group_id
            WHERE p.status='unsettled' AND p.group_member_id<>e.paid_by_group_member_id
        )
        SELECT
            (SELECT count(*)::int FROM owned_groups) AS "groupCount",
            (SELECT count(*)::int FROM contacts WHERE owner_user_id=$1 AND NOT is_self) AS "contactCount",
            (SELECT count(*)::int FROM expenses e JOIN owned_groups g ON g.id=e.group_id) AS "expenseCount",
            COALESCE((SELECT sum(amount_owed) FROM obligations WHERE payer IN (SELECT id FROM self_members)),0.00)::text AS "youAreOwed",
            COALESCE((SELECT sum(amount_owed) FROM obligations WHERE debtor IN (SELECT id FROM self_members)),0.00)::text AS "youOwe"`,
        [ownerId],
    );
    const recent = await pool.query<RecentExpense>(
        `
        SELECT e.id,e.group_id AS "groupId",g.name AS "groupName",e.description,
            e.amount::text AS amount,e.created_at AS "createdAt"
        FROM expenses e JOIN groups g ON g.id=e.group_id WHERE g.created_by=$1
        ORDER BY e.created_at DESC,e.id DESC LIMIT 10`,
        [ownerId],
    );
    return { summary: result.rows[0], recentExpenses: recent.rows };
}

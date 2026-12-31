import type { PoolClient } from "pg";
import { pool } from "../../config/database";
import {
    conflict,
    invalid,
    lockOwnedGroup,
    notFound,
    requireOwnedGroup,
    transaction,
} from "../shared/resource";
import { calculateSplit, fromCents, toCents } from "./money";
import type { ExpenseInput, UpdateExpense } from "./expenses.validation";
import * as repository from "./expenses.repository";

async function prepare(client: PoolClient, groupId: string, input: ExpenseInput) {
    const shares = calculateSplit(input.amount, input.splitMethod, input.participants);
    if (
        !(await repository.allMembersBelong(client, groupId, [
            input.paidByGroupMemberId,
            ...shares.map((p) => p.groupMemberId),
        ]))
    ) {
        invalid("Payer and all participants must belong to this group.");
    }
    return { shares, amount: fromCents(toCents(input.amount)) };
}

export async function createExpense(ownerId: string, groupId: string, input: ExpenseInput) {
    return transaction(async (client) => {
        await lockOwnedGroup(client, ownerId, groupId);
        const { shares, amount } = await prepare(client, groupId, input);
        const id = await repository.insertExpense(client, groupId, input, amount);
        await repository.replaceParticipants(client, id, shares);
        return (await repository.findExpense(client, ownerId, id)) ?? notFound("Expense");
    });
}

export async function listExpenses(ownerId: string, groupId: string) {
    await requireOwnedGroup(ownerId, groupId);
    return repository.listExpenses(ownerId, groupId);
}

export async function getExpense(ownerId: string, id: string, groupId?: string) {
    return (await repository.findExpense(pool, ownerId, id, groupId)) ?? notFound("Expense");
}

async function withOwnedExpense<T>(
    ownerId: string,
    id: string,
    work: (client: PoolClient, expense: repository.Expense) => Promise<T>,
) {
    const groupId = (await repository.findExpenseGroup(ownerId, id)) ?? notFound("Expense");
    return transaction(async (client) => {
        await lockOwnedGroup(client, ownerId, groupId);
        const expense = (await repository.findExpense(client, ownerId, id)) ?? notFound("Expense");
        return work(client, expense);
    });
}

export async function updateExpense(ownerId: string, id: string, input: UpdateExpense) {
    return withOwnedExpense(ownerId, id, async (client, expense) => {
        if ("amount" in input) {
            if (expense.participants.some((p) => p.status === "settled"))
                conflict(
                    "Reopen settled shares before changing financial details.",
                    "EXPENSE_HAS_SETTLED_SHARES",
                );
            const { shares, amount } = await prepare(client, expense.groupId, input);
            await repository.updateExpense(client, id, input, amount);
            await repository.replaceParticipants(client, id, shares);
        } else {
            await repository.updateDescription(client, id, input.description);
        }
        return (await repository.findExpense(client, ownerId, id)) ?? notFound("Expense");
    });
}

export async function deleteExpense(ownerId: string, id: string) {
    return withOwnedExpense(ownerId, id, async (client, expense) => {
        if (expense.participants.some((p) => p.status === "settled"))
            conflict("Reopen settled shares before deleting.", "EXPENSE_HAS_SETTLED_SHARES");
        await repository.deleteExpense(client, id);
    });
}

export async function listParticipants(ownerId: string, id: string) {
    return (await getExpense(ownerId, id)).participants;
}

export async function updateParticipantStatus(
    ownerId: string,
    id: string,
    memberId: string,
    status: repository.ExpenseParticipant["status"],
) {
    return withOwnedExpense(ownerId, id, async (client, expense) => {
        if (memberId === expense.paidByGroupMemberId)
            invalid("The payer does not owe their own share.");
        return (
            (await repository.updateParticipantStatus(client, id, memberId, status)) ??
            notFound("Expense participant")
        );
    });
}

import type { Request, Response } from "express";
import { resourceId } from "../shared/resource";
import * as service from "./expenses.service";

export async function create(req: Request, res: Response) {
    res.status(201).json({
        success: true,
        data: {
            expense: await service.createExpense(
                req.user.userId,
                resourceId(req.params.groupId),
                req.body,
            ),
        },
    });
}
export async function list(req: Request, res: Response) {
    res.json({
        success: true,
        data: {
            expenses: await service.listExpenses(req.user.userId, resourceId(req.params.groupId)),
        },
    });
}
export async function get(req: Request, res: Response) {
    res.json({
        success: true,
        data: {
            expense: await service.getExpense(
                req.user.userId,
                resourceId(req.params.expenseId),
                req.params.groupId === undefined ? undefined : resourceId(req.params.groupId),
            ),
        },
    });
}
export async function update(req: Request, res: Response) {
    res.json({
        success: true,
        data: {
            expense: await service.updateExpense(
                req.user.userId,
                resourceId(req.params.expenseId),
                req.body,
            ),
        },
    });
}
export async function remove(req: Request, res: Response) {
    await service.deleteExpense(req.user.userId, resourceId(req.params.expenseId));
    res.status(204).send();
}
export async function listParticipants(req: Request, res: Response) {
    res.json({
        success: true,
        data: {
            participants: await service.listParticipants(
                req.user.userId,
                resourceId(req.params.expenseId),
            ),
        },
    });
}
export async function updateStatus(req: Request, res: Response) {
    res.json({
        success: true,
        data: {
            participant: await service.updateParticipantStatus(
                req.user.userId,
                resourceId(req.params.expenseId),
                resourceId(req.params.groupMemberId),
                req.body.status,
            ),
        },
    });
}

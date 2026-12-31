import type { Request, Response } from "express";
import { resourceId } from "../shared/resource";
import * as service from "./group-members.service";
export async function list(req: Request, res: Response) {
    res.json({
        success: true,
        data: {
            members: await service.listMembers(req.user.userId, resourceId(req.params.groupId)),
        },
    });
}
export async function create(req: Request, res: Response) {
    res.status(201).json({
        success: true,
        data: {
            member: await service.addMember(
                req.user.userId,
                resourceId(req.params.groupId),
                req.body.contactId,
            ),
        },
    });
}
export async function remove(req: Request, res: Response) {
    await service.removeMember(
        req.user.userId,
        resourceId(req.params.groupId),
        resourceId(req.params.memberId),
    );
    res.status(204).send();
}

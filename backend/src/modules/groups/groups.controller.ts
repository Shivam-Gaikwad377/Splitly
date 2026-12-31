import type { Request, Response } from "express";
import { resourceId } from "../shared/resource";
import * as service from "./groups.service";
export async function create(req: Request, res: Response) {
    res.status(201).json({
        success: true,
        data: { group: await service.createGroup(req.user.userId, req.body.name) },
    });
}
export async function list(req: Request, res: Response) {
    res.json({ success: true, data: { groups: await service.listGroups(req.user.userId) } });
}
export async function get(req: Request, res: Response) {
    res.json({
        success: true,
        data: { group: await service.getGroup(req.user.userId, resourceId(req.params.groupId)) },
    });
}
export async function update(req: Request, res: Response) {
    res.json({
        success: true,
        data: {
            group: await service.updateGroup(
                req.user.userId,
                resourceId(req.params.groupId),
                req.body.name,
            ),
        },
    });
}
export async function remove(req: Request, res: Response) {
    await service.deleteGroup(req.user.userId, resourceId(req.params.groupId));
    res.status(204).send();
}

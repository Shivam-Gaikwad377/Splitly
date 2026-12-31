import type { Request, Response } from "express";
import { resourceId } from "../shared/resource";
import * as service from "./contacts.service";

export async function create(req: Request, res: Response) {
    const contact = await service.createContact(req.user.userId, req.body);
    res.status(201).json({ success: true, data: { contact } });
}
export async function list(req: Request, res: Response) {
    res.json({ success: true, data: { contacts: await service.listContacts(req.user.userId) } });
}
export async function get(req: Request, res: Response) {
    res.json({
        success: true,
        data: {
            contact: await service.getContact(req.user.userId, resourceId(req.params.contactId)),
        },
    });
}
export async function update(req: Request, res: Response) {
    res.json({
        success: true,
        data: {
            contact: await service.updateContact(
                req.user.userId,
                resourceId(req.params.contactId),
                req.body,
            ),
        },
    });
}
export async function remove(req: Request, res: Response) {
    await service.deleteContact(req.user.userId, resourceId(req.params.contactId));
    res.status(204).send();
}

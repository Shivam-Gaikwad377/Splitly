import type { Request, Response } from "express";
import { resourceId } from "../shared/resource";
import { getBalances } from "./balances.service";
export async function list(req: Request, res: Response) {
    res.json({
        success: true,
        data: { balances: await getBalances(req.user.userId, resourceId(req.params.groupId)) },
    });
}

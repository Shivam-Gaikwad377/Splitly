import type { Request, Response } from "express";
import { getDashboard } from "./dashboard.service";
export async function get(req: Request, res: Response) {
    res.json({ success: true, data: await getDashboard(req.user.userId) });
}

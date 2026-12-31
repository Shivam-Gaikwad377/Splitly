import { Router } from "express";
import { authMiddleware } from "../../middleware/auth.middleware";
import { get } from "./dashboard.controller";
const router = Router();
router.get("/", authMiddleware, get);
export default router;

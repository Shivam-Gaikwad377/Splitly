import { Router } from "express";
import { validateBody } from "../../middleware/validation.middleware";
import { addMemberSchema } from "./group-members.validation";
import * as controller from "./group-members.controller";
const router = Router({ mergeParams: true });
router.get("/", controller.list);
router.post("/", validateBody(addMemberSchema), controller.create);
router.delete("/:memberId", controller.remove);
export default router;

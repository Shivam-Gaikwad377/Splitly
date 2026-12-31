import { Router } from "express";
import { authMiddleware } from "../../middleware/auth.middleware";
import { validateBody } from "../../middleware/validation.middleware";
import {
    createExpenseSchema,
    updateExpenseSchema,
    updateParticipantSchema,
} from "./expenses.validation";
import * as controller from "./expenses.controller";
export const groupExpensesRouter = Router({ mergeParams: true });
groupExpensesRouter.post("/", validateBody(createExpenseSchema), controller.create);
groupExpensesRouter.get("/", controller.list);
groupExpensesRouter.get("/:expenseId", controller.get);

const router = Router();
router.use(authMiddleware);
router.get("/:expenseId", controller.get);
router.patch("/:expenseId", validateBody(updateExpenseSchema), controller.update);
router.delete("/:expenseId", controller.remove);
router.get("/:expenseId/participants", controller.listParticipants);
router.patch(
    "/:expenseId/participants/:groupMemberId",
    validateBody(updateParticipantSchema),
    controller.updateStatus,
);
export default router;

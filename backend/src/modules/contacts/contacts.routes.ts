import { Router } from "express";
import { authMiddleware } from "../../middleware/auth.middleware";
import { validateBody } from "../../middleware/validation.middleware";
import { createContactSchema, updateContactSchema } from "./contacts.validation";
import * as controller from "./contacts.controller";

const router = Router();
router.use(authMiddleware);
router.post("/", validateBody(createContactSchema), controller.create);
router.get("/", controller.list);
router.get("/:contactId", controller.get);
router.patch("/:contactId", validateBody(updateContactSchema), controller.update);
router.delete("/:contactId", controller.remove);
export default router;

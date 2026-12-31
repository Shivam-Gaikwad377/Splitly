import { Router } from "express";
import authRoutes from "../modules/auth/auth.routes";
import userRoutes from "../modules/users/users.routes"
import contactsRoutes from "../modules/contacts/contacts.routes";
import groupsRoutes from "../modules/groups/groups.routes";
import expensesRoutes from "../modules/expenses/expenses.routes";
import dashboardRoutes from "../modules/dashboard/dashboard.routes";
const router = Router();

router.use("/auth", authRoutes);
router.use("/users",userRoutes)
router.use("/contacts", contactsRoutes);
router.use("/groups", groupsRoutes);
router.use("/expenses", expensesRoutes);
router.use("/dashboard", dashboardRoutes);
export default router;
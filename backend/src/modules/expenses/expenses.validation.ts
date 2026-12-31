import { z } from "zod";
import { resourceIdSchema } from "../shared/resource";
const decimalSchema = z
    .union([z.string(), z.number()])
    .refine(
        (value) => /^\d{1,10}(\.\d{1,2})?$/.test(String(value)),
        "Use a positive decimal with at most two decimal places.",
    );
const participantSchema = z
    .object({
        groupMemberId: resourceIdSchema,
        amountOwed: decimalSchema.optional(),
        percentage: decimalSchema.optional(),
    })
    .strict();

export const createExpenseSchema = z
    .object({
        paidByGroupMemberId: resourceIdSchema,
        description: z.string().trim().max(500).nullable().optional(),
        amount: decimalSchema,
        splitMethod: z.enum(["equal", "exact", "percentage"]),
        participants: z.array(participantSchema).min(1).max(100),
    })
    .strict();

export const updateExpenseSchema = z.union([
    createExpenseSchema,
    z.object({ description: z.string().trim().max(500).nullable() }).strict(),
]);
export const updateParticipantSchema = z
    .object({ status: z.enum(["settled", "unsettled"]) })
    .strict();
export type ExpenseInput = z.infer<typeof createExpenseSchema>;
export type UpdateExpense = z.infer<typeof updateExpenseSchema>;

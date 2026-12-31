import { z } from "zod";
import { phoneSchema } from "../auth/auth.validation";
import { nameSchema } from "../shared/resource";

const fields = {
    name: nameSchema,
    email: z.string().trim().toLowerCase().email().max(255).nullable().optional(),
    phone: phoneSchema.nullable().optional(),
};

export const createContactSchema = z.object(fields).strict();
export const updateContactSchema = createContactSchema
    .partial()
    .refine((value) => Object.keys(value).length > 0, "At least one field is required.");
export type CreateContact = z.infer<typeof createContactSchema>;
export type UpdateContact = z.infer<typeof updateContactSchema>;

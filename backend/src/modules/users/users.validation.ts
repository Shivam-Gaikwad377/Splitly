import {
    phoneSchema,
    registerSchema,
    verifyEmailSchema,
} from "../auth/auth.validation";
import { z } from "zod";




export const updateProfileSchema = z
    .object({
        name: z
            .string({ error: "Name must be a string." })
            .trim()
            .min(1, "Name cannot be empty.")
            .max(100, "Name must be at most 100 characters.")
            .optional(),

        phone: phoneSchema.nullable().optional(),
    })
    .strict()
    .refine(
        (data) =>
            data.name !== undefined ||
            data.phone !== undefined,
        {
            message: "Provide at least one profile field to update.",
        },
    );
export const requestEmailChangeSchema = z
    .object({
        newEmail: registerSchema.shape.email,

        currentPassword: z
            .string()
            .min(1, "Current password is required."),
    })
    .strict();

export type RequestEmailChangeInput = z.infer<
    typeof requestEmailChangeSchema
>;

export const confirmEmailChangeSchema = z
    .object({
        requestId: z.uuidv4({
            error: "Invalid email change request ID.",
        }),

        code: verifyEmailSchema.shape.code,
    })
    .strict();

export type ConfirmEmailChangeInput = z.infer<
    typeof confirmEmailChangeSchema
>;

export type UpdateProfileInput = z.infer<
    typeof updateProfileSchema
>;
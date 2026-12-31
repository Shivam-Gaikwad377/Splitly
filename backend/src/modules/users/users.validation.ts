import {
    phoneSchema,
    registerSchema,
    verifyEmailSchema,
} from "../auth/auth.validation";
import { z } from "zod";




export const updateProfileSchema = z.object({
    name: z.string().trim().min(1).max(100),
}).strict();

export const requestPhoneChangeSchema = z.object({
    newPhone: phoneSchema.nullable(),
    currentPassword: z.string().min(1),
}).strict();

export type RequestPhoneChangeInput = z.infer<typeof requestPhoneChangeSchema>;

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
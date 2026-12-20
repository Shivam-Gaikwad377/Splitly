import {
    deleteUserAccountController,
    updateMyProfileController,
    requestEmailChangeController,
    confirmEmailChangeController,
} from "./users.controller";
import { authMiddleware } from "../../middleware/auth.middleware";
import { validateBody } from "../../middleware/validation.middleware";
import {
    updateProfileSchema,
    requestEmailChangeSchema,
    confirmEmailChangeSchema,
} from "./users.validation";
import {
    rateLimitClientIpGuard,
    emailChangeRequestRateLimiter,
    emailChangeRequestAccountRateLimiter,
    emailChangeConfirmRateLimiter,
    emailChangeConfirmAccountRateLimiter,
} from "../../middleware/rate-limit.middleware";
import { Router } from "express";

const router = Router();
router.patch(
    "/me",
    authMiddleware,
    validateBody(updateProfileSchema),
    updateMyProfileController
);

router.delete(
    "/me",
    authMiddleware,
    deleteUserAccountController
)

router.post(
    "/me/email-change",
    rateLimitClientIpGuard,
    emailChangeRequestRateLimiter,
    authMiddleware,
    emailChangeRequestAccountRateLimiter,
    validateBody(requestEmailChangeSchema),
    requestEmailChangeController,
);

router.post(
    "/me/email-change/confirm",
    rateLimitClientIpGuard,
    emailChangeConfirmRateLimiter,
    authMiddleware,
    emailChangeConfirmAccountRateLimiter,
    validateBody(confirmEmailChangeSchema),
    confirmEmailChangeController,
);

export default router;



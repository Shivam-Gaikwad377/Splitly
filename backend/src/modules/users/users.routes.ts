import {
    deleteUserAccountController,
    updateMyProfileController,
    requestPhoneChangeController,
    requestEmailChangeController,
    confirmPhoneChangeController,
    confirmEmailChangeController,
} from "./users.controller";
import { authMiddleware } from "../../middleware/auth.middleware";
import { validateBody } from "../../middleware/validation.middleware";
import {
    updateProfileSchema,
    requestPhoneChangeSchema,
    requestEmailChangeSchema,
    confirmEmailChangeSchema,
} from "./users.validation";
import {
    rateLimitClientIpGuard,
    phoneChangeRequestRateLimiter,
    emailChangeRequestRateLimiter,
    phoneChangeRequestAccountRateLimiter,
    emailChangeRequestAccountRateLimiter,
    phoneChangeConfirmRateLimiter,
    emailChangeConfirmRateLimiter,
    phoneChangeConfirmAccountRateLimiter,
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

router.post(
    "/me/phone-change",
    rateLimitClientIpGuard,
    phoneChangeRequestRateLimiter,
    authMiddleware,
    phoneChangeRequestAccountRateLimiter,
    validateBody(requestPhoneChangeSchema),
    requestPhoneChangeController,
);

router.post(
    "/me/phone-change/confirm",
    rateLimitClientIpGuard,
    phoneChangeConfirmRateLimiter,
    authMiddleware,
    phoneChangeConfirmAccountRateLimiter,
    validateBody(confirmEmailChangeSchema),
    confirmPhoneChangeController,
);

export default router;



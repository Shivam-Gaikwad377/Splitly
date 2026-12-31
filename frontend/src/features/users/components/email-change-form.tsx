import { useEffect, useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/use-auth";
import {
    getEmailChangeError,
    validateEmailChangeCode,
    validateEmailChangeRequest,
    type EmailChangeFeedback,
} from "../email-change";
import { confirmEmailChange, requestEmailChange } from "../users-api";
import { ProfileField } from "./profile-field";

interface Challenge {
    requestId: string;
    newEmail: string;
    expiresAt: number;
    sessionGeneration: number;
}

export function EmailChangeForm() {
    const { user, accessToken, clearSession, getSessionGeneration } = useAuth();
    const navigate = useNavigate();

    const [isOpen, setIsOpen] = useState(false);
    const [newEmail, setNewEmail] = useState("");
    const [currentPassword, setCurrentPassword] = useState("");
    const [code, setCode] = useState("");
    const [challenge, setChallenge] = useState<Challenge | null>(null);
    const [feedback, setFeedback] = useState<EmailChangeFeedback | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [retryUntil, setRetryUntil] = useState({ request: 0, confirm: 0 });
    const [now, setNow] = useState(Date.now);

    // The ref closes the duplicate-submit gap before React re-renders.
    const submitting = useRef(false);
    const mounted = useRef(false);
    const requestInput = useRef<HTMLInputElement>(null);
    const codeInput = useRef<HTMLInputElement>(null);

    useEffect(() => {
        mounted.current = true;
        return () => { mounted.current = false; };
    }, []);

    useEffect(() => {
        if (!isOpen) return;
        const timer = window.setInterval(() => setNow(Date.now()), 1000);
        return () => window.clearInterval(timer);
    }, [isOpen]);

    useEffect(() => {
        if (!isOpen) return;
        if (challenge) codeInput.current?.focus();
        else requestInput.current?.focus();
    }, [isOpen, challenge]);

    const phase = challenge ? "confirm" : "request";
    const retrySeconds = Math.max(0, Math.ceil((retryUntil[phase] - now) / 1000));
    const remainingSeconds = challenge
        ? Math.max(0, Math.ceil((challenge.expiresAt - now) / 1000))
        : 0;
    const isExpired = challenge !== null && remainingSeconds === 0;
    const confirmationBlocked = Boolean(feedback?.restartRequired || feedback?.outcomeUnknown);

    function resetForm() {
        setNewEmail("");
        setCurrentPassword("");
        setCode("");
        setChallenge(null);
        setFeedback(null);
        setIsOpen(false);
    }

    function startOver() {
        if (submitting.current || !challenge) return;

        setNewEmail(challenge.newEmail);
        setCurrentPassword("");
        setCode("");
        setChallenge(null);
        setFeedback(null);
        setNow(Date.now());
    }

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        if (!user?.emailVerified || !accessToken || submitting.current ||
            Date.now() < retryUntil[phase] || confirmationBlocked) return;

        const sessionGeneration = getSessionGeneration();
        const isCurrentSession = () => getSessionGeneration() === sessionGeneration;
        const canUpdateForm = () => mounted.current && isCurrentSession();

        if (challenge) {
            if (challenge.sessionGeneration !== sessionGeneration) {
                resetForm();
                return;
            }
            if (Date.now() >= challenge.expiresAt) {
                setNow(Date.now());
                return;
            }
            if (!validateEmailChangeCode(code)) {
                setFeedback({ field: "code", message: "Enter exactly six digits." });
                return;
            }
        }

        const request = challenge
            ? null
            : validateEmailChangeRequest({ newEmail, currentPassword }, user.email);

        if (request && "error" in request) {
            setFeedback(request.error);
            return;
        }

        submitting.current = true;
        setIsSubmitting(true);
        setFeedback(null);

        try {
            if (challenge) {
                await confirmEmailChange(accessToken, { requestId: challenge.requestId, code });

                // A successful 204 revokes all sessions. Clear the login even
                // if the user navigated away during the request, but never
                // clear a newer login created while it was pending.
                if (isCurrentSession()) {
                    if (mounted.current) resetForm();
                    clearSession();
                    toast.success("Email changed successfully. Sign in with your new email.");
                    void navigate("/login", { replace: true });
                }
            } else if (request) {
                const result = await requestEmailChange(accessToken, request.data);
                if (!canUpdateForm()) return;

                const receivedAt = Date.now();
                setChallenge({
                    requestId: result.requestId,
                    newEmail: request.data.newEmail,
                    expiresAt: receivedAt + result.expiresIn * 1000,
                    sessionGeneration,
                });
                setNow(receivedAt);
                setCurrentPassword("");
                setNewEmail("");
                setCode("");
            }
        } catch (error) {
            if (canUpdateForm()) {
                const receivedAt = Date.now();
                const nextFeedback = getEmailChangeError(error, phase, receivedAt);
                setFeedback(nextFeedback);
                if (nextFeedback.retryAt !== undefined) {
                    const retryAt = nextFeedback.retryAt;
                    setRetryUntil((previous) => ({ ...previous, [phase]: retryAt }));
                    setNow(receivedAt);
                }
            }
        } finally {
            submitting.current = false;
            if (mounted.current) setIsSubmitting(false);
        }
    }

    if (!user) return null;

    const expanded = isOpen && user.emailVerified;

    return (
        <ProfileField
            label="Email address"
            value={user.email}
            detail={
                <p className={user.emailVerified ? "text-sm text-success-foreground" : "text-sm text-muted-foreground"}>
                    {user.emailVerified ? "Verified" : "Verify your current email before changing it."}
                </p>
            }
            actionLabel="Change email"
            expanded={expanded}
            panelId="email-change-editor"
            onOpen={user.emailVerified ? () => {
                setNow(Date.now());
                setIsOpen(true);
            } : undefined}
        >
            {expanded && (
                <form
                    id="email-change-editor"
                    aria-label="Change email"
                    noValidate
                    onSubmit={handleSubmit}
                    className="space-y-4 rounded-lg border bg-muted/30 p-3 sm:p-4"
                >
                    {challenge ? (
                        <>
                            <div className="space-y-1">
                                <h3 className="font-medium">Verify your new email</h3>
                                <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">
                                    Enter the six-digit code sent to {challenge.newEmail}.
                                </p>
                                <p className="text-sm text-muted-foreground">
                                    {isExpired
                                        ? "The code has expired. Start over to request a new one."
                                        : `Code expires in ${Math.floor(remainingSeconds / 60)}:${String(remainingSeconds % 60).padStart(2, "0")}.`}
                                </p>
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="email-change-code">Verification code</Label>
                                <Input
                                    ref={codeInput}
                                    id="email-change-code"
                                    name="code"
                                    type="text"
                                    inputMode="numeric"
                                    autoComplete="one-time-code"
                                    pattern="[0-9]{6}"
                                    maxLength={6}
                                    required
                                    value={code}
                                    disabled={isSubmitting || isExpired || confirmationBlocked}
                                    aria-invalid={feedback?.field === "code"}
                                    aria-describedby={feedback?.field === "code" ? "email-change-error" : undefined}
                                    onChange={(event) => setCode(event.target.value)}
                                />
                            </div>
                        </>
                    ) : (
                        <>
                            <div className="space-y-1">
                                <h3 className="font-medium">Change your email</h3>
                                <p className="text-sm text-muted-foreground">
                                    Confirm your password to request a code. All sessions will be signed out after verification.
                                </p>
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="email-change-new-email">New email</Label>
                                <Input
                                    ref={requestInput}
                                    id="email-change-new-email"
                                    name="newEmail"
                                    type="email"
                                    autoComplete="email"
                                    maxLength={254}
                                    required
                                    value={newEmail}
                                    disabled={isSubmitting}
                                    aria-invalid={feedback?.field === "newEmail"}
                                    aria-describedby={feedback?.field === "newEmail" ? "email-change-error" : undefined}
                                    onChange={(event) => setNewEmail(event.target.value)}
                                />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="email-change-password">Current password</Label>
                                <Input
                                    id="email-change-password"
                                    name="currentPassword"
                                    type="password"
                                    autoComplete="current-password"
                                    required
                                    value={currentPassword}
                                    disabled={isSubmitting}
                                    aria-invalid={feedback?.field === "currentPassword"}
                                    aria-describedby={feedback?.field === "currentPassword" ? "email-change-error" : undefined}
                                    onChange={(event) => setCurrentPassword(event.target.value)}
                                />
                            </div>
                        </>
                    )}

                    {feedback && (
                        <p id="email-change-error" role="alert" className="text-sm text-destructive">
                            {feedback.message}
                        </p>
                    )}
                    {retrySeconds > 0 && (
                        <p className="text-sm text-muted-foreground">
                            Try again in {Math.floor(retrySeconds / 60)}:{String(retrySeconds % 60).padStart(2, "0")}.
                        </p>
                    )}

                    <div className="flex flex-wrap gap-2">
                        <Button
                            type="submit"
                            disabled={isSubmitting || retrySeconds > 0 || isExpired || confirmationBlocked}
                        >
                            {challenge
                                ? isSubmitting ? "Verifying..." : "Confirm email change"
                                : isSubmitting ? "Sending..." : "Send verification code"}
                        </Button>
                        {challenge && !feedback?.outcomeUnknown && (
                            <Button type="button" variant="outline" disabled={isSubmitting} onClick={startOver}>
                                Start over
                            </Button>
                        )}
                        <Button type="button" variant="ghost" disabled={isSubmitting} onClick={() => { if (!submitting.current) resetForm(); }}>
                            Cancel
                        </Button>
                    </div>
                </form>
            )}
        </ProfileField>
    );
}

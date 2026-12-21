import { useEffect, useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/use-auth";
import {
    getPhoneChangeError,
    validatePhoneChangeCode,
    validatePhoneChangeRequest,
    type PhoneChangeFeedback,
} from "../phone-change";
import { confirmPhoneChange, requestPhoneChange } from "../users-api";

interface Challenge {
    requestId: string;
    newPhone: string;
    expiresAt: number;
    sessionGeneration: number;
}

export function PhoneChangeForm() {
    const { user, accessToken, clearSession, getSessionGeneration } = useAuth();
    const navigate = useNavigate();

    const [isOpen, setIsOpen] = useState(false);
    const [remove, setRemove] = useState(false);
    const [newPhone, setNewPhone] = useState("");
    const [currentPassword, setCurrentPassword] = useState("");
    const [code, setCode] = useState("");
    const [challenge, setChallenge] = useState<Challenge | null>(null);
    const [feedback, setFeedback] = useState<PhoneChangeFeedback | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [retryUntil, setRetryUntil] = useState({ request: 0, confirm: 0 });
    const [now, setNow] = useState(Date.now);

    // The ref closes the duplicate-submit gap before React re-renders.
    const submitting = useRef(false);
    const mounted = useRef(false);

    useEffect(() => {
        mounted.current = true;
        return () => { mounted.current = false; };
    }, []);

    useEffect(() => {
        if (!isOpen) return;
        const timer = window.setInterval(() => setNow(Date.now()), 1000);
        return () => window.clearInterval(timer);
    }, [isOpen]);

    const phase = challenge ? "confirm" : "request";
    const retrySeconds = Math.max(0, Math.ceil((retryUntil[phase] - now) / 1000));
    const remainingSeconds = challenge
        ? Math.max(0, Math.ceil((challenge.expiresAt - now) / 1000))
        : 0;
    const isExpired = challenge !== null && remainingSeconds === 0;
    const confirmationBlocked = Boolean(feedback?.restartRequired || feedback?.outcomeUnknown);

    function resetForm() {
        setRemove(false);
        setNewPhone("");
        setCurrentPassword("");
        setCode("");
        setChallenge(null);
        setFeedback(null);
        setIsOpen(false);
    }

    function startOver() {
        if (submitting.current || !challenge) return;

        setRemove(!challenge.newPhone);
        setNewPhone(challenge.newPhone);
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
            if (!validatePhoneChangeCode(code)) {
                setFeedback({ field: "code", message: "Enter exactly six digits." });
                return;
            }
        }

        const request = challenge
            ? null
            : validatePhoneChangeRequest({ newPhone: remove ? null : newPhone, currentPassword }, user.phone);

        if (request && "error" in request) {
            setFeedback(request.error);
            return;
        }

        submitting.current = true;
        setIsSubmitting(true);
        setFeedback(null);

        try {
            if (challenge) {
                await confirmPhoneChange(accessToken, { requestId: challenge.requestId, code });

                // A successful 204 revokes all sessions. Clear the login even
                // if the user navigated away during the request, but never
                // clear a newer login created while it was pending.
                if (isCurrentSession()) {
                    if (mounted.current) resetForm();
                    clearSession();
                    toast.success("Phone updated. Sign in again.");
                    void navigate("/login", { replace: true });
                }
            } else if (request) {
                const result = await requestPhoneChange(accessToken, request.data);
                if (!canUpdateForm()) return;

                const receivedAt = Date.now();
                setChallenge({
                    requestId: result.requestId,
                    newPhone: request.data.newPhone ?? "",
                    expiresAt: receivedAt + result.expiresIn * 1000,
                    sessionGeneration,
                });
                setNow(receivedAt);
                setCurrentPassword("");
                setRemove(false);
                setNewPhone("");
                setCode("");
            }
        } catch (error) {
            if (canUpdateForm()) {
                const receivedAt = Date.now();
                const nextFeedback = getPhoneChangeError(error, phase, receivedAt);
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

    if (!user?.emailVerified) {
        return <p className="mt-2 text-sm text-muted-foreground">Verify your current email before changing your phone.</p>;
    }

    if (!isOpen) {
        return (
            <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-3"
                onClick={() => {
                    setNow(Date.now());
                    setIsOpen(true);
                }}
            >
                Manage phone
            </Button>
        );
    }

    return (
        <form
            aria-label="Manage phone"
            noValidate
            onSubmit={handleSubmit}
            className="mt-4 space-y-4 rounded-lg border p-4"
        >
            {challenge ? (
                <>
                    <div className="space-y-1">
                        <h2 className="font-medium">Approve phone change</h2>
                        <p className="break-words text-sm text-muted-foreground">
                            Enter the six-digit code sent to {user.email} to {challenge.newPhone ? "set your login number to " + challenge.newPhone : "remove your login number"}.
                        </p>
                        <p className="text-sm text-muted-foreground">
                            {isExpired
                                ? "The code has expired. Start over to request a new one."
                                : `Code expires in ${Math.floor(remainingSeconds / 60)}:${String(remainingSeconds % 60).padStart(2, "0")}.`}
                        </p>
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="phone-change-code">Verification code</Label>
                        <Input
                            id="phone-change-code"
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
                            aria-describedby={feedback?.field === "code" ? "phone-change-error" : undefined}
                            onChange={(event) => setCode(event.target.value)}
                        />
                    </div>
                </>
            ) : (
                <>
                    <div className="space-y-1">
                        <h2 className="font-medium">Manage your login number</h2>
                        <p className="text-sm text-muted-foreground">
                            We will email you a code. This does not verify phone ownership. All sessions will be signed out after verification.
                        </p>
                    </div>
                    <div className="space-y-2">
                        {user.phone && <label className="flex items-center gap-2">
                            <input type="checkbox" checked={remove} disabled={isSubmitting}
                                onChange={e => { setRemove(e.target.checked); setFeedback(null); }} />
                            Remove my login number
                        </label>}
                        {!remove && <>
                        <Label htmlFor="phone-change-new-phone">New phone (+country code)</Label>
                        <Input
                            id="phone-change-new-phone"
                            name="newPhone"
                            type="tel"
                            autoComplete="tel"
                            maxLength={40}
                            required
                            value={newPhone}
                            disabled={isSubmitting}
                            aria-invalid={feedback?.field === "newPhone"}
                            aria-describedby={feedback?.field === "newPhone" ? "phone-change-error" : undefined}
                            onChange={(event) => setNewPhone(event.target.value)}
                        />
                        </>}
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="phone-change-password">Current password</Label>
                        <Input
                            id="phone-change-password"
                            name="currentPassword"
                            type="password"
                            autoComplete="current-password"
                            required
                            value={currentPassword}
                            disabled={isSubmitting}
                            aria-invalid={feedback?.field === "currentPassword"}
                            aria-describedby={feedback?.field === "currentPassword" ? "phone-change-error" : undefined}
                            onChange={(event) => setCurrentPassword(event.target.value)}
                        />
                    </div>
                </>
            )}

            {feedback && (
                <p id="phone-change-error" role="alert" className="text-sm text-destructive">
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
                        ? isSubmitting ? "Verifying..." : "Confirm phone change"
                        : isSubmitting ? "Sending..." : "Send verification code"}
                </Button>
                {challenge && !feedback?.outcomeUnknown && (
                    <Button type="button" variant="outline" disabled={isSubmitting} onClick={startOver}>
                        Start over
                    </Button>
                )}
                <Button type="button" variant="ghost" disabled={isSubmitting} onClick={resetForm}>
                    Cancel
                </Button>
            </div>
        </form>
    );
}

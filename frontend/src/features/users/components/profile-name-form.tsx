import { useEffect, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/use-auth";
import {
    getProfileNameError,
    hasProfileNameChanged,
    MAX_PROFILE_NAME_LENGTH,
} from "../profile-display";
import { updateMyProfile } from "../users-api";
import { ProfileField } from "./profile-field";

export function ProfileNameForm() {
    const { user, accessToken, updateUser, getSessionGeneration } = useAuth();
    const [draft, setDraft] = useState<string | null>(null);
    const [isSaving, setIsSaving] = useState(false);
    const [saveError, setSaveError] = useState<string | null>(null);
    const submitting = useRef(false);
    const mounted = useRef(false);
    const inputRef = useRef<HTMLInputElement>(null);

    const isOpen = draft !== null;

    useEffect(() => {
        mounted.current = true;
        return () => { mounted.current = false; };
    }, []);

    useEffect(() => {
        if (isOpen) inputRef.current?.focus();
    }, [isOpen]);

    if (!user || !accessToken) return null;

    const currentName = user.name;
    const name = draft ?? currentName;
    const validationError = getProfileNameError(name);
    const hasChanges = hasProfileNameChanged(name, currentName);
    const canSave = !validationError && hasChanges && !isSaving;

    function closeForm() {
        setDraft(null);
        setSaveError(null);
    }

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!accessToken || !isOpen || !canSave || submitting.current) return;

        const generation = getSessionGeneration();
        submitting.current = true;
        setIsSaving(true);
        setSaveError(null);

        try {
            const updatedUser = await updateMyProfile(accessToken, {
                name: name.trim(),
            });

            // Do not apply a response to a different login, even for the same user.
            if (getSessionGeneration() !== generation) return;

            updateUser(updatedUser);
            if (mounted.current) {
                closeForm();
                toast.success("Profile updated successfully.");
            }
        } catch {
            if (mounted.current && getSessionGeneration() === generation) {
                setSaveError("Unable to update your name. Please try again.");
            }
        } finally {
            submitting.current = false;
            if (mounted.current) setIsSaving(false);
        }
    }

    return (
        <ProfileField
            label="Full name"
            value={currentName}
            actionLabel="Edit name"
            expanded={isOpen}
            panelId="profile-name-editor"
            onOpen={() => {
                setDraft(currentName);
                setSaveError(null);
            }}
        >
            <form
                id="profile-name-editor"
                aria-label="Edit name"
                noValidate
                onSubmit={handleSubmit}
                className="space-y-4 rounded-lg border bg-muted/30 p-3 sm:p-4"
            >
                <div className="space-y-2">
                    <Label htmlFor="profile-name">Full name</Label>
                    <Input
                        ref={inputRef}
                        id="profile-name"
                        name="name"
                        autoComplete="name"
                        required
                        maxLength={MAX_PROFILE_NAME_LENGTH}
                        value={name}
                        disabled={isSaving}
                        aria-invalid={Boolean(validationError)}
                        aria-describedby={validationError ? "profile-name-error" : undefined}
                        onChange={(event) => {
                            setDraft(event.target.value);
                            setSaveError(null);
                        }}
                    />
                    {validationError && (
                        <p id="profile-name-error" className="text-sm text-destructive">
                            {validationError}
                        </p>
                    )}
                </div>
                {saveError && (
                    <p role="alert" className="text-sm text-destructive">{saveError}</p>
                )}
                <div className="flex flex-wrap gap-2">
                    <Button type="submit" disabled={!canSave}>
                        {isSaving ? "Saving..." : "Save changes"}
                    </Button>
                    <Button
                        type="button"
                        variant="outline"
                        disabled={isSaving}
                        onClick={() => {
                            if (!submitting.current) closeForm();
                        }}
                    >
                        Cancel
                    </Button>
                </div>
            </form>
        </ProfileField>
    );
}

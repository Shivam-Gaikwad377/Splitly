import { PhoneChangeForm } from "../components/phone-change-form";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { updateMyProfile } from "../users-api";
import { EmailChangeForm } from "../components/email-change-form";

export function ProfilePage() {
    const { user, accessToken, updateUser } = useAuth();

    const [draftName, setDraftName] = useState<string | null>(null);
    const [isSaving, setIsSaving] = useState(false);

    if (!user || !accessToken) return null;

    const name = draftName ?? user.name;
    const trimmedName = name.trim();

    const isValid =
        trimmedName.length > 0 &&
        trimmedName.length <= 100;

    const hasChanges = trimmedName !== user.name;

    async function handleSubmit(
        event: FormEvent<HTMLFormElement>,
    ): Promise<void> {
        event.preventDefault();

        if (!accessToken || !isValid || !hasChanges || isSaving) {
            return;
        }

        setIsSaving(true);

        try {
            const updatedUser = await updateMyProfile(
                accessToken,
                { name: trimmedName },
            );

            updateUser(updatedUser);
            setDraftName(null);

            toast.success("Profile updated successfully.");
        } catch {
            toast.error("Unable to update profile. Please try again.");
        } finally {
            setIsSaving(false);
        }
    }

    return (
        <section className="max-w-xl space-y-6">
            <header className="space-y-2">
                <h1 className="text-2xl font-semibold tracking-tight">
                    My profile
                </h1>

                <p className="text-sm text-muted-foreground">
                    Manage your account information.
                </p>
            </header>

            <form
                onSubmit={handleSubmit}
                className="space-y-4 rounded-lg border bg-card p-5"
            >
                <div className="space-y-2">
                    <Label htmlFor="profile-name">
                        Full name
                    </Label>

                    <Input
                        id="profile-name"
                        name="name"
                        autoComplete="name"
                        value={name}
                        onChange={(event) =>
                            setDraftName(event.target.value)
                        }
                        required
                        maxLength={100}
                        disabled={isSaving}
                    />
                </div>

                <Button
                    type="submit"
                    disabled={
                        isSaving ||
                        !isValid ||
                        !hasChanges
                    }
                >
                    {isSaving ? "Saving..." : "Save changes"}
                </Button>
            </form>

            <dl className="divide-y rounded-lg border bg-card px-5 text-card-foreground">
                <div className="py-4">
                    <dt className="text-sm text-muted-foreground">
                        Email
                    </dt>
                    <dd className="mt-1 break-words">
                        {user.email}
                        <EmailChangeForm key={user.id} />
                    </dd>
                </div>

                <div className="py-4">
                    <dt className="text-sm text-muted-foreground">
                        Phone
                    </dt>
                    <dd className="mt-1">
                        {user.phone ?? "No phone number added"}
                        <PhoneChangeForm key={user.id} />
                    </dd>
                </div>
            </dl>
        </section>
    );
}
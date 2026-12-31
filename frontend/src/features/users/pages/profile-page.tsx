import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { updateMyProfile, deleteMyAccount } from "../users-api";
import { useNavigate } from "react-router";

import { EmailChangeForm } from "../components/email-change-form";
import { PhoneChangeForm } from "../components/phone-change-form";
import { ProfileHeader } from "../components/profile-header";
import { ProfileNameForm } from "../components/profile-name-form";

export function ProfilePage() {
    const { user, accessToken, updateUser, clearSession } = useAuth();
    const navigate = useNavigate();
    const [deleting, setDeleting] = useState(false);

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

    async function handleDelete(): Promise<void> {
        if (!accessToken || deleting || !window.confirm("Permanently delete your Splitly account, contacts, groups and expenses? This cannot be undone.")) return;
        setDeleting(true);
        try {
            await deleteMyAccount(accessToken);
            clearSession();
            navigate("/login", { replace: true });
        } catch {
            toast.error("Unable to delete your account. Please try again.");
        } finally {
            setDeleting(false);
        }
    }

    const { user, accessToken } = useAuth();

    if (!user || !accessToken) return null;

    return (
        <section className="mx-auto w-full min-w-0 max-w-3xl space-y-5 sm:space-y-6">
            <header className="space-y-1">
                <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                    My profile
                </h1>
                <p className="text-sm text-muted-foreground">
                    Manage your personal and account information.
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
            <section className="space-y-3 rounded-lg border border-destructive/30 bg-card p-5">
                <h2 className="font-semibold">Delete account</h2>
                <p className="text-sm text-muted-foreground">Permanently remove your account and its data.</p>
                <Button type="button" variant="destructive" disabled={deleting || isSaving} onClick={() => void handleDelete()}>
                    {deleting ? "Deleting…" : "Delete account"}
                </Button>
            </section>
            <ProfileHeader user={user} />

            <Card key={user.id}>
                <CardHeader>
                    <CardTitle>
                        <h2 className="text-lg font-semibold">Personal information</h2>
                    </CardTitle>
                </CardHeader>

                <CardContent>
                    <div className="min-w-0 divide-y divide-border">
                        <ProfileNameForm />
                        <EmailChangeForm />
                        <PhoneChangeForm />
                    </div>
                </CardContent>
            </Card>
        </section>
    );
}

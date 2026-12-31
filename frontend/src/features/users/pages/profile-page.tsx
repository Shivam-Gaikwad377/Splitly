import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { deleteMyAccount } from "../users-api";
import { useNavigate } from "react-router";
import { useState } from "react";
import { toast } from "sonner";

import { EmailChangeForm } from "../components/email-change-form";
import { PhoneChangeForm } from "../components/phone-change-form";
import { ProfileHeader } from "../components/profile-header";
import { ProfileNameForm } from "../components/profile-name-form";

export function ProfilePage() {
    const { user, accessToken, clearSession } = useAuth();
    const navigate = useNavigate();
    const [deleting, setDeleting] = useState(false);

    if (!user || !accessToken) return null;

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

            <section className="space-y-3 rounded-lg border border-destructive/30 bg-card p-5">
                <h2 className="font-semibold">Delete account</h2>
                <p className="text-sm text-muted-foreground">Permanently remove your account and its data.</p>
                <Button type="button" variant="destructive" disabled={deleting} onClick={() => void handleDelete()}>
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

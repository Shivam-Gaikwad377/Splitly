import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/hooks/use-auth";

import { EmailChangeForm } from "../components/email-change-form";
import { PhoneChangeForm } from "../components/phone-change-form";
import { ProfileHeader } from "../components/profile-header";
import { ProfileNameForm } from "../components/profile-name-form";

export function ProfilePage() {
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

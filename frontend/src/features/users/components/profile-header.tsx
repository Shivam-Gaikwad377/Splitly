import { ShieldCheck, ShieldAlert } from "lucide-react";

import { Card, CardContent } from "@/components/ui/card";
import type { AuthUser } from "@/features/auth/auth-api";
import { getProfileInitials } from "../profile-display";

export function ProfileHeader({ user }: { user: AuthUser }) {
    return (
        <Card>
            <CardContent className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:gap-5">
                <div
                    aria-hidden="true"
                    className="flex size-16 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xl font-semibold text-primary sm:size-20 sm:text-2xl"
                >
                    {getProfileInitials(user.name)}
                </div>
                <div className="min-w-0 space-y-2">
                    <div className="space-y-0.5">
                        <h2 className="text-xl font-semibold tracking-tight [overflow-wrap:anywhere] sm:text-2xl">
                            {user.name}
                        </h2>
                        <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">
                            {user.email}
                        </p>
                    </div>
                    {user.emailVerified ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-success px-2.5 py-1 text-xs font-medium text-success-foreground">
                            <ShieldCheck aria-hidden="true" className="size-3.5 shrink-0" />
                            Email verified
                        </span>
                    ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-warning px-2.5 py-1 text-xs font-medium text-warning-foreground">
                            <ShieldAlert aria-hidden="true" className="size-3.5 shrink-0" />
                            Email not verified
                        </span>
                    )}
                </div>
            </CardContent>
        </Card>
    );
}

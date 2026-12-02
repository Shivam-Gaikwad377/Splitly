import { useAuth } from "@/hooks/use-auth";

export function ProfilePage() {
    const { user } = useAuth();

    if (!user) return null;

    return (
        <section className="max-w-xl space-y-6">
            <h1 className="text-2xl font-semibold tracking-tight">My profile</h1>

            <dl className="divide-y rounded-lg border bg-card px-5 text-card-foreground">
                <div className="py-4">
                    <dt className="text-sm text-muted-foreground">Name</dt>
                    <dd className="mt-1 font-medium">{user.name}</dd>
                </div>

                <div className="py-4">
                    <dt className="text-sm text-muted-foreground">Email</dt>
                    <dd className="mt-1 break-words">{user.email}</dd>
                </div>

                <div className="py-4">
                    <dt className="text-sm text-muted-foreground">Phone</dt>
                    <dd className="mt-1">{user.phone ?? "No phone number added"}</dd>
                </div>
            </dl>
        </section>
    );
}
import { useCallback, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { splitlyApi } from "../splitly/splitly-api";
import { useAction, useResource } from "../splitly/use-resource";
import { EmptyState, QueryStatus, Section } from "../splitly/splitly-ui";

export function GroupsPage() {
    const { accessToken } = useAuth();
    const token = accessToken ?? "";
    const query = useResource(useCallback(() => splitlyApi.groups(token), [token]));
    const action = useAction(query.reload);
    const [name, setName] = useState("");
    async function create(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!name.trim()) return;
        if (await action.run(() => splitlyApi.createGroup(token, name.trim()), "Group created"))
            setName("");
    }
    return (
        <div className="space-y-6">
            <header>
                <h1 className="text-2xl font-semibold">Groups</h1>
                <p className="text-muted-foreground mt-1">
                    Organize expenses for trips, roommates and events.
                </p>
            </header>
            <Section title="Create group">
                <form onSubmit={create} className="flex flex-wrap items-end gap-3">
                    <div className="flex-1 min-w-48">
                        <Label htmlFor="group-name">Group name</Label>
                        <Input
                            id="group-name"
                            required
                            maxLength={100}
                            value={name}
                            disabled={action.busy}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="Weekend trip"
                        />
                    </div>
                    <Button type="submit" disabled={action.busy || !name.trim()}>
                        Create group
                    </Button>
                </form>
            </Section>
            <Section title="Your groups">
                <QueryStatus {...query} />
                {query.data?.length === 0 && (
                    <EmptyState>No groups yet. Create your first group.</EmptyState>
                )}
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {query.data?.map((group) => (
                        <Link
                            key={group.id}
                            to={"/groups/" + group.id}
                            className="rounded-lg border p-4 transition-colors hover:bg-muted focus-visible:outline-ring"
                        >
                            <h3 className="font-semibold">{group.name}</h3>
                            <p className="mt-2 text-sm text-muted-foreground">
                                View members, expenses and balances →
                            </p>
                        </Link>
                    ))}
                </div>
            </Section>
        </div>
    );
}

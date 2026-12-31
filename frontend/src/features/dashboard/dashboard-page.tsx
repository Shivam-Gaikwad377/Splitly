import { useCallback } from "react";
import { Link } from "react-router";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { splitlyApi } from "../splitly/splitly-api";
import { useResource } from "../splitly/use-resource";
import { formatAmount } from "../splitly/format";
import { EmptyState, QueryStatus, Section } from "../splitly/splitly-ui";

export function DashboardPage() {
    const { accessToken, user } = useAuth();
    const token = accessToken ?? "";
    const query = useResource(useCallback(() => splitlyApi.dashboard(token), [token]));
    const data = query.data;
    return (
        <div className="space-y-6">
            <header className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-semibold">Welcome, {user?.name}</h1>
                    <p className="mt-1 text-muted-foreground">Your expense overview</p>
                </div>
                <Button asChild>
                    <Link to="/groups">Manage groups</Link>
                </Button>
            </header>
            <QueryStatus {...query} />
            {data && (
                <>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        {[
                            [
                                "You are owed",
                                formatAmount(data.summary.youAreOwed),
                                "text-emerald-500",
                            ],
                            ["You owe", formatAmount(data.summary.youOwe), "text-red-500"],
                            ["Groups", String(data.summary.groupCount), ""],
                            ["Expenses", String(data.summary.expenseCount), ""],
                        ].map(([label, value, color]) => (
                            <div key={label} className="rounded-xl border bg-card p-5">
                                <p className="text-sm text-muted-foreground">{label}</p>
                                <p
                                    className={
                                        "mt-3 break-all text-2xl font-semibold tabular-nums " +
                                        color
                                    }
                                >
                                    {value}
                                </p>
                            </div>
                        ))}
                    </div>
                    <Section title="Recent expenses">
                        {data.recentExpenses.length === 0 ? (
                            <EmptyState>No expenses yet. Create a group to record one.</EmptyState>
                        ) : (
                            <ul className="divide-y">
                                {data.recentExpenses.map((expense) => (
                                    <li
                                        key={expense.id}
                                        className="flex items-center justify-between gap-2 py-3"
                                    >
                                        <Link to={"/groups/" + expense.groupId} className="min-w-0">
                                            <p className="font-medium">
                                                {expense.description || "Expense"}
                                            </p>
                                            <p className="text-sm text-muted-foreground">
                                                {expense.groupName} ·{" "}
                                                {new Date(expense.createdAt).toLocaleDateString()}
                                            </p>
                                        </Link>
                                        <span className="font-semibold tabular-nums">
                                            {formatAmount(expense.amount)}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </Section>
                    <Section
                        title="Contacts"
                        action={
                            <Button asChild variant="outline">
                                <Link to="/contacts">Manage contacts</Link>
                            </Button>
                        }
                    >
                        <p className="text-muted-foreground">
                            {data.summary.contactCount} saved contacts
                        </p>
                    </Section>
                </>
            )}
        </div>
    );
}

import { useCallback, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    splitlyApi,
    type Group,
    type GroupMember,
    type Contact,
    type Expense,
    type Balance,
} from "../splitly/splitly-api";
import { useAction, useResource } from "../splitly/use-resource";
import { EmptyState, QueryStatus, Section, selectClass } from "../splitly/splitly-ui";
import { formatAmount, balanceLabel } from "../splitly/format";
import { ExpenseForm } from "./expense-form";

interface GroupData {
    group: Group;
    members: GroupMember[];
    contacts: Contact[];
    expenses: Expense[];
    balances: Balance[];
}

function GroupDetails({
    data,
    token,
    reload,
}: {
    data: GroupData;
    token: string;
    reload: () => void;
}) {
    const { group, members, contacts, expenses, balances } = data;
    const groupId = group.id;
    const navigate = useNavigate();
    const action = useAction(reload);
    const [name, setName] = useState(group.name);
    const [selected, setSelected] = useState("");
    const [editing, setEditing] = useState<Expense | "new" | null>(null);
    const [descriptionEdit, setDescriptionEdit] = useState<{ id: string; value: string } | null>(
        null,
    );
    const memberName = (id: string) => members.find((m) => m.id === id)?.name ?? "Unknown member";
    const available = contacts.filter(
        (contact) => !members.some((member) => member.contactId === contact.id),
    );
    function rename(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (name.trim() && name.trim() !== group.name)
            void action.run(
                () => splitlyApi.updateGroup(token, groupId, name.trim()),
                "Group updated",
            );
    }
    async function deleteGroup() {
        if (
            !window.confirm(
                "Permanently delete this group and all its expenses and balances? This cannot be undone.",
            )
        )
            return;
        if (await action.run(() => splitlyApi.deleteGroup(token, groupId), "Group deleted"))
            navigate("/groups", { replace: true });
    }
    return (
        <div className="space-y-6">
            <div>
                <Link
                    to="/groups"
                    className="text-sm text-primary underline-offset-4 hover:underline"
                >
                    ← All groups
                </Link>
                <h1 className="mt-2 text-2xl font-semibold">{group.name}</h1>
            </div>
            <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                <div className="space-y-6">
                    <Section
                        title="Expenses"
                        action={
                            <Button
                                disabled={action.busy || members.length === 0}
                                onClick={() => setEditing("new")}
                            >
                                Add expense
                            </Button>
                        }
                    >
                        {editing && (
                            <ExpenseForm
                                key={editing === "new" ? "new" : editing.id}
                                expense={editing === "new" ? undefined : editing}
                                members={members}
                                busy={action.busy}
                                onCancel={() => setEditing(null)}
                                onSave={async (input) => {
                                    const success = await action.run(
                                        () =>
                                            editing === "new"
                                                ? splitlyApi.createExpense(token, groupId, input)
                                                : splitlyApi.updateExpense(
                                                      token,
                                                      editing.id,
                                                      input,
                                                  ),
                                        "Expense saved",
                                    );
                                    if (success) setEditing(null);
                                }}
                            />
                        )}
                        {expenses.length === 0 && (
                            <EmptyState>No expenses have been recorded.</EmptyState>
                        )}
                        <ul className="space-y-3">
                            {expenses.map((expense) => {
                                const settled = expense.participants.some(
                                    (p) => p.status === "settled",
                                );
                                return (
                                    <li
                                        key={expense.id}
                                        className="space-y-3 rounded-lg border p-4"
                                    >
                                        <div className="flex flex-wrap items-start justify-between gap-2">
                                            <div className="min-w-0">
                                                <h3 className="break-words font-medium">
                                                    {expense.description || "Expense"}
                                                </h3>
                                                <p className="text-sm text-muted-foreground">
                                                    Paid by{" "}
                                                    {memberName(expense.paidByGroupMemberId)} ·{" "}
                                                    {expense.splitMethod} split ·{" "}
                                                    {new Date(
                                                        expense.createdAt,
                                                    ).toLocaleDateString()}
                                                </p>
                                            </div>
                                            <p className="text-xl font-semibold tabular-nums">
                                                {formatAmount(expense.amount)}
                                            </p>
                                        </div>
                                        <ul className="divide-y">
                                            {expense.participants.map((p) => {
                                                const payer =
                                                    p.groupMemberId === expense.paidByGroupMemberId;
                                                return (
                                                    <li
                                                        key={p.groupMemberId}
                                                        className="flex flex-wrap items-center justify-between gap-2 py-2"
                                                    >
                                                        <div>
                                                            <span className="text-sm">
                                                                {memberName(p.groupMemberId)}
                                                            </span>
                                                            <p className="text-xs text-muted-foreground">
                                                                {payer
                                                                    ? "Payer's own share"
                                                                    : p.status}
                                                            </p>
                                                        </div>
                                                        <div className="flex items-center gap-2">
                                                            <span className="text-sm font-medium tabular-nums">
                                                                {formatAmount(p.amountOwed)}
                                                            </span>
                                                            {!payer && (
                                                                <Button
                                                                    size="sm"
                                                                    variant="outline"
                                                                    disabled={action.busy}
                                                                    onClick={() =>
                                                                        void action.run(
                                                                            () =>
                                                                                splitlyApi.updateParticipant(
                                                                                    token,
                                                                                    expense.id,
                                                                                    p.groupMemberId,
                                                                                    p.status ===
                                                                                        "settled"
                                                                                        ? "unsettled"
                                                                                        : "settled",
                                                                                ),
                                                                            p.status === "settled"
                                                                                ? "Share reopened"
                                                                                : "Share marked settled",
                                                                        )
                                                                    }
                                                                >
                                                                    {p.status === "settled"
                                                                        ? "Reopen"
                                                                        : "Mark settled"}
                                                                </Button>
                                                            )}
                                                        </div>
                                                    </li>
                                                );
                                            })}
                                        </ul>
                                        {descriptionEdit?.id === expense.id && (
                                            <form
                                                className="flex flex-wrap gap-2"
                                                onSubmit={async (event) => {
                                                    event.preventDefault();
                                                    if (
                                                        await action.run(
                                                            () =>
                                                                splitlyApi.updateExpense(
                                                                    token,
                                                                    expense.id,
                                                                    {
                                                                        description:
                                                                            descriptionEdit.value.trim() ||
                                                                            null,
                                                                    },
                                                                ),
                                                            "Description updated",
                                                        )
                                                    )
                                                        setDescriptionEdit(null);
                                                }}
                                            >
                                                <Input
                                                    aria-label="Expense description"
                                                    className="flex-1"
                                                    value={descriptionEdit.value}
                                                    maxLength={500}
                                                    disabled={action.busy}
                                                    onChange={(e) =>
                                                        setDescriptionEdit({
                                                            id: expense.id,
                                                            value: e.target.value,
                                                        })
                                                    }
                                                />
                                                <Button type="submit" disabled={action.busy}>
                                                    Save
                                                </Button>
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    onClick={() => setDescriptionEdit(null)}
                                                    disabled={action.busy}
                                                >
                                                    Cancel
                                                </Button>
                                            </form>
                                        )}
                                        <div className="flex flex-wrap gap-2">
                                            <Button
                                                size="sm"
                                                variant="outline"
                                                disabled={action.busy}
                                                onClick={() =>
                                                    setDescriptionEdit({
                                                        id: expense.id,
                                                        value: expense.description ?? "",
                                                    })
                                                }
                                            >
                                                Edit description
                                            </Button>
                                            <Button
                                                size="sm"
                                                variant="outline"
                                                disabled={action.busy || settled}
                                                onClick={() => setEditing(expense)}
                                            >
                                                Edit split
                                            </Button>
                                            <Button
                                                size="sm"
                                                variant="destructive"
                                                disabled={action.busy || settled}
                                                onClick={() => {
                                                    if (
                                                        window.confirm(
                                                            "Delete this expense and its financial effects?",
                                                        )
                                                    )
                                                        void action.run(
                                                            () =>
                                                                splitlyApi.deleteExpense(
                                                                    token,
                                                                    expense.id,
                                                                ),
                                                            "Expense deleted",
                                                        );
                                                }}
                                            >
                                                Delete
                                            </Button>
                                        </div>
                                        {settled && (
                                            <p className="text-xs text-muted-foreground">
                                                Reopen settled shares before editing the split or
                                                deleting this expense.
                                            </p>
                                        )}
                                    </li>
                                );
                            })}
                        </ul>
                    </Section>
                </div>
                <aside className="space-y-6">
                    <Section title="Balances">
                        {balances.length === 0 && <EmptyState>No balances.</EmptyState>}
                        <ul className="divide-y">
                            {balances.map((balance) => (
                                <li
                                    key={balance.groupMemberId}
                                    className="flex items-center justify-between gap-2 py-3"
                                >
                                    <div>
                                        <p className="font-medium">
                                            {balance.name}
                                            {balance.isSelf ? " (you)" : ""}
                                        </p>
                                        <p className="text-xs text-muted-foreground">
                                            {balanceLabel(balance.netBalance)}
                                        </p>
                                    </div>
                                    <p
                                        className={
                                            "font-semibold tabular-nums " +
                                            (balanceLabel(balance.netBalance) === "Settled"
                                                ? "text-muted-foreground"
                                                : balance.netBalance.startsWith("-")
                                                  ? "text-red-500"
                                                  : "text-emerald-500")
                                        }
                                    >
                                        {formatAmount(balance.netBalance)}
                                    </p>
                                </li>
                            ))}
                        </ul>
                    </Section>
                    <Section title="Members">
                        <ul className="divide-y">
                            {members.map((member) => (
                                <li
                                    key={member.id}
                                    className="flex items-center justify-between gap-2 py-2"
                                >
                                    <span>
                                        {member.name}
                                        {member.isSelf ? " (you)" : ""}
                                    </span>
                                    {!member.isSelf && (
                                        <Button
                                            size="sm"
                                            variant="ghost"
                                            disabled={action.busy}
                                            onClick={() => {
                                                if (
                                                    window.confirm(
                                                        `Remove ${member.name} from this group?`,
                                                    )
                                                )
                                                    void action.run(
                                                        () =>
                                                            splitlyApi.removeMember(
                                                                token,
                                                                groupId,
                                                                member.id,
                                                            ),
                                                        "Member removed",
                                                    );
                                            }}
                                        >
                                            Remove
                                        </Button>
                                    )}
                                </li>
                            ))}
                        </ul>
                        {available.length ? (
                            <form
                                className="space-y-2"
                                onSubmit={async (event) => {
                                    event.preventDefault();
                                    if (
                                        selected &&
                                        (await action.run(
                                            () => splitlyApi.addMember(token, groupId, selected),
                                            "Member added",
                                        ))
                                    )
                                        setSelected("");
                                }}
                            >
                                <Label htmlFor="contact-select">Add a contact</Label>
                                <select
                                    id="contact-select"
                                    className={selectClass}
                                    value={selected}
                                    onChange={(e) => setSelected(e.target.value)}
                                    disabled={action.busy}
                                    required
                                >
                                    <option value="">Select contact</option>
                                    {available.map((contact) => (
                                        <option key={contact.id} value={contact.id}>
                                            {contact.name}
                                        </option>
                                    ))}
                                </select>
                                <Button type="submit" disabled={action.busy || !selected}>
                                    Add member
                                </Button>
                            </form>
                        ) : (
                            <p className="text-sm text-muted-foreground">
                                No available contacts.{" "}
                                <Link to="/contacts" className="text-primary underline">
                                    Manage contacts
                                </Link>
                                .
                            </p>
                        )}
                    </Section>
                    <Section title="Group settings">
                        <form className="space-y-3" onSubmit={rename}>
                            <Label htmlFor="rename-group">Group name</Label>
                            <Input
                                id="rename-group"
                                value={name}
                                maxLength={100}
                                required
                                disabled={action.busy}
                                onChange={(e) => setName(e.target.value)}
                            />
                            <Button
                                type="submit"
                                disabled={action.busy || !name.trim() || name.trim() === group.name}
                            >
                                Rename group
                            </Button>
                        </form>
                        <Button
                            variant="destructive"
                            disabled={action.busy}
                            onClick={() => void deleteGroup()}
                        >
                            Delete group
                        </Button>
                    </Section>
                </aside>
            </div>
        </div>
    );
}

export function GroupDetailPage() {
    const { groupId = "" } = useParams();
    const { accessToken } = useAuth();
    const token = accessToken ?? "";
    const query = useResource(
        useCallback(async () => {
            const [group, members, contacts, expenses, balances] = await Promise.all([
                splitlyApi.group(token, groupId),
                splitlyApi.members(token, groupId),
                splitlyApi.contacts(token),
                splitlyApi.expenses(token, groupId),
                splitlyApi.balances(token, groupId),
            ]);
            return { group, members, contacts, expenses, balances };
        }, [token, groupId]),
    );
    return (
        <>
            <QueryStatus {...query} />
            {query.data && (
                <GroupDetails
                    key={query.data.group.id}
                    data={query.data}
                    token={token}
                    reload={query.reload}
                />
            )}
        </>
    );
}

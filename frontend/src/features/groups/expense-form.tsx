import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Expense, ExpenseInput, GroupMember, SplitMethod } from "../splitly/splitly-api";
import { selectClass } from "../splitly/splitly-ui";
import { buildExpenseInput, type ExpenseDraft } from "./expense-draft";

interface Props {
    members: GroupMember[];
    expense?: Expense;
    busy: boolean;
    onSave: (input: ExpenseInput) => void;
    onCancel: () => void;
}
export function ExpenseForm({ members, expense, busy, onSave, onCancel }: Props) {
    const [draft, setDraft] = useState<ExpenseDraft>(() => ({
        description: expense?.description ?? "",
        amount: expense?.amount ?? "",
        paidByGroupMemberId:
            expense?.paidByGroupMemberId ??
            members.find((m) => m.isSelf)?.id ??
            members[0]?.id ??
            "",
        splitMethod:
            expense?.splitMethod === "percentage" ? "exact" : (expense?.splitMethod ?? "equal"),
        selected: expense?.participants.map((p) => p.groupMemberId) ?? members.map((m) => m.id),
        shares: Object.fromEntries(
            expense?.participants.map((p) => [p.groupMemberId, p.amountOwed]) ?? [],
        ),
    }));
    const [error, setError] = useState("");
    function update<K extends keyof ExpenseDraft>(key: K, value: ExpenseDraft[K]) {
        setDraft((prev) => ({ ...prev, [key]: value }));
        setError("");
    }
    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        try {
            onSave(buildExpenseInput(draft));
        } catch (e) {
            setError(e instanceof Error ? e.message : "Invalid expense.");
        }
    }
    return (
        <form className="space-y-4 rounded-lg border p-4" onSubmit={submit}>
            <h3 className="font-semibold">
                {expense ? "Edit financial details" : "Record an expense"}
            </h3>
            {expense?.splitMethod === "percentage" && (
                <p className="text-sm text-muted-foreground">
                    The original percentages are not stored. The current allocated amounts are
                    loaded as an exact split; select percentage to enter new percentages.
                </p>
            )}
            <fieldset disabled={busy} className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                    <Label className="block">
                        Description
                        <Input
                            maxLength={500}
                            value={draft.description}
                            onChange={(e) => update("description", e.target.value)}
                            placeholder="Dinner"
                        />
                    </Label>
                    <Label className="block">
                        Amount
                        <Input
                            required
                            inputMode="decimal"
                            value={draft.amount}
                            onChange={(e) => update("amount", e.target.value)}
                            placeholder="100.00"
                        />
                    </Label>
                    <Label className="block">
                        Paid by
                        <select
                            className={selectClass}
                            value={draft.paidByGroupMemberId}
                            onChange={(e) => update("paidByGroupMemberId", e.target.value)}
                            required
                        >
                            <option value="">Select member</option>
                            {members.map((member) => (
                                <option key={member.id} value={member.id}>
                                    {member.name}
                                    {member.isSelf ? " (you)" : ""}
                                </option>
                            ))}
                        </select>
                    </Label>
                    <Label className="block">
                        Split method
                        <select
                            className={selectClass}
                            value={draft.splitMethod}
                            onChange={(e) => {
                                setDraft((prev) => ({
                                    ...prev,
                                    splitMethod: e.target.value as SplitMethod,
                                    shares: {},
                                }));
                                setError("");
                            }}
                        >
                            <option value="equal">Equal</option>
                            <option value="exact">Exact amounts</option>
                            <option value="percentage">Percentage</option>
                        </select>
                    </Label>
                </div>
                <fieldset className="space-y-2">
                    <legend className="text-sm font-medium">Participants</legend>
                    {members.map((member) => {
                        const selected = draft.selected.includes(member.id);
                        return (
                            <div
                                key={member.id}
                                className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2"
                            >
                                <label className="flex items-center gap-2">
                                    <input
                                        type="checkbox"
                                        checked={selected}
                                        onChange={(e) =>
                                            update(
                                                "selected",
                                                e.target.checked
                                                    ? [...draft.selected, member.id]
                                                    : draft.selected.filter(
                                                          (id) => id !== member.id,
                                                      ),
                                            )
                                        }
                                    />
                                    {member.name}
                                    {member.isSelf ? " (you)" : ""}
                                </label>
                                {selected && draft.splitMethod !== "equal" && (
                                    <Input
                                        className="w-32"
                                        aria-label={`${member.name} ${draft.splitMethod === "percentage" ? "percentage" : "amount"}`}
                                        required
                                        inputMode="decimal"
                                        value={draft.shares[member.id] ?? ""}
                                        onChange={(e) =>
                                            update("shares", {
                                                ...draft.shares,
                                                [member.id]: e.target.value,
                                            })
                                        }
                                        placeholder={
                                            draft.splitMethod === "percentage" ? "%" : "Amount"
                                        }
                                    />
                                )}
                            </div>
                        );
                    })}
                </fieldset>
            </fieldset>
            {error && (
                <p role="alert" className="text-sm text-destructive">
                    {error}
                </p>
            )}
            <div className="flex gap-2">
                <Button type="submit" disabled={busy || members.length === 0}>
                    {busy ? "Saving…" : "Save expense"}
                </Button>
                <Button type="button" variant="outline" disabled={busy} onClick={onCancel}>
                    Cancel
                </Button>
            </div>
        </form>
    );
}

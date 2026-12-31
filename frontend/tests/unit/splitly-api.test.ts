import { beforeEach, describe, expect, it, vi } from "vitest";
import { splitlyApi, type ExpenseInput } from "../../src/features/splitly/splitly-api";

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() }));
vi.mock("@/lib/api-client", () => ({ apiClient: api }));
const token = "test-token",
    config = { headers: { Authorization: "Bearer test-token" } };
const wrap = (data: unknown) => ({ data: { success: true, data } });
beforeEach(() => vi.resetAllMocks());

describe("MVP API client", () => {
    it("retrieves the dashboard and passes the token", async () => {
        const dashboard = {
            summary: {
                groupCount: 0,
                contactCount: 0,
                expenseCount: 0,
                youAreOwed: "0.00",
                youOwe: "0.00",
            },
            recentExpenses: [],
        };
        api.get.mockResolvedValue(wrap(dashboard));
        expect(await splitlyApi.dashboard(token)).toEqual(dashboard);
        expect(api.get).toHaveBeenCalledExactlyOnceWith("/dashboard", config);
    });
    it("implements contacts CRUD without sending an owner identifier", async () => {
        const input = { name: "Friend", email: null, phone: null };
        const contact = { id: "9223372036854775807", ...input };
        api.get
            .mockResolvedValueOnce(wrap({ contacts: [contact] }))
            .mockResolvedValueOnce(wrap({ contact }));
        api.post.mockResolvedValue(wrap({ contact }));
        api.patch.mockResolvedValue(wrap({ contact }));
        api.delete.mockResolvedValue({});
        expect(await splitlyApi.contacts(token)).toEqual([contact]);
        expect(await splitlyApi.contact(token, contact.id)).toEqual(contact);
        expect(await splitlyApi.createContact(token, input)).toEqual(contact);
        expect(api.post).toHaveBeenCalledWith("/contacts", input, config);
        await splitlyApi.updateContact(token, contact.id, { email: null });
        expect(api.patch).toHaveBeenCalledWith("/contacts/" + contact.id, { email: null }, config);
        await splitlyApi.deleteContact(token, contact.id);
        expect(api.delete).toHaveBeenCalledWith("/contacts/" + contact.id, config);
    });
    it("implements group management and membership endpoints", async () => {
        const group = { id: "1", name: "Trip" },
            member = { id: "2", contactId: "3" };
        api.get
            .mockResolvedValueOnce(wrap({ groups: [group] }))
            .mockResolvedValueOnce(wrap({ group }))
            .mockResolvedValueOnce(wrap({ members: [member] }));
        api.post.mockResolvedValueOnce(wrap({ group })).mockResolvedValueOnce(wrap({ member }));
        api.patch.mockResolvedValue(wrap({ group }));
        api.delete.mockResolvedValue({});
        expect(await splitlyApi.groups(token)).toEqual([group]);
        expect(await splitlyApi.group(token, "1")).toEqual(group);
        expect(await splitlyApi.createGroup(token, "Trip")).toEqual(group);
        await splitlyApi.updateGroup(token, "1", "Renamed");
        expect(api.patch).toHaveBeenCalledWith("/groups/1", { name: "Renamed" }, config);
        expect(await splitlyApi.members(token, "1")).toEqual([member]);
        expect(await splitlyApi.addMember(token, "1", "3")).toEqual(member);
        expect(api.post).toHaveBeenLastCalledWith("/groups/1/members", { contactId: "3" }, config);
        await splitlyApi.removeMember(token, "1", "2");
        expect(api.delete).toHaveBeenLastCalledWith("/groups/1/members/2", config);
        await splitlyApi.deleteGroup(token, "1");
        expect(api.delete).toHaveBeenLastCalledWith("/groups/1", config);
    });
    it("sends complete expense splits and allows status-only updates", async () => {
        const input: ExpenseInput = {
            paidByGroupMemberId: "2",
            description: "Dinner",
            amount: "10.00",
            splitMethod: "exact",
            participants: [{ groupMemberId: "2", amountOwed: "10.00" }],
        };
        const expense = { id: "4", ...input };
        api.post.mockResolvedValue(wrap({ expense }));
        api.get
            .mockResolvedValueOnce(wrap({ expenses: [expense] }))
            .mockResolvedValueOnce(wrap({ expense }))
            .mockResolvedValueOnce(wrap({ participants: [] }))
            .mockResolvedValueOnce(wrap({ balances: [] }));
        api.patch
            .mockResolvedValueOnce(wrap({ expense }))
            .mockResolvedValueOnce(wrap({ participant: { status: "settled" } }));
        api.delete.mockResolvedValue({});
        expect(await splitlyApi.createExpense(token, "1", input)).toEqual(expense);
        expect(api.post).toHaveBeenCalledWith("/groups/1/expenses", input, config);
        expect(await splitlyApi.expenses(token, "1")).toEqual([expense]);
        expect(await splitlyApi.expense(token, "4")).toEqual(expense);
        await splitlyApi.updateExpense(token, "4", input);
        expect(api.patch).toHaveBeenCalledWith("/expenses/4", input, config);
        await splitlyApi.participants(token, "4");
        expect(api.get).toHaveBeenLastCalledWith("/expenses/4/participants", config);
        await splitlyApi.updateParticipant(token, "4", "2", "settled");
        expect(api.patch).toHaveBeenLastCalledWith(
            "/expenses/4/participants/2",
            { status: "settled" },
            config,
        );
        await splitlyApi.balances(token, "1");
        expect(api.get).toHaveBeenLastCalledWith("/groups/1/balances", config);
        await splitlyApi.deleteExpense(token, "4");
        expect(api.delete).toHaveBeenCalledWith("/expenses/4", config);
    });
    it("propagates API errors", async () => {
        const error = new Error("network");
        api.get.mockRejectedValue(error);
        await expect(splitlyApi.groups(token)).rejects.toBe(error);
    });
});

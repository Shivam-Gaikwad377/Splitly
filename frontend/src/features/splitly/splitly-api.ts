import { apiClient } from "@/lib/api-client";
import axios from "axios";

export interface Contact {
    id: string;
    name: string;
    email: string | null;
    phone: string | null;
    createdAt: string;
    updatedAt: string;
}
export type ContactInput = Pick<Contact, "name" | "email" | "phone">;
export interface Group {
    id: string;
    name: string;
    createdAt: string;
    updatedAt: string;
}
export interface GroupMember {
    id: string;
    groupId: string;
    contactId: string;
    name: string;
    isSelf: boolean;
}
export type SplitMethod = "equal" | "exact" | "percentage";
export type ParticipantStatus = "settled" | "unsettled";
export interface Participant {
    groupMemberId: string;
    amountOwed: string;
    status: ParticipantStatus;
}
export interface Expense {
    id: string;
    groupId: string;
    paidByGroupMemberId: string;
    description: string | null;
    amount: string;
    splitMethod: SplitMethod;
    participants: Participant[];
    createdAt: string;
    updatedAt: string;
}
export interface ExpenseInput {
    paidByGroupMemberId: string;
    description: string | null;
    amount: string;
    splitMethod: SplitMethod;
    participants: Array<{ groupMemberId: string; amountOwed?: string; percentage?: string }>;
}
export interface Balance {
    groupMemberId: string;
    name: string;
    isSelf: boolean;
    netBalance: string;
}
export interface DashboardData {
    summary: {
        groupCount: number;
        contactCount: number;
        expenseCount: number;
        youAreOwed: string;
        youOwe: string;
    };
    recentExpenses: Array<{
        id: string;
        groupId: string;
        groupName: string;
        description: string | null;
        amount: string;
        createdAt: string;
    }>;
}
interface Success<T> {
    success: true;
    data: T;
}

const config = (token: string) => ({ headers: { Authorization: `Bearer ${token}` } });
const segment = (id: string) => encodeURIComponent(id);
const groupPath = (id: string) => "/groups/" + segment(id);
const expensePath = (id: string) => "/expenses/" + segment(id);
const contactPath = (id: string) => "/contacts/" + segment(id);

async function get<T>(token: string, path: string): Promise<T> {
    return (await apiClient.get<Success<T>>(path, config(token))).data.data;
}
async function post<T>(token: string, path: string, body: object): Promise<T> {
    return (await apiClient.post<Success<T>>(path, body, config(token))).data.data;
}
async function patch<T>(token: string, path: string, body: object): Promise<T> {
    return (await apiClient.patch<Success<T>>(path, body, config(token))).data.data;
}
async function remove(token: string, path: string): Promise<void> {
    await apiClient.delete(path, config(token));
}

export const splitlyApi = {
    dashboard: (token: string) => get<DashboardData>(token, "/dashboard"),
    contacts: async (token: string) =>
        (await get<{ contacts: Contact[] }>(token, "/contacts")).contacts,
    contact: async (token: string, id: string) =>
        (await get<{ contact: Contact }>(token, contactPath(id))).contact,
    createContact: async (token: string, input: ContactInput) =>
        (await post<{ contact: Contact }>(token, "/contacts", input)).contact,
    updateContact: async (token: string, id: string, input: Partial<ContactInput>) =>
        (await patch<{ contact: Contact }>(token, contactPath(id), input)).contact,
    deleteContact: (token: string, id: string) => remove(token, contactPath(id)),
    groups: async (token: string) => (await get<{ groups: Group[] }>(token, "/groups")).groups,
    group: async (token: string, id: string) =>
        (await get<{ group: Group }>(token, groupPath(id))).group,
    createGroup: async (token: string, name: string) =>
        (await post<{ group: Group }>(token, "/groups", { name })).group,
    updateGroup: async (token: string, id: string, name: string) =>
        (await patch<{ group: Group }>(token, groupPath(id), { name })).group,
    deleteGroup: (token: string, id: string) => remove(token, groupPath(id)),
    members: async (token: string, id: string) =>
        (await get<{ members: GroupMember[] }>(token, groupPath(id) + "/members")).members,
    addMember: async (token: string, id: string, contactId: string) =>
        (await post<{ member: GroupMember }>(token, groupPath(id) + "/members", { contactId }))
            .member,
    removeMember: (token: string, id: string, memberId: string) =>
        remove(token, groupPath(id) + "/members/" + segment(memberId)),
    expenses: async (token: string, id: string) =>
        (await get<{ expenses: Expense[] }>(token, groupPath(id) + "/expenses")).expenses,
    expense: async (token: string, id: string) =>
        (await get<{ expense: Expense }>(token, expensePath(id))).expense,
    createExpense: async (token: string, id: string, input: ExpenseInput) =>
        (await post<{ expense: Expense }>(token, groupPath(id) + "/expenses", input)).expense,
    updateExpense: async (
        token: string,
        id: string,
        input: ExpenseInput | { description: string | null },
    ) => (await patch<{ expense: Expense }>(token, expensePath(id), input)).expense,
    deleteExpense: (token: string, id: string) => remove(token, expensePath(id)),
    participants: async (token: string, id: string) =>
        (await get<{ participants: Participant[] }>(token, expensePath(id) + "/participants"))
            .participants,
    updateParticipant: async (
        token: string,
        id: string,
        memberId: string,
        status: ParticipantStatus,
    ) =>
        (
            await patch<{ participant: Participant }>(
                token,
                expensePath(id) + "/participants/" + segment(memberId),
                { status },
            )
        ).participant,
    balances: async (token: string, id: string) =>
        (await get<{ balances: Balance[] }>(token, groupPath(id) + "/balances")).balances,
};

export function apiError(error: unknown): string {
    if (axios.isAxiosError<{ error?: { message?: string } }>(error)) {
        return error.response?.data?.error?.message ?? "Unable to reach Splitly. Please try again.";
    }
    return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}

import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import app from "../../../src/app";
import { pool } from "../../../src/config/database";
import { signAccessToken } from "../../../src/utils/auth/jwt";
import { transaction } from "../../../src/modules/shared/resource";

const api = "/api/v1";
const ids: string[] = [];
let token: string, outsider: string, ownerId: string;
async function account(name: string) {
    const {
        rows: [user],
    } = await pool.query<{ id: string }>(
        "INSERT INTO users(name,email,password_hash,email_isverified) VALUES($1,$2,'unused-test-hash',true) RETURNING id",
        [name, randomUUID() + "@example.test"],
    );
    ids.push(user.id);
    const {
        rows: [session],
    } = await pool.query<{ id: string }>(
        "INSERT INTO auth_sessions(user_id,token_hash,expires_at) VALUES($1,$2,NOW()+interval '1 hour') RETURNING id",
        [user.id, randomUUID()],
    );
    return { id: user.id, token: signAccessToken(user.id, session.id) };
}
const auth = (value = token) => ({ Authorization: "Bearer " + value });
const get = (path: string, value = token) =>
    request(app)
        .get(api + path)
        .set(auth(value));
const post = (path: string, body: object, value = token) =>
    request(app)
        .post(api + path)
        .set(auth(value))
        .send(body);
const patch = (path: string, body: object, value = token) =>
    request(app)
        .patch(api + path)
        .set(auth(value))
        .send(body);
const del = (path: string, value = token) =>
    request(app)
        .delete(api + path)
        .set(auth(value));

async function contact(name = "Friend", value = token) {
    const response = await post("/contacts", { name }, value);
    expect(response.status).toBe(201);
    return response.body.data.contact.id as string;
}
async function group(value = token) {
    const response = await post("/groups", { name: "Trip" }, value);
    expect(response.status).toBe(201);
    const id = response.body.data.group.id as string;
    const members = await get("/groups/" + id + "/members", value);
    expect(members.status).toBe(200);
    expect(members.body.data.members).toHaveLength(1);
    expect(members.body.data.members[0].isSelf).toBe(true);
    return { id, self: members.body.data.members[0].id as string };
}
async function member(groupId: string, contactId: string) {
    const response = await post("/groups/" + groupId + "/members", { contactId });
    expect(response.status).toBe(201);
    return response.body.data.member.id as string;
}
async function fixture() {
    const g = await group();
    const c = await contact();
    const m = await member(g.id, c);
    const input = {
        paidByGroupMemberId: g.self,
        description: "Dinner",
        amount: "100.01",
        splitMethod: "equal",
        participants: [{ groupMemberId: g.self }, { groupMemberId: m }],
    };
    return { ...g, c, m, input, path: "/groups/" + g.id + "/expenses" };
}

beforeEach(async () => {
    const a = await account("Owner"),
        b = await account("Outsider");
    token = a.token;
    ownerId = a.id;
    outsider = b.token;
});
afterEach(async () => {
    if (ids.length) {
        await pool.query("DELETE FROM groups WHERE created_by=ANY($1::bigint[])", [ids]);
        await pool.query("DELETE FROM users WHERE id=ANY($1::bigint[])", [ids]);
        ids.length = 0;
    }
});
afterAll(() => pool.end());

describe("contacts, groups, members, expenses and balances", () => {
    it("requires authentication on every new root", async () => {
        for (const path of ["/contacts", "/groups", "/expenses/1", "/dashboard"]) {
            expect((await request(app).get(api + path)).status).toBe(401);
        }
    });
    it("supports contact CRUD and rejects cross-owner access", async () => {
        expect((await get("/contacts")).body.data.contacts).toEqual([]);
        const id = await contact("Alice");
        expect((await get("/contacts/" + id)).body.data.contact.name).toBe("Alice");
        expect(
            (await patch("/contacts/" + id, { name: "Alice Updated", email: "Alice@Example.com" }))
                .body.data.contact.email,
        ).toBe("alice@example.com");
        for (const r of [
            await get("/contacts/" + id, outsider),
            await patch("/contacts/" + id, { name: "Stolen" }, outsider),
            await del("/contacts/" + id, outsider),
        ])
            expect(r.status).toBe(404);
        expect(
            (await patch("/contacts/" + id, { email: null })).body.data.contact.email,
        ).toBeNull();
        expect((await del("/contacts/" + id)).status).toBe(204);
        expect((await get("/contacts/" + id)).status).toBe(404);
    });
    it("creates a self member and reuses a private self-contact", async () => {
        const a = await group(),
            b = await group();
        expect((await get("/groups")).body.data.groups).toHaveLength(2);
        expect((await get("/contacts")).body.data.contacts).toEqual([]);
        const result = await pool.query(
            "SELECT count(*)::int AS count FROM contacts WHERE owner_user_id=$1 AND is_self",
            [ownerId],
        );
        expect(result.rows[0].count).toBe(1);
        expect((await patch("/groups/" + a.id, { name: "Renamed" })).body.data.group.name).toBe(
            "Renamed",
        );
        expect((await get("/groups/" + a.id, outsider)).status).toBe(404);
        expect((await patch("/groups/" + a.id, { name: "Foreign" }, outsider)).status).toBe(404);
        expect((await del("/groups/" + a.id, outsider)).status).toBe(404);
        expect((await del("/groups/" + a.id)).status).toBe(204);
        expect((await get("/groups/" + b.id)).status).toBe(200);
    });
    it("validates member ownership, duplicate membership and deletion restrictions", async () => {
        const { id, self } = await group();
        const own = await contact(),
            foreign = await contact("Foreign", outsider);
        const m = await member(id, own);
        expect((await post("/groups/" + id + "/members", { contactId: own })).status).toBe(409);
        expect((await post("/groups/" + id + "/members", { contactId: foreign })).status).toBe(404);
        expect((await get("/groups/" + id + "/members", outsider)).status).toBe(404);
        expect((await del("/groups/" + id + "/members/" + self)).status).toBe(409);
        expect((await del("/contacts/" + own)).status).toBe(409);
        expect((await del("/groups/" + id + "/members/" + m)).status).toBe(204);
        expect((await del("/contacts/" + own)).status).toBe(204);
    });
    it("persists expenses atomically and computes outstanding balances", async () => {
        const f = await fixture();
        const created = await post(f.path, f.input);
        expect(created.status).toBe(201);
        const expense = created.body.data.expense;
        expect(expense.amount).toBe("100.01");
        expect(expense.participants).toEqual([
            { groupMemberId: f.self, amountOwed: "50.01", status: "unsettled" },
            { groupMemberId: f.m, amountOwed: "50.00", status: "unsettled" },
        ]);
        expect((await get(f.path)).body.data.expenses).toHaveLength(1);
        expect((await get(f.path + "/" + expense.id)).body.data.expense).toEqual(expense);
        expect(
            (await get("/expenses/" + expense.id + "/participants")).body.data.participants,
        ).toEqual(expense.participants);
        const balance = await get("/groups/" + f.id + "/balances");
        expect(balance.body.data.balances.map((b: { netBalance: string }) => b.netBalance)).toEqual(
            ["50.00", "-50.00"],
        );
        expect((await del("/groups/" + f.id + "/members/" + f.m)).status).toBe(409);
    });
    it("rejects cross-group payers, participants and malformed splits without writing partial data", async () => {
        const f = await fixture(),
            other = await group();
        expect((await post(f.path, { ...f.input, paidByGroupMemberId: other.self })).status).toBe(
            400,
        );
        expect(
            (await post(f.path, { ...f.input, participants: [{ groupMemberId: other.self }] }))
                .status,
        ).toBe(400);
        expect(
            (
                await post(f.path, {
                    ...f.input,
                    splitMethod: "exact",
                    participants: [{ groupMemberId: f.m, amountOwed: "1.00" }],
                })
            ).status,
        ).toBe(400);
        expect(
            (
                await post(f.path, {
                    ...f.input,
                    participants: [{ groupMemberId: f.m }, { groupMemberId: f.m }],
                })
            ).status,
        ).toBe(400);
        expect((await get(f.path)).body.data.expenses).toEqual([]);
    });
    it("rejects every foreign-owner expense read and mutation", async () => {
        const f = await fixture(),
            r = await post(f.path, f.input);
        const p = "/expenses/" + r.body.data.expense.id;
        expect((await post(f.path, f.input, outsider)).status).toBe(404);
        expect((await get(f.path, outsider)).status).toBe(404);
        expect((await get(p, outsider)).status).toBe(404);
        expect((await patch(p, { description: "Foreign" }, outsider)).status).toBe(404);
        expect((await del(p, outsider)).status).toBe(404);
        expect((await get(p + "/participants", outsider)).status).toBe(404);
        expect(
            (await patch(p + "/participants/" + f.m, { status: "settled" }, outsider)).status,
        ).toBe(404);
        expect((await get("/groups/" + f.id + "/balances", outsider)).status).toBe(404);
    });
    it("replaces splits, settles full shares, reopens them and reverses financial effects on deletion", async () => {
        const f = await fixture(),
            r = await post(f.path, f.input);
        const p = "/expenses/" + r.body.data.expense.id;
        const edit = await patch(p, {
            ...f.input,
            amount: "200.00",
            splitMethod: "percentage",
            participants: [
                { groupMemberId: f.self, percentage: "25" },
                { groupMemberId: f.m, percentage: "75" },
            ],
        });
        expect(edit.status).toBe(200);
        expect(
            edit.body.data.expense.participants.map((q: { amountOwed: string }) => q.amountOwed),
        ).toEqual(["50.00", "150.00"]);
        expect((await patch(p + "/participants/" + f.m, { status: "settled" })).status).toBe(200);
        expect((await patch(p, { ...f.input })).status).toBe(409);
        expect((await patch(p, { description: "Updated" })).status).toBe(200);
        expect((await del(p)).status).toBe(409);
        const balances = async () =>
            (await get("/groups/" + f.id + "/balances")).body.data.balances.map(
                (b: { netBalance: string }) => Number(b.netBalance),
            );
        expect(await balances()).toEqual([0, 0]);
        expect((await patch(p + "/participants/" + f.self, { status: "settled" })).status).toBe(
            400,
        );
        expect((await patch(p + "/participants/" + f.m, { status: "unsettled" })).status).toBe(200);
        expect(await balances()).toEqual([150, -150]);
        expect((await del(p)).status).toBe(204);
        expect(await balances()).toEqual([0, 0]);
    });
    it("returns an owner-scoped dashboard summary", async () => {
        const f = await fixture();
        expect((await post(f.path, f.input)).status).toBe(201);
        const data = (await get("/dashboard")).body.data;
        expect(data.summary).toEqual({
            groupCount: 1,
            contactCount: 1,
            expenseCount: 1,
            youAreOwed: "50.00",
            youOwe: "0.00",
        });
        expect(data.recentExpenses).toHaveLength(1);
        expect((await get("/dashboard", outsider)).body.data.recentExpenses).toEqual([]);
        expect((await get("/dashboard", outsider)).body.data.summary.expenseCount).toBe(0);
    });
    it("rolls back a transaction after a subsequent failure", async () => {
        await expect(
            transaction(async (client) => {
                await client.query(
                    "INSERT INTO groups(name,created_by) VALUES('rollback-test',$1)",
                    [ownerId],
                );
                throw new Error("rollback");
            }),
        ).rejects.toThrow("rollback");
        expect((await get("/groups")).body.data.groups).toEqual([]);
    });
    it("deletes dependent records when a group is deleted", async () => {
        const f = await fixture(),
            r = await post(f.path, f.input);
        const id = r.body.data.expense.id;
        expect((await del("/groups/" + f.id)).status).toBe(204);
        expect((await get("/expenses/" + id)).status).toBe(404);
        expect(
            (await pool.query("SELECT 1 FROM expense_participant WHERE expense_id=$1", [id]))
                .rowCount,
        ).toBe(0);
        expect((await get("/contacts/" + f.c)).status).toBe(200);
    });
});

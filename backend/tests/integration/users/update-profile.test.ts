import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import request from "supertest";
import { afterAll, afterEach, beforeAll, beforeEach, vi, describe, expect, it } from "vitest";

import app from "../../../src/app";
import { pool } from "../../../src/config/database";

const sendPhone = vi.hoisted(() => vi.fn());
vi.mock("../../../src/utils/emails/brevoEmail", async importOriginal => ({
    ...await importOriginal<typeof import("../../../src/utils/emails/brevoEmail")>(),
    sendPhoneChangeEmail: sendPhone,
}));

const TEST_PASSWORD = "Test@12345";
const ORIGINAL_NAME = "Profile Test User";
const ORIGINAL_PHONE = "+12025550124";
const OTHER_PHONE = "+12025550125";
const NEW_PHONE = "+12025550126";
const PROFILE_PATH = "/api/v1/users/me";
const ME_PATH = "/api/v1/auth/me";

describe("PATCH /api/v1/users/me", () => {
    let passwordHash: string;
    let userId: string;
    let userEmail: string;
    let otherUserId: string;
    let createdIds: string[] = [];

    beforeAll(async () => {
        passwordHash = await bcrypt.hash(TEST_PASSWORD, 10);
    });

    beforeEach(async () => {
        userEmail = `profile-${randomUUID()}@splitly.dev`;
        const otherEmail = `profile-${randomUUID()}@splitly.dev`;

        const result = await pool.query<{ id: string; email: string }>(
            `INSERT INTO users (name, email, phone, password_hash, email_isverified)
             VALUES ($1, $2, $3, $4, true), ($5, $6, $7, $4, true)
             RETURNING id::text AS id, email`,
            [ORIGINAL_NAME, userEmail, ORIGINAL_PHONE, passwordHash,
                "Other Profile User", otherEmail, OTHER_PHONE],
        );

        createdIds = result.rows.map((row) => row.id);
        userId = result.rows.find((row) => row.email === userEmail)!.id;
        otherUserId = result.rows.find((row) => row.email === otherEmail)!.id;
    });

    afterEach(async () => {
        if (createdIds.length > 0) {
            await pool.query("DELETE FROM users WHERE id = ANY($1::bigint[])", [createdIds]);
            createdIds = [];
        }
    });

    afterAll(async () => {
        await pool.end();
    });

    async function login(agent: ReturnType<typeof request.agent>): Promise<string> {
        const response = await agent.post("/api/v1/auth/login").send({
            identifier: userEmail,
            password: TEST_PASSWORD,
        });
        expect(response.status).toBe(200);
        expect(response.body.data.accessToken).toEqual(expect.any(String));
        return response.body.data.accessToken;
    }

    async function readProfile(token: string) {
        const response = await request(app).get(ME_PATH)
            .set("Authorization", `Bearer ${token}`);
        expect(response.status).toBe(200);
        return response.body.data.user;
    }

    it("saves a name, preserves the phone, and returns the saved profile after refresh", async () => {
        const agent = request.agent(app);
        const token = await login(agent);
        const response = await agent.patch(PROFILE_PATH)
            .set("Authorization", `Bearer ${token}`)
            .send({ name: "  Updated Profile Name  " });

        expect(response.status).toBe(200);
        const expectedUser = {
            id: userId,
            name: "Updated Profile Name",
            email: userEmail,
            phone: ORIGINAL_PHONE,
            emailVerified: true,
        };
        expect(response.body.data.user).toEqual(expectedUser);

        // AuthProvider uses refresh and /auth/me when restoring a session.
        const refresh = await agent.post("/api/v1/auth/refresh");
        expect(refresh.status).toBe(200);
        expect(await readProfile(refresh.body.data.accessToken)).toEqual(expectedUser);

        const other = await pool.query("SELECT name, phone FROM users WHERE id = $1", [otherUserId]);
        expect(other.rows[0]).toEqual({ name: "Other Profile User", phone: OTHER_PHONE });
    });

    it.each([NEW_PHONE, null, OTHER_PHONE])("rejects direct phone changes (%s)", async phone => {
        const token = await login(request.agent(app));
        const response = await request(app).patch(PROFILE_PATH)
            .set("Authorization", `Bearer ${token}`)
            .send(phone === OTHER_PHONE ? { name: "Changed", phone } : { phone });
        expect(response.status).toBe(400);
        expect(response.body.error.code).toBe("VALIDATION_ERROR");
        expect(await readProfile(token)).toMatchObject({ name: ORIGINAL_NAME, phone: ORIGINAL_PHONE });
    });

    it("rejects invalid input and preserves the saved profile", async () => {
        const token = await login(request.agent(app));
        const response = await request(app).patch(PROFILE_PATH)
            .set("Authorization", `Bearer ${token}`)
            .send({ name: "   " });

        expect(response.status).toBe(400);
        expect(response.body.error.code).toBe("VALIDATION_ERROR");
        expect(await readProfile(token)).toMatchObject({ name: ORIGINAL_NAME, phone: ORIGINAL_PHONE });
    });

    it.each([NEW_PHONE, null])("authorizes phone change to %s by email", async newPhone => {
        sendPhone.mockReset();
        const agent = request.agent(app);
        const token = await login(agent);
        const path = PROFILE_PATH + "/phone-change";
        const post = (suffix: string, body: object) => agent.post(path + suffix)
            .set("Authorization", `Bearer ${token}`).send(body);
        const challenge = await post("", { newPhone, currentPassword: TEST_PASSWORD });
        expect(challenge.status).toBe(202);
        expect(sendPhone).toHaveBeenCalledWith(userEmail, newPhone, expect.stringMatching(/^\d{6}$/));
        const code = sendPhone.mock.calls[0][2];
        const { requestId } = challenge.body.data;
        expect((await readProfile(token)).phone).toBe(ORIGINAL_PHONE);
        const wrong = code === "111111" ? "222222" : "111111";
        expect((await post("/confirm", { requestId, code: wrong })).status).toBe(400);
        expect((await post("/confirm", { requestId, code })).status).toBe(204);
        const saved = await pool.query("SELECT phone, phone_change_token_hash FROM users WHERE id=$1", [userId]);
        expect(saved.rows[0]).toEqual({ phone: newPhone, phone_change_token_hash: null });
        expect((await agent.post("/api/v1/auth/refresh")).status).toBe(401);
    });

    it("requires authentication", async () => {
        const response = await request(app).patch(PROFILE_PATH)
            .send({ name: "Unauthorized Update" });

        expect(response.status).toBe(401);
        expect(response.body.error.code).toBe("UNAUTHORIZED");
        const token = await login(request.agent(app));
        expect((await readProfile(token)).name).toBe(ORIGINAL_NAME);
    });
    it("updates the profile modification timestamp", async () => {
        await pool.query(
            `UPDATE users
         SET updated_at = NOW() - INTERVAL '1 day'
         WHERE id = $1`,
            [userId],
        );

        const token = await login(request.agent(app));

        const response = await request(app)
            .patch(PROFILE_PATH)
            .set("Authorization", `Bearer ${token}`)
            .send({ name: "Updated Name" });

        expect(response.status).toBe(200);

        const result = await pool.query<{ updated: boolean }>(
            `SELECT updated_at > NOW() - INTERVAL '1 minute' AS updated
         FROM users
         WHERE id = $1`,
            [userId],
        );

        expect(result.rows[0]?.updated).toBe(true);
    });
});

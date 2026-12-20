import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import request from "supertest";
import {
    afterAll,
    afterEach,
    beforeAll,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from "vitest";

const mail = vi.hoisted(() => ({
    sendVerificationEmail: vi.fn(),
    sendPasswordResetEmail: vi.fn(),
    sendEmailChangeVerificationEmail: vi.fn(),
    sendEmailChangeNotification: vi.fn(),
}));

vi.mock("../../../src/utils/emails/brevoEmail", () => mail);

import app from "../../../src/app";
import { pool } from "../../../src/config/database";
import { env } from "../../../src/config/env";
import { signAccessToken } from "../../../src/utils/auth/jwt";
import {
    generateRefreshToken,
    hashRefreshToken,
} from "../../../src/utils/auth/refreshToken";
import {
    hashEmailChangeCode,
    hashEmailVerificationCode,
} from "../../../src/utils/auth/emailVerificationCode";

const PATH = "/api/v1/users/me/email-change";
const CONFIRM_PATH = PATH + "/confirm";
const PASSWORD = "EmailChangeTest@12345";
const CODE = "483921";
const EXPIRY_MS = 10 * 60 * 1000;

type Session = {
    userId: string;
    sessionId: string;
    accessToken: string;
    refreshToken: string;
};

type UserState = {
    email: string;
    pending_email: string | null;
    email_isverified: boolean;
    email_verification_token_hash: string | null;
    email_verification_token_expiresat: Date | null;
    password_hash: string;
    password_reset_token_hash: string | null;
    password_reset_token_expires_at: Date | null;
};

describe("Email change routes", () => {
    let passwordHash: string;
    let currentEmail: string;
    let newEmail: string;
    let session: Session;
    let createdIds: string[] = [];

    function uniqueEmail(prefix: string): string {
        return prefix + "-" + randomUUID() + "@splitly.test";
    }

    async function createUser(email: string): Promise<string> {
        const result = await pool.query<{ id: string }>(
            `INSERT INTO users (name, email, password_hash, email_isverified)
             VALUES ($1, $2, $3, TRUE)
             RETURNING id::text AS id`,
            ["Email change test user", email, passwordHash],
        );

        const id = result.rows[0].id;
        createdIds.push(id);
        return id;
    }

    // Seed real sessions to exercise authMiddleware without consuming
    // the application's unrelated login endpoint rate limit.
    async function createSession(userId: string): Promise<Session> {
        const refreshToken = generateRefreshToken();
        const result = await pool.query<{ id: string }>(
            `INSERT INTO auth_sessions (user_id, token_hash, expires_at)
             VALUES ($1, $2, NOW() + INTERVAL '1 hour')
             RETURNING id::text AS id`,
            [userId, hashRefreshToken(refreshToken)],
        );
        const sessionId = result.rows[0].id;
        return {
            userId,
            sessionId,
            refreshToken,
            accessToken: signAccessToken(userId, sessionId),
        };
    }

    async function readUser(userId = session.userId): Promise<UserState> {
        const result = await pool.query<UserState>(
            `SELECT email, pending_email, email_isverified,
                    email_verification_token_hash,
                    email_verification_token_expiresat,
                    password_hash, password_reset_token_hash,
                    password_reset_token_expires_at
             FROM users WHERE id = $1`,
            [userId],
        );
        expect(result.rowCount).toBe(1);
        return result.rows[0];
    }

    function requestChange(
        email = newEmail,
        currentPassword = PASSWORD,
        owner = session,
    ) {
        return request(app)
            .post(PATH)
            .set("Authorization", "Bearer " + owner.accessToken)
            .send({ newEmail: email, currentPassword });
    }

    function confirmChange(
        requestId: string,
        code = CODE,
        owner = session,
    ) {
        return request(app)
            .post(CONFIRM_PATH)
            .set("Authorization", "Bearer " + owner.accessToken)
            .send({ requestId, code });
    }

    function expectError(response: request.Response, status: number, code: string) {
        expect(response.status).toBe(status);
        expect(response.body).toMatchObject({
            success: false,
            error: { code },
        });
    }

    async function expectNoPendingChange(userId = session.userId) {
        const state = await readUser(userId);
        expect(state.pending_email).toBeNull();
        expect(state.email_verification_token_hash).toBeNull();
        expect(state.email_verification_token_expiresat).toBeNull();
    }

    // Prepare a correctly bound challenge without hitting the request
    // endpoint. Confirmation tests can therefore run independently.
    async function seedChallenge({
        owner = session,
        email = newEmail,
        expiresAt = new Date(Date.now() + EXPIRY_MS),
        useRegistrationHash = false,
    }: {
        owner?: Session;
        email?: string;
        expiresAt?: Date;
        useRegistrationHash?: boolean;
    } = {}) {
        const requestId = randomUUID();

        const hash = useRegistrationHash
            ? hashEmailVerificationCode(CODE, env.emailVerification.secret)
            : hashEmailChangeCode(
                CODE,
                {
                    userId: owner.userId,
                    sessionId: owner.sessionId,
                    requestId,
                    newEmail: email,
                },
                env.emailVerification.secret,
            );

        await pool.query(
            `UPDATE users
             SET pending_email = $1,
                 email_verification_token_hash = $2,
                 email_verification_token_expiresat = $3
             WHERE id = $4`,
            [email, hash, expiresAt, owner.userId],
        );

        return requestId;
    }

    beforeAll(async () => {
        // The existing integration setup independently verifies this too.
        const result = await pool.query<{ database: string }>(
            "SELECT current_database() AS database",
        );
        if (result.rows[0]?.database !== "splitly_test") {
            throw new Error("Email change tests require splitly_test.");
        }
        passwordHash = await bcrypt.hash(PASSWORD, 10);
    });

    beforeEach(async () => {
        vi.resetAllMocks();
        mail.sendVerificationEmail.mockResolvedValue(undefined);
        mail.sendPasswordResetEmail.mockResolvedValue(undefined);
        mail.sendEmailChangeVerificationEmail.mockResolvedValue(undefined);
        mail.sendEmailChangeNotification.mockResolvedValue(undefined);

        currentEmail = uniqueEmail("old");
        newEmail = uniqueEmail("new");
        session = await createSession(await createUser(currentEmail));
    });

    afterEach(async () => {
        if (createdIds.length > 0) {
            await pool.query(
                "DELETE FROM users WHERE id = ANY($1::bigint[])",
                [createdIds],
            );
            createdIds = [];
        }
    });

    afterAll(async () => {
        await pool.end();
    });

    describe("POST /api/v1/users/me/email-change", () => {
        it("requires authentication", async () => {
            const response = await request(app).post(PATH)
                .send({ newEmail, currentPassword: PASSWORD });
            expectError(response, 401, "UNAUTHORIZED");
            expect(mail.sendEmailChangeVerificationEmail).not.toHaveBeenCalled();
        });

        it("rejects invalid input", async () => {
            const response = await request(app).post(PATH)
                .set("Authorization", "Bearer " + session.accessToken)
                .send({ newEmail: "invalid", currentPassword: PASSWORD });
            expectError(response, 400, "VALIDATION_ERROR");
            await expectNoPendingChange();
        });

        it("rejects the wrong current password without changing the account", async () => {
            const response = await requestChange(newEmail, "wrong-password");
            expectError(response, 403, "INCORRECT_PASSWORD");
            await expectNoPendingChange();
            expect((await readUser()).email).toBe(currentEmail);
            expect(mail.sendEmailChangeVerificationEmail).not.toHaveBeenCalled();
        });

        it("rejects the current email after normalization", async () => {
            const response = await requestChange("  " + currentEmail.toUpperCase() + "  ");
            expectError(response, 409, "EMAIL_UNCHANGED");
            await expectNoPendingChange();
        });

        it("rejects an address already owned by another user", async () => {
            await createUser(newEmail);
            const response = await requestChange();
            expectError(response, 409, "EMAIL_UNAVAILABLE");
            await expectNoPendingChange();
            expect(mail.sendEmailChangeVerificationEmail).not.toHaveBeenCalled();
        });

        it("stores a protected pending challenge and sends the code without changing the active email", async () => {
            const startedAt = Date.now();
            const response = await requestChange("  " + newEmail.toUpperCase() + "  ");
            expect(response.status).toBe(202);
            expect(response.body).toMatchObject({
                success: true,
                data: {
                    requestId: expect.any(String),
                    expiresIn: expect.any(Number),
                },
            });
            expect(response.body.data.expiresIn).toBeGreaterThan(0);
            expect(response.body.data.expiresIn).toBeLessThanOrEqual(600);

            const requestId = response.body.data.requestId as string;
            expect(mail.sendEmailChangeVerificationEmail).toHaveBeenCalledTimes(1);
            expect(mail.sendEmailChangeVerificationEmail).toHaveBeenCalledWith(
                newEmail, expect.stringMatching(/^\d{6}$/),
            );
            const sentCode = mail.sendEmailChangeVerificationEmail.mock.calls[0][1] as string;
            expect(mail.sendEmailChangeNotification)
                .toHaveBeenCalledWith(currentEmail, "requested");

            const state = await readUser();
            expect(state.email).toBe(currentEmail);
            expect(state.email_isverified).toBe(true);
            expect(state.pending_email).toBe(newEmail);
            expect(state.email_verification_token_hash).toBe(
                hashEmailChangeCode(
                    sentCode,
                    {
                        userId: session.userId,
                        sessionId: session.sessionId,
                        requestId,
                        newEmail,
                    },
                    env.emailVerification.secret,
                ),
            );
            expect(state.email_verification_token_hash).not.toBe(sentCode);
            expect(state.email_verification_token_expiresat).toBeInstanceOf(Date);
            expect(state.email_verification_token_expiresat!.getTime())
                .toBeGreaterThan(startedAt);
            expect(state.email_verification_token_expiresat!.getTime())
                .toBeLessThanOrEqual(Date.now() + EXPIRY_MS);
            expect(response.body.data).not.toHaveProperty("code");
            expect(response.body.data).not.toHaveProperty("codeHash");
        });

        it("replaces the previous request and rejects its old confirmation", async () => {
            const first = await requestChange();
            expect(first.status).toBe(202);
            const oldId = first.body.data.requestId as string;
            const oldCode = mail.sendEmailChangeVerificationEmail.mock.calls[0][1] as string;
            const firstHash = (await readUser()).email_verification_token_hash;

            const replacementEmail = uniqueEmail("replacement");
            const second = await requestChange(replacementEmail);
            expect(second.status).toBe(202);
            expect(second.body.data.requestId).not.toBe(oldId);

            const replacement = await readUser();
            expect(replacement.pending_email).toBe(replacementEmail);
            expect(replacement.email_verification_token_hash).not.toBe(firstHash);

            const stale = await confirmChange(oldId, oldCode);
            expectError(stale, 400, "INVALID_EMAIL_CHANGE_CODE");
            expect((await readUser()).pending_email).toBe(replacementEmail);
        });

        it("clears the corresponding challenge if verification email delivery fails", async () => {
            mail.sendEmailChangeVerificationEmail.mockRejectedValueOnce(
                new Error("Mock mail failure"),
            );

            const response = await requestChange();
            expectError(response, 503, "EMAIL_DELIVERY_FAILED");
            await expectNoPendingChange();
            expect((await readUser()).email).toBe(currentEmail);
        });
    });

    describe("POST /api/v1/users/me/email-change/confirm", () => {
        it("requires authentication", async () => {
            const response = await request(app).post(CONFIRM_PATH)
                .send({ requestId: randomUUID(), code: CODE });
            expectError(response, 401, "UNAUTHORIZED");
        });

        it("rejects invalid confirmation input", async () => {
            const response = await confirmChange("invalid-id", "123");
            expectError(response, 400, "VALIDATION_ERROR");
        });

        it("rejects a missing pending challenge", async () => {
            const response = await confirmChange(randomUUID());
            expectError(response, 400, "INVALID_EMAIL_CHANGE_CODE");
        });

        it("rejects an incorrect code without consuming the pending challenge", async () => {
            const requestId = await seedChallenge();
            const response = await confirmChange(requestId, "123456");
            expectError(response, 400, "INVALID_EMAIL_CHANGE_CODE");
            const state = await readUser();
            expect(state.email).toBe(currentEmail);
            expect(state.pending_email).toBe(newEmail);
        });

        it("rejects an expired challenge", async () => {
            const requestId = await seedChallenge({
                expiresAt: new Date(Date.now() - 60_000),
            });
            const response = await confirmChange(requestId);
            expectError(response, 400, "INVALID_EMAIL_CHANGE_CODE");
            expect((await readUser()).email).toBe(currentEmail);
        });

        it("rejects a request ID that does not identify the current challenge", async () => {
            await seedChallenge();
            const response = await confirmChange(randomUUID());
            expectError(response, 400, "INVALID_EMAIL_CHANGE_CODE");
        });

        it("rejects the correct code from a different session belonging to the same user", async () => {
            const requestId = await seedChallenge();
            const otherSession = await createSession(session.userId);
            const response = await confirmChange(requestId, CODE, otherSession);
            expectError(response, 400, "INVALID_EMAIL_CHANGE_CODE");
            expect((await readUser()).email).toBe(currentEmail);
        });

        it("rejects confirmation by another authenticated user", async () => {
            const requestId = await seedChallenge();
            const other = await createSession(await createUser(uniqueEmail("other")));
            const response = await confirmChange(requestId, CODE, other);
            expectError(response, 400, "INVALID_EMAIL_CHANGE_CODE");
            expect((await readUser()).email).toBe(currentEmail);
        });

        it("rejects a registration verification hash in the email-change workflow", async () => {
            const requestId = await seedChallenge({ useRegistrationHash: true });
            const response = await confirmChange(requestId);
            expectError(response, 400, "INVALID_EMAIL_CHANGE_CODE");
            expect((await readUser()).email).toBe(currentEmail);
        });

        it("rechecks email uniqueness if another user claimed the pending address", async () => {
            const requestId = await seedChallenge();
            await createUser(newEmail);
            const response = await confirmChange(requestId);
            expectError(response, 409, "EMAIL_UNAVAILABLE");

            const state = await readUser();
            expect(state.email).toBe(currentEmail);
            expect(state.email_isverified).toBe(true);
            expect(mail.sendEmailChangeNotification).not.toHaveBeenCalled();
        });

        it("commits an end-to-end email change, consumes the code, clears reset state, and revokes all sessions", async () => {
            const otherSession = await createSession(session.userId);

            await pool.query(
                `UPDATE users
                 SET password_reset_token_hash = $1,
                     password_reset_token_expires_at = NOW() + INTERVAL '10 minutes'
                 WHERE id = $2`,
                [
                    hashEmailVerificationCode("654321", env.emailVerification.secret),
                    session.userId,
                ],
            );

            const started = await requestChange();
            expect(started.status).toBe(202);
            const requestId = started.body.data.requestId as string;
            const code = mail.sendEmailChangeVerificationEmail.mock.calls[0][1] as string;

            const response = await confirmChange(requestId, code);
            expect(response.status).toBe(204);
            expect(response.text).toBe("");
            expect(String(response.headers["set-cookie"]))
                .toContain("refreshToken=;");

            const state = await readUser();
            expect(state.email).toBe(newEmail);
            expect(state.email_isverified).toBe(true);
            expect(state.password_hash).toBe(passwordHash);
            expect(state.password_reset_token_hash).toBeNull();
            expect(state.password_reset_token_expires_at).toBeNull();
            await expectNoPendingChange();

            const sessions = await pool.query<{ revoked_at: Date | null }>(
                "SELECT revoked_at FROM auth_sessions WHERE user_id = $1",
                [session.userId],
            );
            expect(sessions.rows).toHaveLength(2);
            expect(sessions.rows.every((row) => row.revoked_at instanceof Date)).toBe(true);

            for (const oldSession of [session, otherSession]) {
                const me = await request(app).get("/api/v1/auth/me")
                    .set("Authorization", "Bearer " + oldSession.accessToken);
                expect(me.status).toBe(401);

                const refresh = await request(app).post("/api/v1/auth/refresh")
                    .set("Cookie", "refreshToken=" + oldSession.refreshToken);
                expect(refresh.status).toBe(401);
            }

            expect(mail.sendEmailChangeNotification)
                .toHaveBeenCalledWith(currentEmail, "completed");

            const oldLogin = await request(app).post("/api/v1/auth/login")
                .send({ identifier: currentEmail, password: PASSWORD });
            expect(oldLogin.status).toBe(401);

            const newLogin = await request(app).post("/api/v1/auth/login")
                .send({ identifier: newEmail, password: PASSWORD });
            expect(newLogin.status).toBe(200);
            expect(newLogin.body.data.user.email).toBe(newEmail);

            const replay = await request(app).post(CONFIRM_PATH)
                .set("Authorization", "Bearer " + newLogin.body.data.accessToken)
                .send({ requestId, code });
            expectError(replay, 400, "INVALID_EMAIL_CHANGE_CODE");
        });

        it("allows only one account to claim the same email concurrently", async () => {
            const secondEmail = uniqueEmail("second");
            const secondOwner = await createSession(await createUser(secondEmail));
            const firstId = await seedChallenge();
            const secondId = await seedChallenge({ owner: secondOwner });

            const results = await Promise.all([
                confirmChange(firstId),
                confirmChange(secondId, CODE, secondOwner),
            ]);

            expect(results.map((result) => result.status).sort((a, b) => a - b))
                .toEqual([204, 409]);

            const firstState = await readUser();
            const secondState = await readUser(secondOwner.userId);
            expect([firstState.email, secondState.email].filter((email) => email === newEmail))
                .toHaveLength(1);

            if (results[0].status === 204) {
                expect(firstState.email).toBe(newEmail);
                expect(secondState.email).toBe(secondEmail);
                expectError(results[1], 409, "EMAIL_UNAVAILABLE");
            } else {
                expect(firstState.email).toBe(currentEmail);
                expect(secondState.email).toBe(newEmail);
                expectError(results[0], 409, "EMAIL_UNAVAILABLE");
            }
        });
    });
});

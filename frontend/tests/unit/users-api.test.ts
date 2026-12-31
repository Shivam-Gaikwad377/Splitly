import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthUser } from "../../src/features/auth/auth-api";
import { confirmPhoneChange, requestPhoneChange, confirmEmailChange, deleteMyAccount, getMyProfile, requestEmailChange, updateMyProfile } from "../../src/features/users/users-api";

const api = vi.hoisted(() => ({
    get: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
    post: vi.fn(),
}));

vi.mock("@/lib/api-client", () => ({ apiClient: api }));

const token = "test-access-token";
const config = { headers: { Authorization: `Bearer ${token}` } };
const user: AuthUser = {
    id: "1",
    name: "Updated Name",
    email: "profile@example.com",
    phone: "+12025550124",
    emailVerified: true,
};

beforeEach(() => {
    vi.resetAllMocks();
});

describe("users API", () => {
    it("retrieves the current user's profile", async () => {
        api.get.mockResolvedValue({ data: { data: { user } } });
        await expect(getMyProfile(token)).resolves.toEqual(user);
        expect(api.get).toHaveBeenCalledExactlyOnceWith("/auth/me", config);
    });

    it("sends only the changed name and returns the updated user", async () => {
        api.patch.mockResolvedValue({ data: { data: { user } } });
        await expect(updateMyProfile(token, { name: user.name })).resolves.toEqual(user);
        expect(api.patch).toHaveBeenCalledExactlyOnceWith("/users/me", { name: user.name }, config);
    });

    it("rejects an empty update before making an API call", async () => {
        await expect(updateMyProfile(token, {})).rejects.toThrow("At least one profile field must be provided.");
        expect(api.patch).not.toHaveBeenCalled();
    });

    it("propagates a failed update so the UI can display the error", async () => {
        const conflict = new Error("Update failed");
        api.patch.mockRejectedValue(conflict);
        await expect(updateMyProfile(token, { name: user.name })).rejects.toBe(conflict);
    });

    it("deletes the account using the authenticated user's endpoint", async () => {
        api.delete.mockResolvedValue({ status: 204 });
        await expect(deleteMyAccount(token)).resolves.toBeUndefined();
        expect(api.delete).toHaveBeenCalledExactlyOnceWith("/users/me", config);
    });

    it("propagates a failed account deletion", async () => {
        const error = new Error("Deletion failed");
        api.delete.mockRejectedValue(error);
        await expect(deleteMyAccount(token)).rejects.toBe(error);
    });
});

describe("email change API", () => {
    const requestId = "d9e72963-8726-4e06-a9ab-01864b6a50ac";

    it("posts the exact normalized request body and returns the challenge", async () => {
        const challenge = { requestId, expiresIn: 598 };
        api.post.mockResolvedValue({ status: 202, data: { success: true, data: challenge } });
        await expect(requestEmailChange(token, {
            newEmail: "new@example.com",
            currentPassword: "  Case Sensitive  ",
        })).resolves.toEqual(challenge);
        expect(api.post).toHaveBeenCalledExactlyOnceWith("/users/me/email-change", {
            newEmail: "new@example.com",
            currentPassword: "  Case Sensitive  ",
        }, config);
    });

    it("confirms with a string code and does not read a 204 response body", async () => {
        api.post.mockResolvedValue({
            status: 204,
            get data() { throw new Error("204 has no body"); },
        });
        await expect(confirmEmailChange(token, { requestId, code: "012345" })).resolves.toBeUndefined();
        expect(api.post).toHaveBeenCalledExactlyOnceWith("/users/me/email-change/confirm", {
            requestId, code: "012345",
        }, config);
    });

    it("propagates a failed request without retrying", async () => {
        const error = new Error("Request failed");
        api.post.mockRejectedValue(error);
        await expect(requestEmailChange(token, {
            newEmail: "new@example.com", currentPassword: "password",
        })).rejects.toBe(error);
        expect(api.post).toHaveBeenCalledTimes(1);
    });

    it("propagates a failed confirmation without retrying", async () => {
        const error = new Error("Confirmation failed");
        api.post.mockRejectedValue(error);
        await expect(confirmEmailChange(token, { requestId, code: "012345" })).rejects.toBe(error);
        expect(api.post).toHaveBeenCalledTimes(1);
    });
});

describe("phone change API", () => {
    const requestId = "d9e72963-8726-4e06-a9ab-01864b6a50ac";

    it("posts the exact normalized request body and returns the challenge", async () => {
        const challenge = { requestId, expiresIn: 598 };
        api.post.mockResolvedValue({ status: 202, data: { success: true, data: challenge } });
        await expect(requestPhoneChange(token, {
            newPhone: null,
            currentPassword: "  Case Sensitive  ",
        })).resolves.toEqual(challenge);
        expect(api.post).toHaveBeenCalledExactlyOnceWith("/users/me/phone-change", {
            newPhone: null,
            currentPassword: "  Case Sensitive  ",
        }, config);
    });

    it("confirms with a string code and does not read a 204 response body", async () => {
        api.post.mockResolvedValue({
            status: 204,
            get data() { throw new Error("204 has no body"); },
        });
        await expect(confirmPhoneChange(token, { requestId, code: "012345" })).resolves.toBeUndefined();
        expect(api.post).toHaveBeenCalledExactlyOnceWith("/users/me/phone-change/confirm", {
            requestId, code: "012345",
        }, config);
    });

    it("propagates a failed request without retrying", async () => {
        const error = new Error("Request failed");
        api.post.mockRejectedValue(error);
        await expect(requestPhoneChange(token, {
            newPhone: null, currentPassword: "password",
        })).rejects.toBe(error);
        expect(api.post).toHaveBeenCalledTimes(1);
    });

    it("propagates a failed confirmation without retrying", async () => {
        const error = new Error("Confirmation failed");
        api.post.mockRejectedValue(error);
        await expect(confirmPhoneChange(token, { requestId, code: "012345" })).rejects.toBe(error);
        expect(api.post).toHaveBeenCalledTimes(1);
    });
});

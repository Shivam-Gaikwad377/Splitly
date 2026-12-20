import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthUser } from "../../src/features/auth/auth-api";
import { deleteMyAccount, getMyProfile, updateMyProfile } from "../../src/features/users/users-api";

const api = vi.hoisted(() => ({
    get: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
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

    it("sends null to clear the phone", async () => {
        const updatedUser = { ...user, phone: null };
        api.patch.mockResolvedValue({ data: { data: { user: updatedUser } } });
        await expect(updateMyProfile(token, { phone: null })).resolves.toEqual(updatedUser);
        expect(api.patch).toHaveBeenCalledExactlyOnceWith("/users/me", { phone: null }, config);
    });

    it("rejects an empty update before making an API call", async () => {
        await expect(updateMyProfile(token, {})).rejects.toThrow("At least one profile field must be provided.");
        expect(api.patch).not.toHaveBeenCalled();
    });

    it("propagates a failed update so the UI can display the error", async () => {
        const conflict = new Error("Phone already in use");
        api.patch.mockRejectedValue(conflict);
        await expect(updateMyProfile(token, { phone: user.phone })).rejects.toBe(conflict);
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

import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AuthUser } from "../../src/features/auth/auth-api";
import type { AuthContextValue } from "../../src/providers/auth-context";
import { useAuth } from "../../src/hooks/use-auth";
import { ProfilePage } from "../../src/features/users/pages/profile-page";

vi.mock("@/hooks/use-auth", () => ({ useAuth: vi.fn() }));
vi.mock("react-router", () => ({ useNavigate: () => vi.fn() }));

const api = vi.hoisted(() => ({
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
}));
vi.mock("@/lib/api-client", () => ({ apiClient: api }));

const user: AuthUser = {
    id: "user-1",
    name: "Shivam Gaikwad",
    email: "profile@example.com",
    phone: "+12025550124",
    emailVerified: true,
};

function renderProfile(account: AuthUser | null, token = account ? "test-token" : null) {
    const auth: AuthContextValue = {
        user: account,
        accessToken: token,
        isAuthenticated: account !== null && token !== null,
        isInitializing: false,
        signIn: vi.fn(),
        signOut: vi.fn(),
        updateUser: vi.fn(),
        clearSession: vi.fn(),
        getSessionGeneration: () => 1,
    };
    vi.mocked(useAuth).mockReturnValue(auth);
    return renderToStaticMarkup(<ProfilePage />);
}

beforeEach(() => {
    vi.clearAllMocks();
});

describe("initial profile page", () => {
    it("shows the account overview with read-only fields and contextual actions", () => {
        const html = renderProfile(user);
        expect(html).toContain("My profile");
        expect(html).toContain("Personal information");
        expect(html).toContain("Shivam Gaikwad");
        expect(html).toContain(">SG<");
        expect(html).toContain("profile@example.com");
        expect(html).toContain("+12025550124");
        expect(html).toContain("Email verified");
        expect(html).toContain("Unverified login number");
        expect(html).toContain("Edit name");
        expect(html).toContain("Change email");
        expect(html).toContain("Manage phone");
        expect(html).not.toContain("<form");
        expect(api.get).not.toHaveBeenCalled();
        expect(api.post).not.toHaveBeenCalled();
        expect(api.patch).not.toHaveBeenCalled();
        expect(api.delete).not.toHaveBeenCalled();
    });

    it("offers an add action rather than a manage action when the phone is absent", () => {
        const html = renderProfile({ ...user, phone: null });
        expect(html).toContain("No phone number added");
        expect(html).toContain("Add phone number");
        expect(html).not.toContain("Manage phone");
        expect(html).not.toContain("Unverified login number");
    });

    it("explains the verified email requirement without offering sensitive edits", () => {
        const html = renderProfile({ ...user, emailVerified: false });
        expect(html).toContain("Email not verified");
        expect(html).toContain("Verify your current email before changing it.");
        expect(html).toContain("Verify your current email before changing your phone.");
        expect(html).toContain("Edit name");
        expect(html).not.toContain("Change email");
        expect(html).not.toContain("Manage phone");
        expect(html).not.toContain("Add phone number");
    });

    it("does not render private information without an authenticated account", () => {
        expect(renderProfile(null)).toBe("");
        expect(renderProfile(user, null)).toBe("");
    });
});

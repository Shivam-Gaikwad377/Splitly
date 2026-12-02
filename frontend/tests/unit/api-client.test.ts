import {
    AxiosError,
    AxiosHeaders,
    type AxiosAdapter,
    type InternalAxiosRequestConfig,
} from "axios";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiClient, registerAuthSessionHandlers } from "../../src/lib/api-client";

function unauthorized(config: InternalAxiosRequestConfig): AxiosError {
    return new AxiosError("Unauthorized", "ERR_BAD_REQUEST", config, undefined, {
        config,
        status: 401,
        statusText: "Unauthorized",
        headers: new AxiosHeaders(),
        data: {},
    });
}

function saveProfile(adapter: AxiosAdapter) {
    return apiClient.patch("/users/me", { name: "Updated name" }, {
        adapter,
        headers: { Authorization: "Bearer token-a" },
    });
}

describe("authenticated request retry", () => {
    let unregister: (() => void) | undefined;

    afterEach(() => {
        unregister?.();
        unregister = undefined;
    });

    it("refreshes once and retries with the new token for the same login", async () => {
        const refreshAccessToken = vi.fn().mockResolvedValue("token-a-renewed");
        const clearSession = vi.fn();
        const handlers = {
            getAccessToken: () => "token-a",
            getSessionGeneration: () => 1,
            refreshAccessToken,
            clearSession,
        };
        unregister = registerAuthSessionHandlers(handlers);

        const adapter = vi.fn<AxiosAdapter>()
            .mockImplementationOnce(async (config) => {
                throw unauthorized(config);
            })
            .mockImplementationOnce(async (config) => ({
                config,
                status: 200,
                statusText: "OK",
                headers: new AxiosHeaders(),
                data: {},
            }));

        const response = await saveProfile(adapter);

        expect(response.status).toBe(200);
        expect(refreshAccessToken).toHaveBeenCalledTimes(1);
        expect(adapter).toHaveBeenCalledTimes(2);
        const [retry] = adapter.mock.calls[1];
        expect(retry.headers.get("Authorization")).toBe("Bearer token-a-renewed");
        expect(clearSession).not.toHaveBeenCalled();
    });

    it("rejects a previous login's request without retrying or clearing the current login", async () => {
        let token = "token-a";
        let generation = 1;
        const refreshAccessToken = vi.fn().mockResolvedValue("token-b-renewed");
        const clearSession = vi.fn();
        const handlers = {
            getAccessToken: () => token,
            getSessionGeneration: () => generation,
            refreshAccessToken,
            clearSession,
        };
        unregister = registerAuthSessionHandlers(handlers);

        const adapter = vi.fn<AxiosAdapter>()
            .mockImplementationOnce(async (config) => {
                expect(config.headers.get("Authorization")).toBe("Bearer token-a");

                // A's request has left the client. B signs in before A's 401 arrives.
                token = "token-b";
                generation += 1;
                throw unauthorized(config);
            })
            .mockImplementationOnce(async (config) => ({
                config,
                status: 200,
                statusText: "OK",
                headers: new AxiosHeaders(),
                data: {},
            }));

        await expect(saveProfile(adapter)).rejects.toThrow();
        expect(adapter).toHaveBeenCalledTimes(1);
        expect(refreshAccessToken).not.toHaveBeenCalled();
        expect(clearSession).not.toHaveBeenCalled();
    });
    it.each(["succeeds", "fails"] as const)(
        "preserves the new login when the previous login's pending refresh %s",
        async (outcome) => {
            let generation = 1;
            let token = "token-a";

            const refreshStarted = Promise.withResolvers<void>();
            const pendingRefresh = Promise.withResolvers<string>();
            const clearSession = vi.fn();

            unregister = registerAuthSessionHandlers({
                getAccessToken: () => token,
                getSessionGeneration: () => generation,
                refreshAccessToken: () => {
                    refreshStarted.resolve();
                    return pendingRefresh.promise;
                },
                clearSession,
            });

            const adapter = vi.fn<AxiosAdapter>(async (config) => {
                throw unauthorized(config);
            });

            const request = saveProfile(adapter);
            await refreshStarted.promise;

            // B signs in while A's refresh is still pending.
            generation += 1;
            token = "token-b";

            if (outcome === "succeeds") {
                pendingRefresh.resolve("token-a-renewed");
            } else {
                pendingRefresh.reject(new Error("Refresh failed"));
            }

            await expect(request).rejects.toThrow();
            expect(adapter).toHaveBeenCalledTimes(1);
            expect(clearSession).not.toHaveBeenCalled();
        },
    );
});
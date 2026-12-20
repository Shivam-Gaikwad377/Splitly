
import {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
    type ReactNode,
} from "react";

import {
    getCurrentUser,
    login,
    refreshAccessToken as requestNewAccessToken,
    type AuthUser,
    type LoginCredentials,
    logout,
} from "@/features/auth/auth-api";

import {
    registerAuthSessionHandlers,
} from "@/lib/api-client";

import {
    AuthContext,
    type AuthContextValue,
} from "./auth-context";

export function AuthProvider({
    children,
}: {
    children: ReactNode;
}) {
    const [isInitializing, setIsInitializing] = useState(true);
    const [accessToken, setAccessToken] = useState<string | null>(null);
    const [user, setUser] = useState<AuthUser | null>(null);
    const sessionGenerationRef = useRef(0) // generation number to check whether the login change too even if the token changed   
    // Keep the current token available to asynchronous handlers without waiting for another React render.
    const accessTokenRef = useRef<string | null>(null);

    const getSessionGeneration = useCallback(() => sessionGenerationRef.current, []);

    const storeAccessToken = useCallback(
        (token: string | null) => {
            accessTokenRef.current = token;
            setAccessToken(token);
        },
        [],
    );

    const clearSession = useCallback(() => {
        sessionGenerationRef.current += 1
        storeAccessToken(null);
        setUser(null);
        setIsInitializing(false);
    }, [storeAccessToken]);

    const updateUser = useCallback((updatedUser: AuthUser) => {
        setUser((currentUser) => {
            // Prevent a stale response from replacing another
            // authenticated user's information.
            if (
                currentUser === null ||
                currentUser.id !== updatedUser.id
            ) {
                return currentUser;
            }

            return updatedUser;
        });
    }, []);

    const signIn = useCallback(
        async (credentials: LoginCredentials): Promise<void> => {
            const result = await login(credentials);
            sessionGenerationRef.current += 1
            storeAccessToken(result.accessToken);
            setUser(result.user);
            setIsInitializing(false);
        },
        [storeAccessToken],
    );

    const signOut = useCallback(async (): Promise<void> => {
        const currentToken = accessTokenRef.current;

        if (currentToken === null) {
            clearSession();
            return;
        }

        // Revoke the server-side session first.
        // Preserve local state if logout fails.
        await logout(currentToken);

        clearSession();
    }, [clearSession]);

    useEffect(() => {
        let cancelled = false;

        // Register the automatic refresh mechanism before
        // restoring the session.
        const unregisterAuthHandlers =
            registerAuthSessionHandlers({
                getAccessToken: () => accessTokenRef.current,
                getSessionGeneration,
                refreshAccessToken: async () => {
                    const generation = sessionGenerationRef.current;
                    const newToken = await requestNewAccessToken();

                    if (cancelled || generation !== sessionGenerationRef.current) {
                        throw new Error("The login changed while refreshing the session.");
                    }

                    storeAccessToken(newToken);
                    return newToken;
                },

                clearSession: () => {
                    if (!cancelled) {
                        clearSession();
                    }
                },
            });

        async function restoreSession(): Promise<void> {
            try {
                const token = await requestNewAccessToken();

                if (cancelled) return;

                storeAccessToken(token);

                const currentUser = await getCurrentUser(token);

                if (cancelled) return;

                setUser(currentUser);
            } catch {
                if (!cancelled) {
                    clearSession();
                }
            } finally {
                if (!cancelled) {
                    setIsInitializing(false);
                }
            }
        }

        void restoreSession();

        return () => {
            cancelled = true;
            unregisterAuthHandlers();
        };
    }, [clearSession, getSessionGeneration, storeAccessToken]);

    const value = useMemo<AuthContextValue>(
        () => ({
            accessToken,
            user,
            isAuthenticated:
                accessToken !== null && user !== null,
            isInitializing,
            signIn,
            signOut,
            updateUser,
            clearSession,
            getSessionGeneration,
        }),
        [
            accessToken,
            user,
            isInitializing,
            signIn,
            signOut,
            updateUser,
            clearSession,
            getSessionGeneration,
        ],
    );

    return (
        <AuthContext.Provider value={value}>
            {children}
        </AuthContext.Provider>
    );
}

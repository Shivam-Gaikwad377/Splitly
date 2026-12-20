
import { createContext } from "react";

import type {
    AuthUser,
    LoginCredentials,
} from "@/features/auth/auth-api";

export interface AuthContextValue {
    accessToken: string | null;
    user: AuthUser | null;
    isAuthenticated: boolean;
    isInitializing: boolean;

    signIn: (credentials: LoginCredentials) => Promise<void>;
    signOut: () => Promise<void>;
    //synchronize the auth state after successful update
    updateUser: (user: AuthUser) => void;

    //clear the session without calling the logout endpoint 
    clearSession: () => void;
    getSessionGeneration: () => number;
}

export const AuthContext =
    createContext<AuthContextValue | null>(null);

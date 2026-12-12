import { createContext, useContext } from "react";
import type { UserProfile } from "../hooks/useUserProfile";
import type { AuthState } from "./authTypes";

export interface AuthContextType {
    state: AuthState;
    walletAddress: string | null;
    profile: UserProfile | null;
    isAdmin: boolean;
}

// Keep context identity outside the hot-reloaded provider component module.
export const AuthContext = createContext<AuthContextType | null>(null);

export const useAuth = () => {
    const ctx = useContext(AuthContext);
    if (!ctx) throw new Error("useAuth must be used within AuthProvider");
    return ctx;
};
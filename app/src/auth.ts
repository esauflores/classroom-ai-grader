import { create } from "zustand";

interface AuthState {
  email: string | null;
  token: string | null;
  setAuth: (email: string, token: string) => void;
  logout: () => void;
  isAuthenticated: () => boolean;
}

export const useAuth = create<AuthState>((set, get) => ({
  email: localStorage.getItem("cg_email"),
  token: localStorage.getItem("cg_token"),
  setAuth: (email, token) => {
    localStorage.setItem("cg_email", email);
    localStorage.setItem("cg_token", token);
    set({ email, token });
  },
  logout: () => {
    localStorage.removeItem("cg_email");
    localStorage.removeItem("cg_token");
    set({ email: null, token: null });
  },
  isAuthenticated: () => !!get().email && !!get().token,
}));

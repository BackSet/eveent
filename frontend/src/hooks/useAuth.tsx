import { createContext, useContext, useState, useEffect, useCallback, useMemo, type ReactNode } from "react";
import api from "@/services/api";
import { safeJsonParse, logError } from "@/lib/utils";

interface User {
  id: number;
  nombre: string;
  email: string;
  roles: string[];
  permissions: string[];
  username?: string;
  numeroCamiseta?: number;
  /** "MM-dd"; null si no lo ha puesto. */
  cumpleanos?: string | null;
  fechaFinSuspension?: string | null;
  motivoSuspension?: string | null;
  autoAceptacionModo?: string;
  autoAceptacionResumen?: string;
  autoAceptacionActiva?: boolean;
  /** False si la cuenta se creó con Google y falta elegir usuario y dorsal. */
  perfilCompleto?: boolean;
  tienePassword?: boolean;
  googleVinculado?: boolean;
}

export interface CompleteProfileData {
  username: string;
  numeroCamiseta: number;
  posicionIds: number[];
}

interface AuthState {
  token: string | null;
  user: User | null;
  isAuthenticated: boolean;
}

interface AuthContextType extends AuthState {
  login: (email: string, password: string) => Promise<void>;
  loginWithGoogle: (credential: string) => Promise<User>;
  completeProfile: (data: CompleteProfileData) => Promise<void>;
  register: (
    nombre: string,
    email: string,
    password: string,
    username: string,
    numeroCamiseta: number,
    posicionIds?: number[],
    registerAsOrganizador?: boolean
  ) => Promise<void>;
  logout: () => void;
  hasRole: (role: string) => boolean;
  hasPermission: (permission: string) => boolean;
  isLoading: boolean;
  updateUser: (userData: Partial<User>) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

/** Lee la sesión guardada y descarta un JWT ya caducado para no mostrar pantallas que fallarán con 401. */
function readStoredSession(): AuthState {
  const token = localStorage.getItem("token");
  if (token && isJwtExpired(token)) {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    return { token: null, user: null, isAuthenticated: false };
  }
  return {
    token,
    user: safeJsonParse<User | null>(localStorage.getItem("user"), null),
    isAuthenticated: !!token,
  };
}

function isJwtExpired(token: string): boolean {
  try {
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return typeof payload.exp === "number" && payload.exp * 1000 <= Date.now();
  } catch {
    return false;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [authState, setAuthState] = useState<AuthState>(readStoredSession);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    api.setToken(authState.token || null);
  }, [authState.token]);

  const persistSession = useCallback((data: User & { token: string }) => {
    localStorage.setItem("token", data.token);
    localStorage.setItem("user", JSON.stringify(data));
    api.setToken(data.token);
    setAuthState({ token: data.token, user: data, isAuthenticated: true });
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    setIsLoading(true);
    try {
      const { data } = await api.post("/api/auth/login", { email: email.trim(), password });
      persistSession(data);
    } finally {
      setIsLoading(false);
    }
  }, [persistSession]);

  const loginWithGoogle = useCallback(async (credential: string) => {
    setIsLoading(true);
    try {
      const { data } = await api.post("/api/auth/google", { credential });
      persistSession(data);
      return data as User;
    } finally {
      setIsLoading(false);
    }
  }, [persistSession]);

  const completeProfile = useCallback(async (payload: CompleteProfileData) => {
    setIsLoading(true);
    try {
      const { data } = await api.post("/api/usuarios/me/completar-perfil", payload);
      persistSession(data);
    } finally {
      setIsLoading(false);
    }
  }, [persistSession]);

  const register = useCallback(async (
    nombre: string,
    email: string,
    password: string,
    username: string,
    numeroCamiseta: number,
    posicionIds?: number[],
    registerAsOrganizador = false
  ) => {
    setIsLoading(true);
    try {
      const { data } = await api.post("/api/auth/register", {
        nombre,
        email: email.trim(),
        password,
        username: username.trim(),
        numeroCamiseta,
        posicionIds: registerAsOrganizador ? [] : posicionIds,
        registerAsOrganizador,
      });
      persistSession(data);
    } finally {
      setIsLoading(false);
    }
  }, [persistSession]);

  const logout = useCallback(() => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    setAuthState({ token: null, user: null, isAuthenticated: false });
  }, []);

  const updateUser = useCallback((userData: Partial<User>) => {
    setAuthState(prev => {
      if (!prev.user) return prev;
      const updated = { ...prev.user, ...userData };
      localStorage.setItem("user", JSON.stringify(updated));
      return { ...prev, user: updated };
    });
  }, []);

  const hasRole = useCallback((role: string) => {
    return authState.user?.roles?.some(r => r.toLowerCase() === role.toLowerCase()) || false;
  }, [authState.user]);

  const hasPermission = useCallback((permission: string) => {
    if (authState.user?.roles?.some(r => r.toLowerCase() === "superadmin")) return true;
    return authState.user?.permissions?.some(p => p.toLowerCase() === permission.toLowerCase()) || false;
  }, [authState.user]);

  useEffect(() => {
    if (authState.isAuthenticated && authState.token) {
      api.get("/api/usuarios/me")
        .then(({ data }) => {
          setAuthState(prev => {
            if (!prev.user) return prev;
            const updated = { ...prev.user, ...data };
            localStorage.setItem("user", JSON.stringify(updated));
            return { ...prev, user: updated };
          });
        })
        .catch(err => {
          if (err?.response?.status === 401) {
            logout();
          } else {
            logError("Error al sincronizar el perfil del usuario:", err);
          }
        });
    }
  }, [authState.token, authState.isAuthenticated, logout]);

  const contextValue = useMemo(() => ({
    ...authState,
    login,
    loginWithGoogle,
    completeProfile,
    register,
    logout,
    hasRole,
    hasPermission,
    isLoading,
    updateUser,
  }), [authState, login, loginWithGoogle, completeProfile, register, logout, hasRole, hasPermission, isLoading, updateUser]);

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}

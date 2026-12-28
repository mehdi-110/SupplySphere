// Auth state for the buyer site: the logged-in user, their JWT and
// their approval status. Registration always creates a buyer whose
// account is "pending" until a supplier approves it; wholesale prices
// and ordering stay locked until status is "approved".
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import api, { apiErrorMessage } from "../api/client";

const AuthContext = createContext(null);

const TOKEN_KEY = "supplysphere_token";
const USER_KEY = "supplysphere_user";

// localStorage can throw in storage-blocked WebViews and private
// modes: every access is guarded so auth can never blank the page.
function safeGet(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Session still works in memory; it just does not persist.
  }
}

function safeRemove(key) {
  try {
    localStorage.removeItem(key);
  } catch {
    // Ignore.
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const raw = safeGet(USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(true);

  const saveSession = useCallback((nextUser, token) => {
    setUser(nextUser);
    if (token) {
      safeSet(TOKEN_KEY, token);
    }
    safeSet(USER_KEY, JSON.stringify(nextUser));
  }, []);

  const clearSession = useCallback(() => {
    setUser(null);
    safeRemove(TOKEN_KEY);
    safeRemove(USER_KEY);
  }, []);

  // On load, validate the stored token against GET /api/auth/me.
  useEffect(() => {
    const token = safeGet(TOKEN_KEY);
    if (!token) {
      setLoading(false);
      return;
    }
    api
      .get("/auth/me")
      .then((res) => setUser(res.data.user))
      .catch(() => clearSession())
      .finally(() => setLoading(false));

    const onUnauthorized = () => setUser(null);
    window.addEventListener("supplysphere:unauthorized", onUnauthorized);
    return () =>
      window.removeEventListener("supplysphere:unauthorized", onUnauthorized);
  }, [clearSession]);

  async function login(email, password) {
    try {
      const res = await api.post("/auth/login", { email, password });
      saveSession(res.data.user, res.data.token);
      return { ok: true, user: res.data.user };
    } catch (err) {
      return { ok: false, error: apiErrorMessage(err, "Login failed") };
    }
  }

  async function register(form) {
    try {
      const res = await api.post("/auth/register", form);
      // The API returns a token for the new account, but the account
      // is pending approval, so the buyer cannot order yet.
      saveSession(res.data.user, res.data.token);
      return { ok: true, message: res.data.message };
    } catch (err) {
      return { ok: false, error: apiErrorMessage(err, "Registration failed") };
    }
  }

  // Supplier application: same shape as buyer registration, but the
  // server creates a supplier account with status "pending". The
  // admin approves it before any supplier route works.
  async function registerSupplier(form) {
    try {
      const res = await api.post("/auth/register-supplier", form);
      saveSession(res.data.user, res.data.token);
      return { ok: true, message: res.data.message };
    } catch (err) {
      return {
        ok: false,
        error: apiErrorMessage(err, "Supplier application failed"),
      };
    }
  }

  // Google Sign-In: send the Google ID token to the server, which
  // verifies it with Google. `extra` carries businessName and
  // businessType when a new business account must be created; the
  // server answers with code NEEDS_BUSINESS_DETAILS when they are
  // missing, and the page then collects them and retries.
  async function googleLogin(idToken, extra) {
    try {
      const res = await api.post("/auth/google", {
        idToken,
        ...(extra || {}),
      });
      saveSession(res.data.user, res.data.token);
      return { ok: true, message: res.data.message, user: res.data.user };
    } catch (err) {
      const code =
        err && err.response && err.response.data
          ? err.response.data.code
          : undefined;
      return {
        ok: false,
        error: apiErrorMessage(err, "Google sign-in failed"),
        code,
      };
    }
  }

  async function sendOtp(email, purpose) {
    try {
      const res = await api.post("/auth/send-otp", { email, purpose });
      return { ok: true, message: res.data.message };
    } catch (err) {
      return {
        ok: false,
        error: apiErrorMessage(err, "Failed to send code"),
        status: err && err.response ? err.response.status : undefined,
        retryAfterSeconds:
          err && err.response && err.response.data
            ? err.response.data.retryAfterSeconds
            : undefined,
      };
    }
  }

  async function verifyOtp(email, code, purpose) {
    try {
      const res = await api.post("/auth/verify-otp", { email, code, purpose });
      return { ok: true, message: res.data.message };
    } catch (err) {
      return { ok: false, error: apiErrorMessage(err, "Failed to verify code") };
    }
  }

  async function resetPassword(email, code, newPassword) {
    try {
      const res = await api.post("/auth/reset-password", {
        email,
        code,
        newPassword,
      });
      return { ok: true, message: res.data.message };
    } catch (err) {
      return {
        ok: false,
        error: apiErrorMessage(err, "Failed to reset password"),
      };
    }
  }

  function updateUser(nextUser) {
    saveSession(nextUser);
  }

  function logout() {
    clearSession();
  }

  const value = {
    user,
    loading,
    isLoggedIn: Boolean(user),
    isApprovedBuyer:
      Boolean(user) && user.role === "buyer" && user.status === "approved",
    isSupplier: Boolean(user) && user.role === "supplier",
    isApprovedSupplier:
      Boolean(user) &&
      user.role === "supplier" &&
      user.status === "approved",
    isAdmin: Boolean(user) && user.role === "admin",
    login,
    register,
    registerSupplier,
    googleLogin,
    sendOtp,
    verifyOtp,
    resetPassword,
    updateUser,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}

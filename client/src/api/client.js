// API client for the SupplySphere backend.
// Base URL comes from VITE_API_URL (see client/.env.example). The JWT
// is stored in localStorage after login and attached as a Bearer token.
// A 401 response clears the stored session; pages then show the login
// screen instead of failing silently.
import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:5000/api",
  headers: { "Content-Type": "application/json" },
  // A hung request must never leave a page on "Loading..." forever:
  // 30 seconds, then the caller gets an error it can handle. (15s was
  // too tight on slow connections: register showed "Network Error"
  // while the server was answering fine in ~1s.)
  timeout: 30000,
});

function safeStorageGet(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeStorageRemove(key) {
  try {
    localStorage.removeItem(key);
  } catch {
    // Ignore storage errors.
  }
}

api.interceptors.request.use((config) => {
  const token = safeStorageGet("supplysphere_token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    // One automatic retry when the request never reached the server
    // (no response at all: dropped connection, brief network blip).
    // Only for safe-to-repeat calls: reads, and auth steps where the
    // server guards duplicates itself (existing email -> 409, OTP
    // resend -> 429). Orders/payments are never retried blindly.
    const config = error && error.config;
    const url = (config && config.url) || "";
    const retryable =
      !error.response &&
      config &&
      !config.__ssRetried &&
      (config.method === "get" || url.startsWith("/auth/"));
    if (retryable) {
      config.__ssRetried = true;
      await new Promise((resolve) => setTimeout(resolve, 1200));
      return api(config);
    }
    if (error.response && error.response.status === 401) {
      safeStorageRemove("supplysphere_token");
      safeStorageRemove("supplysphere_user");
      window.dispatchEvent(new Event("supplysphere:unauthorized"));
    }
    return Promise.reject(error);
  }
);

// Read the message the API sends (err.message on the server), falling
// back to a generic message so the UI never shows an empty error.
export function apiErrorMessage(error, fallback) {
  if (error && error.response && error.response.data) {
    if (typeof error.response.data.error === "string") {
      return error.response.data.error;
    }
    if (typeof error.response.data.message === "string") {
      return error.response.data.message;
    }
  }
  if (error && !error.response) {
    // No response reached the browser: say what to do, not the raw
    // axios "Network Error" / timeout text.
    return "Could not reach SupplySphere. Check your internet connection and try again.";
  }
  if (error && error.message) {
    return error.message;
  }
  return fallback || "Something went wrong. Please try again.";
}

export default api;

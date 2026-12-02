// "Continue with Google" button, built on Google Identity Services (GIS).
//
// No extra npm package is used: the GIS script is loaded from Google
// (https://accounts.google.com/gsi/client) and renders Google's own
// button. The button returns a short-lived ID token (JWT) signed by
// Google; the frontend sends ONLY that token to POST /api/auth/google.
// The server verifies the token with Google before trusting anything
// in it — the email and name are never taken from client input.
//
// Setup: set VITE_GOOGLE_CLIENT_ID in client/.env to the same OAuth
// client ID as GOOGLE_CLIENT_ID on the server (see docs/GOOGLE_AUTH.md).
// When the client ID is not set, this component renders nothing, so the
// pages work exactly as before without Google Sign-In.
import { useEffect, useRef, useState } from "react";

const GIS_SCRIPT_URL = "https://accounts.google.com/gsi/client";
const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || "";

let scriptPromise = null;

function loadGisScript() {
  if (window.google && window.google.accounts) {
    return Promise.resolve();
  }
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = GIS_SCRIPT_URL;
      script.async = true;
      script.defer = true;
      script.onload = () => resolve();
      script.onerror = () =>
        reject(new Error("Failed to load Google Sign-In"));
      document.head.appendChild(script);
    });
  }
  return scriptPromise;
}

export default function GoogleSignInButton({ onToken, onError, disabled }) {
  const buttonRef = useRef(null);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    if (!CLIENT_ID) {
      return;
    }
    let cancelled = false;
    loadGisScript()
      .then(() => {
        if (cancelled || !buttonRef.current) {
          return;
        }
        window.google.accounts.id.initialize({
          client_id: CLIENT_ID,
          // The GIS callback hands us the ID token (response.credential).
          callback: (response) => {
            if (response && response.credential) {
              onToken(response.credential);
            } else if (onError) {
              onError("Google sign-in did not return a token.");
            }
          },
        });
        window.google.accounts.id.renderButton(buttonRef.current, {
          type: "standard",
          theme: "outline",
          size: "large",
          text: "continue_with",
          shape: "rectangular",
          width: 320,
        });
      })
      .catch(() => {
        if (!cancelled) {
          setLoadError("Google Sign-In could not be loaded. Check your connection and try again.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [onToken, onError]);

  if (!CLIENT_ID) {
    return null;
  }
  if (loadError) {
    return <p className="error">{loadError}</p>;
  }
  return (
    <div
      className="google-button-wrap"
      ref={buttonRef}
      aria-disabled={disabled ? "true" : undefined}
    />
  );
}

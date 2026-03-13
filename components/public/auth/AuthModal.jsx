"use client";

import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  dispatchCustomerAuthSuccess,
  dispatchCustomerAuthUpdated,
} from "@/utils/customerAuthClient";
import { getPasswordStrength, PASSWORD_RULES_TEXT } from "@/utils/passwords";
import { executeRecaptcha } from "@/utils/recaptchaClient";
import FaIcon from "@/components/shared/FaIcon";

const GOOGLE_SCRIPT_ID = "laptopex-google-gsi";
const AUTH_HERO_IMAGE_PATH =
  "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex/wp-content/uploads/2025/04/second-hand-laptop-mobile.webp";
const POPUP_PRIMARY = "#ffd531";
const POPUP_PRIMARY_HOVER = "#f0c400";
const STICKY_ACTIONS_CLASS =
  "sticky bottom-0 -mx-4 border-t border-slate-200 bg-white/95 px-4 pb-[calc(env(safe-area-inset-bottom)+0.35rem)] pt-3 backdrop-blur md:static md:mx-0 md:border-0 md:bg-transparent md:px-0 md:pb-0 md:pt-0";

function firstName(value) {
  const text = String(value || "").trim();
  if (!text) {
    return "User";
  }
  return text.split(/\s+/)[0] || "User";
}

function normalizeErrorMessage(error, fallback) {
  if (typeof error === "string" && error.trim()) {
    return error.trim();
  }
  return fallback;
}

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M9 7.2v3.5h4.9c-.2 1.1-1.3 3.2-4.9 3.2-2.9 0-5.2-2.4-5.2-5.4S6.1 3.1 9 3.1c1.7 0 2.9.7 3.6 1.3l2.4-2.4C13.6.8 11.5 0 9 0 4 0 0 4 0 9s4 9 9 9c5.2 0 8.6-3.6 8.6-8.7 0-.6-.1-1-.1-1.4H9z"
      />
      <path fill="#4285F4" d="M17.9 9.3c0-.6-.1-1-.1-1.4H9v2.8h4.9c-.2 1.1-1.3 3.2-4.9 3.2v3h6.3c1.8-1.6 2.6-4 2.6-7.6z" />
      <path fill="#FBBC05" d="M3.8 10.7c-.2-.5-.3-1.1-.3-1.7s.1-1.2.3-1.7V4.2H.7C.3 5.1 0 6 0 9s.3 3.9.7 4.8l3.1-2.1z" />
      <path fill="#34A853" d="M9 18c2.5 0 4.6-.8 6.2-2.2l-3-2.5c-.8.5-1.9.9-3.2.9-2.5 0-4.7-1.7-5.4-4l-3.1 2.4C2 15.9 5.2 18 9 18z" />
    </svg>
  );
}

export default function AuthModal({
  open,
  mode,
  intent = "",
  onClose,
  onModeChange,
  onAuthenticated,
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [googlePending, setGooglePending] = useState(false);

  const [loginForm, setLoginForm] = useState({
    email: "",
    password: "",
    rememberMe: true,
  });
  const [registerForm, setRegisterForm] = useState({
    name: "",
    email: "",
    phone: "",
    password: "",
    confirmPassword: "",
    rememberMe: true,
  });
  const [forgotEmail, setForgotEmail] = useState("");

  const containerRef = useRef(null);
  const activeMode = mode || "login";
  const googleClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "";

  const passwordStrength = useMemo(
    () => getPasswordStrength(registerForm.password),
    [registerForm.password],
  );

  useEffect(() => {
    if (!open) {
      return;
    }

    function onEscape(event) {
      if (event.key === "Escape") {
        onClose?.();
      }
    }

    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onEscape);

    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onEscape);
    };
  }, [onClose, open]);

  useEffect(() => {
    if (!open) {
      setError("");
      setSuccess("");
      setLoading(false);
      setGooglePending(false);
    }
  }, [open]);

  useEffect(() => {
    if (!open || !googleClientId) {
      return;
    }

    if (window.google?.accounts?.id) {
      return;
    }

    const existing = document.getElementById(GOOGLE_SCRIPT_ID);
    if (existing) {
      return;
    }

    const script = document.createElement("script");
    script.id = GOOGLE_SCRIPT_ID;
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    document.head.appendChild(script);
  }, [googleClientId, open]);

  if (!open) {
    return null;
  }

  async function applyAuthResponse(data) {
    const user = data?.user || null;
    const message = data?.message || `Welcome back, ${firstName(user?.name)}`;

    dispatchCustomerAuthUpdated({
      authenticated: true,
      user,
    });
    dispatchCustomerAuthSuccess({
      intent,
      user,
    });

    onAuthenticated?.({
      user,
      message,
    });
  }

  async function submitLogin(event) {
    event.preventDefault();
    setError("");
    setSuccess("");
    setLoading(true);

    try {
      const recaptchaToken = await executeRecaptcha("auth_login");
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...loginForm,
          recaptchaToken,
        }),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data?.success) {
        setError(normalizeErrorMessage(data?.message, "Unable to login."));
        return;
      }

      await applyAuthResponse(data);
    } catch {
      setError("Unable to login right now.");
    } finally {
      setLoading(false);
    }
  }

  async function submitRegister(event) {
    event.preventDefault();
    setError("");
    setSuccess("");
    setLoading(true);

    try {
      const recaptchaToken = await executeRecaptcha("auth_register");
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...registerForm,
          recaptchaToken,
        }),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data?.success) {
        setError(normalizeErrorMessage(data?.message, "Unable to create account."));
        return;
      }

      await applyAuthResponse(data);
    } catch {
      setError("Unable to create account right now.");
    } finally {
      setLoading(false);
    }
  }

  async function submitForgotPassword(event) {
    event.preventDefault();
    setError("");
    setSuccess("");
    setLoading(true);

    try {
      const recaptchaToken = await executeRecaptcha("auth_forgot_password");
      const response = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: forgotEmail,
          recaptchaToken,
        }),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data?.success) {
        setError(normalizeErrorMessage(data?.message, "Unable to send reset link."));
        return;
      }

      setSuccess(data?.message || "Reset link sent to your email.");
    } catch {
      setError("Unable to send reset link right now.");
    } finally {
      setLoading(false);
    }
  }

  async function loginWithGoogleCredential(idToken, rememberMe) {
    const recaptchaToken = await executeRecaptcha("auth_google_login");
    const response = await fetch("/api/auth/google", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        idToken,
        rememberMe,
        recaptchaToken,
      }),
    });
    const data = await response.json().catch(() => ({}));

    if (!response.ok || !data?.success) {
      throw new Error(normalizeErrorMessage(data?.message, "Google login failed."));
    }

    await applyAuthResponse(data);
  }

  async function continueWithGoogle() {
    setError("");
    setSuccess("");

    if (!googleClientId) {
      setError("Google login setup is pending. Add NEXT_PUBLIC_GOOGLE_CLIENT_ID to enable it.");
      return;
    }

    if (!window.google?.accounts?.id) {
      setError("Google login is still loading. Please try again.");
      return;
    }

    setGooglePending(true);

    try {
      await new Promise((resolve, reject) => {
        let resolved = false;

        window.google.accounts.id.initialize({
          client_id: googleClientId,
          auto_select: false,
          callback: async (response) => {
            if (resolved) {
              return;
            }
            resolved = true;

            if (!response?.credential) {
              reject(new Error("Google sign-in cancelled."));
              return;
            }

            try {
              const rememberMe =
                activeMode === "register"
                  ? registerForm.rememberMe
                  : loginForm.rememberMe;
              await loginWithGoogleCredential(response.credential, rememberMe);
              resolve(true);
            } catch (loginError) {
              reject(loginError);
            }
          },
        });

        window.google.accounts.id.prompt((notification) => {
          if (resolved) {
            return;
          }

          if (notification?.isNotDisplayed?.() || notification?.isSkippedMoment?.()) {
            resolved = true;
            reject(new Error("Google sign-in was closed."));
          }
        });
      });
    } catch (googleError) {
      setError(
        normalizeErrorMessage(
          googleError?.message,
          "Google login failed. Please try again.",
        ),
      );
    } finally {
      setGooglePending(false);
    }
  }

  function onBackdropMouseDown(event) {
    if (event.target !== containerRef.current) {
      return;
    }
    onClose?.();
  }

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-900/55 p-3 backdrop-blur-[2px] md:p-6"
      onMouseDown={onBackdropMouseDown}
    >
      <div className="flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl bg-white shadow-[0_25px_90px_rgba(15,23,42,0.45)] md:max-h-[88vh]">
        <div className="grid md:grid-cols-[1fr_1.2fr]">
          <aside className="hidden bg-gradient-to-br from-[#fff6b3] via-[#ffd531] to-[#e1b415] p-8 text-slate-900 md:block">
            <div className="relative mb-6 h-52 overflow-hidden rounded-2xl border border-white/30 bg-white/10">
              <Image
                src={AUTH_HERO_IMAGE_PATH}
                alt="LaptopEx team member holding laptop"
                fill
                className="object-cover"
                sizes="(min-width: 768px) 320px, 100vw"
              />
            </div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-700">
              LaptopEx Assured
            </p>
            <h2 className="mt-3 text-2xl font-black leading-tight">
              Buy confidently with trusted refurbished laptops.
            </h2>
            <ul className="mt-7 space-y-3 text-sm">
              <li className="flex items-center gap-2">
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-slate-900/15 bg-white/75 text-[13px] text-slate-800">
                  <FaIcon iconClassName="fa-solid fa-shield-halved" aria-hidden="true" />
                </span>
                3 Year Warranty
              </li>
              <li className="flex items-center gap-2">
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-slate-900/15 bg-white/75 text-[13px] text-slate-800">
                  <FaIcon iconClassName="fa-solid fa-arrow-rotate-left" aria-hidden="true" />
                </span>
                20 Days Return Replacement
              </li>
              <li className="flex items-center gap-2">
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-slate-900/15 bg-white/75 text-[13px] text-slate-800">
                  <FaIcon iconClassName="fa-solid fa-screwdriver-wrench" aria-hidden="true" />
                </span>
                All India Service Centers
              </li>
            </ul>
          </aside>

          <section className="relative max-h-[92dvh] overflow-y-auto overscroll-contain p-4 pb-5 md:max-h-[88vh] md:p-8">
            <button
              type="button"
              onClick={() => onClose?.()}
              className="absolute right-3 top-3 z-10 inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white/95 text-slate-600 transition hover:bg-slate-100 md:right-4 md:top-4"
              aria-label="Close"
            >
              X
            </button>

            {activeMode === "login" ? (
              <>
                <h3 className="text-2xl font-bold text-slate-900">Welcome Back</h3>
                <p className="mt-1 text-sm text-slate-600">Login to your LaptopEx account</p>
              </>
            ) : null}
            {activeMode === "register" ? (
              <>
                <h3 className="text-2xl font-bold text-slate-900">Create Account</h3>
                <p className="mt-1 text-sm text-slate-600">Start faster checkout with LaptopEx</p>
              </>
            ) : null}
            {activeMode === "forgot" ? (
              <>
                <h3 className="text-2xl font-bold text-slate-900">Forgot Password</h3>
                <p className="mt-1 text-sm text-slate-600">Enter your email to receive reset link</p>
              </>
            ) : null}

            {error ? (
              <p className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {error}
              </p>
            ) : null}
            {success ? (
              <p className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
                {success}
              </p>
            ) : null}

            {activeMode === "login" ? (
              <form className="mt-5 space-y-3" onSubmit={submitLogin}>
                <input
                  type="email"
                  value={loginForm.email}
                  onChange={(event) =>
                    setLoginForm((previous) => ({ ...previous, email: event.target.value }))
                  }
                  placeholder="Email"
                  className="h-12 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900"
                  required
                />
                <input
                  type="password"
                  value={loginForm.password}
                  onChange={(event) =>
                    setLoginForm((previous) => ({ ...previous, password: event.target.value }))
                  }
                  placeholder="Password"
                  className="h-12 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900"
                  required
                />
                <div className="flex items-center justify-between gap-2 text-xs">
                  <label className="inline-flex items-center gap-2 text-slate-700">
                    <input
                      type="checkbox"
                      checked={loginForm.rememberMe}
                      onChange={(event) =>
                        setLoginForm((previous) => ({
                          ...previous,
                          rememberMe: event.target.checked,
                        }))
                      }
                    />
                    Remember me
                  </label>
                  <button
                    type="button"
                    onClick={() => onModeChange?.("forgot")}
                    className="font-semibold hover:underline"
                    style={{ color: POPUP_PRIMARY_HOVER }}
                  >
                    Forgot Password
                  </button>
                </div>
                <div className={`${STICKY_ACTIONS_CLASS} space-y-2`}>
                  <button
                    type="submit"
                    disabled={loading}
                    className="h-12 w-full rounded-xl text-sm font-semibold text-slate-900 transition disabled:opacity-60"
                    style={{ backgroundColor: POPUP_PRIMARY }}
                  >
                    {loading ? "Logging in..." : "Login"}
                  </button>
                  <button
                    type="button"
                    onClick={continueWithGoogle}
                    disabled={googlePending}
                    className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-800 transition hover:bg-slate-50 disabled:opacity-60"
                  >
                    <GoogleMark />
                    {googlePending ? "Please wait..." : "Continue with Google"}
                  </button>
                </div>
                <p className="text-center text-xs text-slate-600">
                  New to LaptopEx?{" "}
                  <button
                    type="button"
                    onClick={() => onModeChange?.("register")}
                    className="font-semibold hover:underline"
                    style={{ color: POPUP_PRIMARY_HOVER }}
                  >
                    Create Account
                  </button>
                </p>
              </form>
            ) : null}

            {activeMode === "register" ? (
              <form className="mt-5 space-y-3" onSubmit={submitRegister}>
                <input
                  type="text"
                  value={registerForm.name}
                  onChange={(event) =>
                    setRegisterForm((previous) => ({ ...previous, name: event.target.value }))
                  }
                  placeholder="Full Name"
                  className="h-12 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900"
                  required
                />
                <input
                  type="email"
                  value={registerForm.email}
                  onChange={(event) =>
                    setRegisterForm((previous) => ({ ...previous, email: event.target.value }))
                  }
                  placeholder="Email"
                  className="h-12 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900"
                  required
                />
                <input
                  type="text"
                  value={registerForm.phone}
                  onChange={(event) =>
                    setRegisterForm((previous) => ({ ...previous, phone: event.target.value }))
                  }
                  placeholder="Phone"
                  className="h-12 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900"
                  required
                />
                <input
                  type="password"
                  value={registerForm.password}
                  onChange={(event) =>
                    setRegisterForm((previous) => ({ ...previous, password: event.target.value }))
                  }
                  placeholder="Password"
                  className="h-12 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900"
                  required
                />
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                  <p>
                    Strength:{" "}
                    <span className="font-semibold text-slate-900">{passwordStrength.label}</span>
                  </p>
                  <p className="mt-1">{PASSWORD_RULES_TEXT}</p>
                </div>
                <input
                  type="password"
                  value={registerForm.confirmPassword}
                  onChange={(event) =>
                    setRegisterForm((previous) => ({
                      ...previous,
                      confirmPassword: event.target.value,
                    }))
                  }
                  placeholder="Confirm Password"
                  className="h-12 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900"
                  required
                />
                <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={registerForm.rememberMe}
                    onChange={(event) =>
                      setRegisterForm((previous) => ({
                        ...previous,
                        rememberMe: event.target.checked,
                      }))
                    }
                  />
                  Remember me
                </label>
                <div className={`${STICKY_ACTIONS_CLASS} space-y-2`}>
                  <button
                    type="submit"
                    disabled={loading}
                    className="h-12 w-full rounded-xl text-sm font-semibold text-slate-900 transition disabled:opacity-60"
                    style={{ backgroundColor: POPUP_PRIMARY }}
                  >
                    {loading ? "Creating..." : "Create Account"}
                  </button>
                  <button
                    type="button"
                    onClick={continueWithGoogle}
                    disabled={googlePending}
                    className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-800 transition hover:bg-slate-50 disabled:opacity-60"
                  >
                    <GoogleMark />
                    {googlePending ? "Please wait..." : "Continue with Google"}
                  </button>
                </div>
                <p className="text-center text-xs text-slate-600">
                  Already have an account?{" "}
                  <button
                    type="button"
                    onClick={() => onModeChange?.("login")}
                    className="font-semibold hover:underline"
                    style={{ color: POPUP_PRIMARY_HOVER }}
                  >
                    Login
                  </button>
                </p>
              </form>
            ) : null}

            {activeMode === "forgot" ? (
              <form className="mt-5 space-y-3" onSubmit={submitForgotPassword}>
                <input
                  type="email"
                  value={forgotEmail}
                  onChange={(event) => setForgotEmail(event.target.value)}
                  placeholder="Enter your email"
                  className="h-12 w-full rounded-xl border border-slate-300 px-3 text-sm text-slate-900"
                  required
                />
                <div className={`${STICKY_ACTIONS_CLASS} space-y-2`}>
                  <button
                    type="submit"
                    disabled={loading}
                    className="h-12 w-full rounded-xl text-sm font-semibold text-slate-900 transition disabled:opacity-60"
                    style={{ backgroundColor: POPUP_PRIMARY }}
                  >
                    {loading ? "Sending..." : "Send Reset Link"}
                  </button>
                </div>
                <p className="text-center text-xs text-slate-600">
                  Remembered password?{" "}
                  <button
                    type="button"
                    onClick={() => onModeChange?.("login")}
                    className="font-semibold hover:underline"
                    style={{ color: POPUP_PRIMARY_HOVER }}
                  >
                    Back to Login
                  </button>
                </p>
              </form>
            ) : null}
          </section>
        </div>
      </div>
    </div>
  );
}

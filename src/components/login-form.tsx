"use client";

import { FormEvent, useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";

type LoginResult = {
  error?: string;
  status?: "PENDING" | "ACTIVE" | "REJECTED" | "SUSPENDED" | "REMOVED";
  collegeName?: string;
  reason?: string;
  role?: "COLLEGE_ADMIN" | "PLATFORM_ADMIN" | "MEMBER";
  ticket?: string | null;
};

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [result, setResult] = useState<LoginResult | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setResult(null);

    try {
      const response = await fetch("/api/auth/login-status", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      let data: LoginResult;
      try {
        data = await response.json();
      } catch {
        setResult({
          error:
            "The login service returned an unexpected response. Please try again.",
        });
        return;
      }
      if (data.status && data.status !== "ACTIVE") {
        setResult(data);
        return;
      }
      if (!response.ok) {
        setResult(data);
        return;
      }
      const login = await signIn("credentials", {
        email,
        password,
        ticket: data.ticket ?? "",
        redirect: false,
      });
      if (login?.error) {
        setResult({ error: "Email or password is incorrect." });
        return;
      }
      router.push(
        data.role === "PLATFORM_ADMIN"
          ? "/platform-admin"
          : data.role === "MEMBER"
            ? "/browse"
            : "/college-admin",
      );
    } catch {
      setResult({
        error:
          "We couldn't reach the server. Check your connection and try again.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  const statusMessage =
    result?.status === "PENDING"
      ? result.role === "MEMBER"
        ? result.collegeName
          ? `Your College, ${result.collegeName}, is still under review. Member access will open after approval.`
          : "Your Member registration is waiting for review by your College Admin."
        : `The application for ${result.collegeName} is still under review. You can log in after a Platform Admin approves the College.`
      : result?.status === "REJECTED"
        ? result.role === "MEMBER"
          ? result.collegeName
            ? `Your College, ${result.collegeName}, was rejected, so Member access is unavailable.${result.reason ? ` Reason: ${result.reason}` : " Contact the Handover team for details."}`
            : `Your Member registration was rejected.${result.reason ? ` Reason: ${result.reason}` : " Contact your College Admin if you think this is a mistake."}`
          : `The application for ${result.collegeName} was rejected.${result.reason ? ` Reason: ${result.reason}` : " Contact the Handover team if you think this is a mistake."}`
        : result?.status === "SUSPENDED"
          ? result.collegeName
            ? `The College ${result.collegeName} is suspended.${result.reason ? ` Reason: ${result.reason}` : " Contact the Handover team for details."}`
            : `Your Member profile is suspended.${result.reason ? ` Reason: ${result.reason}` : " Contact your College Admin for details."}`
          : result?.status === "REMOVED"
            ? `Your Member profile was removed from Handover.${result.reason ? ` Reason: ${result.reason}` : " Contact the Handover team if you think this is a mistake."}`
            : result?.error;

  return (
    <form className="login-form" onSubmit={submit}>
      <div className="field">
        <label htmlFor="login-email">
          Email<span aria-hidden="true">*</span>
        </label>
        <input
          id="login-email"
          name="email"
          type="email"
          autoComplete="username"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />
      </div>
      <div className="field">
        <label htmlFor="login-password">
          Password<span aria-hidden="true">*</span>
        </label>
        <input
          id="login-password"
          name="password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
        />
      </div>
      {statusMessage && (
        <p
          className={`form-server-error${result?.status ? " status-message" : ""}`}
          role="alert"
          aria-live="polite"
        >
          {statusMessage}
        </p>
      )}
      <button
        className="button button-dark form-submit"
        type="submit"
        disabled={submitting}
      >
        {submitting ? "Checking your login…" : "Log in"}
        <span aria-hidden="true">↗</span>
      </button>
    </form>
  );
}

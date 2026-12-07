"use client";

import { FormEvent, useState } from "react";

type LoginResult = {
  error?: string;
  status?: "PENDING" | "REJECTED";
  collegeName?: string;
};

export function CollegeAdminLoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [result, setResult] = useState<LoginResult | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setResult(null);

    try {
      const response = await fetch("/api/auth/college-admin-login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      setResult(await response.json());
    } catch {
      setResult({ error: "We couldn't reach the server. Check your connection and try again." });
    } finally {
      setSubmitting(false);
    }
  }

  const statusMessage = result?.status === "PENDING"
    ? `The application for ${result.collegeName} is still under review. You can log in after a Platform Admin approves the College.`
    : result?.status === "REJECTED"
      ? `The application for ${result.collegeName} was rejected. Contact the Campus Market team if you think this is a mistake.`
      : result?.error;

  return (
    <form className="login-form" onSubmit={submit}>
      <div className="field">
        <label htmlFor="login-email">College Admin email<span aria-hidden="true">*</span></label>
        <input id="login-email" name="email" type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required />
      </div>
      <div className="field">
        <label htmlFor="login-password">Password<span aria-hidden="true">*</span></label>
        <input id="login-password" name="password" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
      </div>
      {statusMessage && <p className={`form-server-error${result?.status ? " status-message" : ""}`} role="alert" aria-live="polite">{statusMessage}</p>}
      <button className="button button-dark form-submit" type="submit" disabled={submitting}>
        {submitting ? "Checking your account…" : "Log in"}<span aria-hidden="true">↗</span>
      </button>
    </form>
  );
}

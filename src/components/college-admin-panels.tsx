"use client";

import { useEffect, useState, type FormEvent } from "react";
import { readJsonOrThrow } from "@/lib/read-json";

type Overview = {
  college: { name: string; city: string; slug: string; status: string };
  counts: {
    pendingMembers: number;
    activeMembers: number;
    pendingListings: number;
    availableListings: number;
    categories: number;
    openSafetyReports: number;
  };
};
type CollegeAdmin = {
  id: string;
  name: string;
  email: string;
  status: string;
  createdAt: string;
};

export function CollegeAdminOverview({ initialOverview }: { initialOverview?: Overview }) {
  const [overview, setOverview] = useState<Overview | null>(initialOverview ?? null);
  const [error, setError] = useState("");

  async function load() {
    try {
      setOverview(
        await readJsonOrThrow<Overview>(
          await fetch("/api/college-admin/overview"),
          "College overview could not be loaded.",
        ),
      );
      setError("");
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "College overview could not be loaded.",
      );
    }
  }

  useEffect(() => {
    if (initialOverview) return;
    let active = true;
    fetch("/api/college-admin/overview")
      .then((response) =>
        readJsonOrThrow<Overview>(
          response,
          "College overview could not be loaded.",
        ),
      )
      .then((data) => {
        if (active) {
          setOverview(data);
          setError("");
        }
      })
      .catch((reason: unknown) => {
        if (active)
          setError(
            reason instanceof Error
              ? reason.message
              : "College overview could not be loaded.",
          );
      });
    return () => {
      active = false;
    };
  }, [initialOverview]);

  return (
    <section className="admin-queue">
      <div className="admin-queue-heading">
        <div>
          <p className="section-kicker">COLLEGE OVERVIEW</p>
          <h1>
            {overview ? overview.college.name : "Your College, at a glance."}
          </h1>
          <p>
            {overview
              ? `${overview.college.city} · ${overview.college.status}`
              : "Review activity and jump to a section."}
          </p>
        </div>
        <button
          className="button button-dark button-small"
          type="button"
          onClick={() => void load()}
        >
          Refresh
        </button>
      </div>
      {error && (
        <p className="form-server-error" role="alert">
          {error}
        </p>
      )}
      <div className="admin-stats college-admin-stats">
        <article className="admin-stat">
          <span>Members</span>
          <strong>{overview?.counts.activeMembers ?? "—"}</strong>
          <p>
            {overview
              ? `${overview.counts.pendingMembers} awaiting approval`
              : "Loading…"}
          </p>
        </article>
        <article className="admin-stat">
          <span>Listings</span>
          <strong>{overview?.counts.availableListings ?? "—"}</strong>
          <p>
            {overview
              ? `${overview.counts.pendingListings} awaiting review`
              : "Loading…"}
          </p>
        </article>
        <article className="admin-stat">
          <span>Categories</span>
          <strong>{overview?.counts.categories ?? "—"}</strong>
          <p>Custom College categories</p>
        </article>
        <article className="admin-stat">
          <span>Safety reports</span>
          <strong>{overview?.counts.openSafetyReports ?? "—"}</strong>
          <p>Flagged or reported conversations</p>
        </article>
      </div>
    </section>
  );
}

export function CollegeAdminsPanel() {
  const [admins, setAdmins] = useState<CollegeAdmin[]>([]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    const data = await readJsonOrThrow<{ admins: CollegeAdmin[] }>(
      await fetch("/api/college-admin/admins"),
      "College admins could not be loaded.",
    );
    setAdmins(data.admins);
  }

  useEffect(() => {
    let active = true;
    fetch("/api/college-admin/admins")
      .then((response) =>
        readJsonOrThrow<{ admins: CollegeAdmin[] }>(
          response,
          "College admins could not be loaded.",
        ),
      )
      .then((data) => {
        if (active) setAdmins(data.admins);
      })
      .catch((reason: unknown) => {
        if (active)
          setMessage(
            reason instanceof Error
              ? reason.message
              : "College admins could not be loaded.",
          );
      });
    return () => {
      active = false;
    };
  }, []);

  async function addAdmin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      await readJsonOrThrow(
        await fetch("/api/college-admin/admins", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ name, email, password }),
        }),
        "College admin could not be added.",
      );
      setName("");
      setEmail("");
      setPassword("");
      setMessage("College admin added.");
      await load();
    } catch (reason) {
      setMessage(
        reason instanceof Error
          ? reason.message
          : "College admin could not be added.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="admin-queue admin-queue--compact">
      <div className="admin-queue-heading">
        <div>
          <p className="section-kicker">ADMIN ACCESS</p>
          <h2>College admins</h2>
          <p>Co-admins can manage the same College workspace.</p>
        </div>
      </div>
      {message && (
        <p className="form-server-error" role="status">
          {message}
        </p>
      )}
      <div className="admin-college-list admin-college-list--compact">
        {admins.map((admin) => (
          <article
            className="admin-college-card college-admin-row"
            key={admin.id}
          >
            <div>
              <h3>{admin.name}</h3>
              <p>{admin.email}</p>
            </div>
            <span
              className={`status-pill status-${admin.status.toLowerCase()}`}
            >
              {admin.status}
            </span>
          </article>
        ))}
      </div>
      <form
        className="college-admin-form"
        onSubmit={(event) => void addAdmin(event)}
      >
        <h3>Add a co-admin</h3>
        <div className="college-admin-form-fields">
          <label>
            Name
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              minLength={2}
              maxLength={100}
              required
            />
          </label>
          <label>
            Email
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              maxLength={254}
              required
            />
          </label>
          <label>
            Temporary password
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              minLength={10}
              maxLength={128}
              required
              autoComplete="new-password"
            />
          </label>
        </div>
        <p className="college-admin-form-help">
          Share the temporary password with the new admin securely. They can
          sign in using this email and password.
        </p>
        <button className="button button-dark button-small" disabled={busy}>
          {busy ? "Adding…" : "Add co-admin"}
        </button>
      </form>
    </section>
  );
}

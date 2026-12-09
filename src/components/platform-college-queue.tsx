"use client";

import { useEffect, useState } from "react";

type College = {
  id: string; name: string; slug: string; city: string;
  status: "PENDING" | "ACTIVE" | "REJECTED" | "SUSPENDED";
  statusReason: string | null;
  admins: { name: string; email: string; status: string }[];
};

const labels = { PENDING: "Pending", ACTIVE: "Active", REJECTED: "Rejected", SUSPENDED: "Suspended" };

export function PlatformCollegeQueue() {
  const [colleges, setColleges] = useState<College[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  async function refresh() {
    const response = await fetch("/api/platform/colleges");
    const data = await response.json();
    if (response.ok) setColleges(data.colleges);
    else setError(data.error ?? "Could not load Colleges.");
  }
  useEffect(() => {
    let current = true;
    fetch("/api/platform/colleges")
      .then(async (response) => ({ response, data: await response.json() }))
      .then(({ response, data }) => {
        if (!current) return;
        if (response.ok) setColleges(data.colleges);
        else setError(data.error ?? "Could not load Colleges.");
      })
      .catch(() => { if (current) setError("Could not load Colleges."); });
    return () => { current = false; };
  }, []);

  async function act(college: College, action: "APPROVE" | "REJECT" | "SUSPEND") {
    const reason = action === "APPROVE" ? "" : window.prompt(`${action === "REJECT" ? "Rejection" : "Suspension"} reason (optional):`, "");
    if (reason === null) return;
    setBusy(college.id);
    setError("");
    try {
      const response = await fetch("/api/platform/colleges", {
        method: "PATCH", headers: { "content-type": "application/json" },
        body: JSON.stringify({ collegeId: college.id, action, reason }),
      });
      const data = await response.json();
      if (!response.ok) setError(data.error ?? "Could not update this College.");
      await refresh();
    } finally { setBusy(null); }
  }

  return <section className="admin-queue admin-queue--compact">
    <div className="admin-queue-heading"><div><p className="section-kicker">COLLEGE APPROVAL QUEUE</p><h1>Campus applications</h1></div><button className="button button-dark button-small" onClick={() => void refresh()}>Refresh</button></div>
    {error && <p role="alert" className="form-server-error">{error}</p>}
    {colleges.length === 0 ? <p>No Colleges have registered yet.</p> : <div className="admin-college-list admin-college-list--compact">{colleges.map((college) => <article className="admin-college-card" key={college.id}>
      <div className="admin-college-title"><div><span className={`status-pill status-${college.status.toLowerCase()}`}>{labels[college.status]}</span><h2>{college.name}</h2><p>{college.city} · /{college.slug}</p></div></div>
      {college.admins.map((admin) => <p className="admin-contact" key={admin.email}>{admin.name} · {admin.email}</p>)}
      {college.statusReason && <p className="admin-reason">Reason: {college.statusReason}</p>}
      <div className="admin-actions">
        {college.status === "PENDING" && <button disabled={busy === college.id} className="button button-dark button-small" onClick={() => void act(college, "APPROVE")}>Approve</button>}
        {college.status === "PENDING" && <button disabled={busy === college.id} className="button button-small" onClick={() => void act(college, "REJECT")}>Reject</button>}
        {college.status !== "SUSPENDED" && <button disabled={busy === college.id} className="button button-small" onClick={() => void act(college, "SUSPEND")}>Suspend</button>}
      </div>
    </article>)}</div>}
  </section>;
}

"use client";

import { useEffect, useState, type FormEvent } from "react";

type Member = { id: string; name: string; email: string; status: string; statusReason: string | null; studentId: string | null; departmentBatch: string | null };

export function MemberAdminPanel() {
  const [members, setMembers] = useState<Member[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [adminForm, setAdminForm] = useState({ name: "", email: "", password: "" });
  async function load() { const response = await fetch("/api/college-admin/members"); const data = await response.json(); if (response.ok) setMembers(data.members); else setMessage(data.error); }
  useEffect(() => { fetch("/api/college-admin/members").then(async (response) => ({ response, data: await response.json() })).then(({ response, data }) => { if (response.ok) setMembers(data.members); else setMessage(data.error); }).catch(() => setMessage("Couldn't load Members. Refresh and try again.")); }, []);
  async function act(member: Member, action: "APPROVE" | "REJECT" | "SUSPEND") {
    const reason = action === "REJECT" || action === "SUSPEND" ? window.prompt(`${action === "REJECT" ? "Rejection" : "Suspension"} reason (optional):`) : "";
    if (reason === null) return;
    setBusy(true); setMessage("");
    try { const response = await fetch("/api/college-admin/members", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ memberId: member.id, action, reason }) }); const data = await response.json(); if (!response.ok) setMessage(data.error); await load(); }
    catch { setMessage("Couldn't update this Member. Try again."); } finally { setBusy(false); }
  }
  async function addAdmin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage("");
    try { const response = await fetch("/api/college-admin/admins", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(adminForm) }); const data = await response.json(); setMessage(response.ok ? `Added College Admin ${data.admin.name}.` : data.error); if (response.ok) setAdminForm({ name: "", email: "", password: "" }); }
    catch { setMessage("Couldn't add this College Admin. Try again."); } finally { setBusy(false); }
  }
  return <>
    {message && <p className="form-server-error" role="status">{message}</p>}
    <section className="admin-queue"><div className="admin-queue-heading"><div><p className="section-kicker">MEMBER REVIEW</p><h2>Members</h2></div></div>{members.length === 0 ? <p>No pending or active Members yet.</p> : <div className="admin-college-list">{members.map((member) => <article className="admin-college-card" key={member.id}><div className="admin-college-title"><div><span className={`status-pill status-${member.status.toLowerCase()}`}>{member.status}</span><h2>{member.name}</h2><p>{member.email}</p></div></div><p className="admin-contact"><strong>Student ID:</strong> {member.studentId} · <strong>Department / Batch:</strong> {member.departmentBatch}</p>{member.statusReason && <p className="admin-reason">Reason: {member.statusReason}</p>}<div className="admin-actions">{member.status === "PENDING" && <><button className="button button-dark button-small" disabled={busy} onClick={() => void act(member, "APPROVE")}>Approve</button><button className="button button-small" disabled={busy} onClick={() => void act(member, "REJECT")}>Reject</button></>}{member.status === "ACTIVE" && <button className="button button-small" disabled={busy} onClick={() => void act(member, "SUSPEND")}>Ban / Suspend</button>}</div></article>)}</div>}</section>
    <section className="admin-queue"><p className="section-kicker">SHARE MODERATION</p><h2>Add a College Admin</h2><form className="admin-inline-form" onSubmit={addAdmin}><input aria-label="Admin full name" placeholder="Full name" value={adminForm.name} onChange={(event) => setAdminForm({ ...adminForm, name: event.target.value })} required minLength={2} /><input aria-label="Admin email" placeholder="Email" type="email" value={adminForm.email} onChange={(event) => setAdminForm({ ...adminForm, email: event.target.value })} required /><input aria-label="Temporary password" placeholder="Temporary password (10+ characters)" type="password" value={adminForm.password} onChange={(event) => setAdminForm({ ...adminForm, password: event.target.value })} required minLength={10} /><button className="button button-dark button-small" disabled={busy}>Add Admin</button></form></section>
  </>;
}

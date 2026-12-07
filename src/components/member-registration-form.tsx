"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

type College = { id: string; name: string; city: string };
type Field = "name" | "email" | "password" | "studentId" | "departmentBatch" | "collegeId";

export function MemberRegistrationForm() {
  const router = useRouter();
  const [colleges, setColleges] = useState<College[]>([]);
  const [values, setValues] = useState<Record<Field, string>>({ name: "", email: "", password: "", studentId: "", departmentBatch: "", collegeId: "" });
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { fetch("/api/colleges/active").then((response) => response.json()).then((data) => setColleges(data.colleges ?? [])).catch(() => setMessage("We couldn't load Colleges. Refresh and try again.")); }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/members/register", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(values) });
      const data = await response.json();
      if (response.status === 201) { router.push("/login?registered=member"); return; }
      setMessage(data.error ?? "We couldn't submit your request.");
    } catch { setMessage("We couldn't reach the server. Check your connection and try again."); }
    finally { setBusy(false); }
  }

  return <form className="login-form" onSubmit={submit}>
    <div className="field"><label htmlFor="member-college">College<span aria-hidden="true">*</span></label><select id="member-college" value={values.collegeId} onChange={(event) => setValues({ ...values, collegeId: event.target.value })} required><option value="">Select an active College</option>{colleges.map((college) => <option key={college.id} value={college.id}>{college.name} · {college.city}</option>)}</select></div>
    {([ ["name", "Full name", "text"], ["email", "Email", "email"], ["password", "Password (10+ characters)", "password"], ["studentId", "Student ID", "text"], ["departmentBatch", "Department / Batch", "text"] ] as const).map(([name, label, type]) => <div className="field" key={name}><label htmlFor={`member-${name}`}>{label}<span aria-hidden="true">*</span></label><input id={`member-${name}`} type={type} autoComplete={name === "password" ? "new-password" : name === "email" ? "email" : name === "name" ? "name" : "off"} minLength={name === "password" ? 10 : undefined} value={values[name]} onChange={(event) => setValues({ ...values, [name]: event.target.value })} required /></div>)}
    {message && <p className="form-server-error" role="alert">{message}</p>}<button className="button button-dark form-submit" disabled={busy || colleges.length === 0}>{busy ? "Submitting…" : "Create Member profile"}<span aria-hidden="true">↗</span></button>
  </form>;
}

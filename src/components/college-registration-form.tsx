"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

type Field = "collegeName" | "slug" | "city" | "adminName" | "adminEmail" | "password";
type Values = Record<Field, string>;
type FieldErrors = Partial<Record<Field, string>>;

const initialValues: Values = {
  collegeName: "",
  slug: "",
  city: "",
  adminName: "",
  adminEmail: "",
  password: "",
};

const fields: { name: Field; label: string; type: string; autoComplete?: string; hint?: string }[] = [
  { name: "collegeName", label: "College name", type: "text", autoComplete: "organization" },
  { name: "slug", label: "College URL", type: "text", hint: "Your marketplace address. Use lowercase letters and hyphens." },
  { name: "city", label: "City", type: "text", autoComplete: "address-level2" },
  { name: "adminName", label: "Initial College Admin", type: "text", autoComplete: "name" },
  { name: "adminEmail", label: "College Admin email", type: "email", autoComplete: "email" },
  { name: "password", label: "Create a password", type: "password", autoComplete: "new-password", hint: "At least 10 characters. Keep it somewhere safe." },
];

export function CollegeRegistrationForm() {
  const router = useRouter();
  const [values, setValues] = useState(initialValues);
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  function update(field: Field, value: string) {
    if (field === "slug") setSlugManuallyEdited(true);
    setValues((current) => {
      const next = { ...current, [field]: value };
      if (field === "collegeName" && !slugManuallyEdited) {
        next.slug = value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      }
      return next;
    });
    setErrors((current) => ({ ...current, [field]: undefined }));
    setMessage("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setErrors({});
    setMessage("");

    try {
      const response = await fetch("/api/colleges/register", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(values),
      });
      const result = await response.json();

      if (response.status === 201) {
        router.push(`/register/college/pending?college=${encodeURIComponent(result.college.name)}`);
        return;
      }

      const fieldErrors = Object.fromEntries(
        Object.entries(result.fields ?? {}).map(([field, messages]) => [field, Array.isArray(messages) ? messages[0] : undefined]),
      ) as FieldErrors;
      if (result.field && result.error) fieldErrors[result.field as Field] = result.error;
      setErrors(fieldErrors);
      setMessage(result.error ?? "We couldn't submit that request. Please try again.");
    } catch {
      setMessage("We couldn't reach the server. Check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="registration-form" onSubmit={submit} noValidate>
      <div className="form-grid">
        {fields.map((field) => {
          const errorId = `${field.name}-error`;
          const hintId = `${field.name}-hint`;
          return (
            <div className={`field field-${field.name}`} key={field.name}>
              <label htmlFor={field.name}>{field.label}<span aria-hidden="true">*</span></label>
              {field.name === "slug" && <div className="slug-control"><span>campus.market/</span><input id={field.name} name={field.name} value={values[field.name]} onChange={(event) => update(field.name, event.target.value)} autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-invalid={Boolean(errors[field.name])} aria-describedby={[field.hint ? hintId : "", errors[field.name] ? errorId : ""].filter(Boolean).join(" ") || undefined} required /></div>}
              {field.name !== "slug" && <input id={field.name} name={field.name} type={field.type} value={values[field.name]} onChange={(event) => update(field.name, event.target.value)} autoComplete={field.autoComplete} aria-invalid={Boolean(errors[field.name])} aria-describedby={[field.hint ? hintId : "", errors[field.name] ? errorId : ""].filter(Boolean).join(" ") || undefined} minLength={field.name === "password" ? 10 : undefined} required />}
              {field.hint && <small className="field-hint" id={hintId}>{field.hint}</small>}
              {errors[field.name] && <small className="field-error" id={errorId}>{errors[field.name]}</small>}
            </div>
          );
        })}
      </div>
      <p className="form-server-error" role="alert" aria-live="polite">{message}</p>
      <button className="button button-dark form-submit" type="submit" disabled={submitting}>
        {submitting ? "Sending your application…" : "Send College application"}<span aria-hidden="true">↗</span>
      </button>
      <p className="privacy-note">Your details are used to review this College application. Your password is stored securely.</p>
    </form>
  );
}

import Link from "next/link";
import { CollegeRegistrationForm } from "@/components/college-registration-form";
import { SiteWordmark } from "@/components/site-wordmark";

export default function CollegeRegistrationPage() {
  return (
    <main className="form-page">
      <header className="form-header">
        <SiteWordmark />
        <Link href="/">← Back to home</Link>
      </header>
      <div className="form-layout">
        <section className="form-intro">
          <h1>
            Bring your
            <br />
            College.
          </h1>
          <p>
            Your College gets its own marketplace. Start with the basics; our
            Platform Admin will review your request.
          </p>
          <ol className="approval-steps">
            <li>
              <strong>Apply once.</strong>
              <p>The initial College Admin is reviewed with your College.</p>
            </li>
            <li>
              <strong>We’ll let you know.</strong>
              <p>
                You can log in after the Platform Admin approves your College.
              </p>
            </li>
          </ol>
        </section>
        <section
          className="registration-panel"
          aria-labelledby="registration-title"
        >
          <h2 id="registration-title">Register your College</h2>
          <p className="form-lede">
            Tell us about your campus and its first College Admin.
          </p>
          <CollegeRegistrationForm />
        </section>
      </div>
      <footer className="form-footer">
        <span>YOUR CAMPUS. YOUR MARKET.</span>
        <Link href="/login">Already registered? Log in</Link>
      </footer>
    </main>
  );
}

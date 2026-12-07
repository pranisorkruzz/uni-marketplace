import Link from "next/link";
import { SiteWordmark } from "@/components/site-wordmark";
import { CollegeAdminLoginForm } from "@/components/college-admin-login-form";

export default function LoginPage() {
  return (
    <main className="simple-page">
      <SiteWordmark />
      <section>
        <p className="section-kicker">COLLEGE ADMIN ACCESS</p>
        <h1>Welcome back.</h1>
        <p>Log in with the credentials you used to register your College. Pending and rejected applications will show their current status here.</p>
        <CollegeAdminLoginForm />
        <p className="login-register">Need to register a College? <Link href="/register/college">Start an application <span aria-hidden="true">↗</span></Link></p>
      </section>
      <Link href="/">← Back to home</Link>
    </main>
  );
}

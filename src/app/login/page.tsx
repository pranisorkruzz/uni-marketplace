import Link from "next/link";
import { SiteWordmark } from "@/components/site-wordmark";
import { CollegeAdminLoginForm } from "@/components/college-admin-login-form";

export default function LoginPage() {
  return (
    <main className="simple-page">
      <SiteWordmark />
      <section>
        <p className="section-kicker">ADMIN ACCESS</p>
        <h1>Welcome back.</h1>
        <p>College Admins and Platform Admins can log in here. Pending, rejected, and suspended Colleges will show their current status.</p>
        <CollegeAdminLoginForm />
        <p className="login-register">Need to register a College? <Link href="/register/college">Start an application <span aria-hidden="true">↗</span></Link></p>
      </section>
      <Link href="/">← Back to home</Link>
    </main>
  );
}

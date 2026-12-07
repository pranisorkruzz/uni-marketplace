import Link from "next/link";
import { SiteWordmark } from "@/components/site-wordmark";
import { CollegeAdminLoginForm } from "@/components/college-admin-login-form";

export default function LoginPage() {
  return (
    <main className="simple-page">
      <SiteWordmark />
      <section>
        <p className="section-kicker">CAMPUS MARKET ACCESS</p>
        <h1>Welcome back.</h1>
        <p>Sign in as a Member or College Admin. Pending, rejected, or suspended accounts show their current status. Platform Admins can also log in here.</p>
        <CollegeAdminLoginForm />
        <p className="login-register">New Member? <Link href="/register/member">Sign up for your College</Link></p>
        <p className="login-register">Need to register a College? <Link href="/register/college">Start an application <span aria-hidden="true">↗</span></Link></p>
      </section>
      <Link href="/">← Back to home</Link>
    </main>
  );
}

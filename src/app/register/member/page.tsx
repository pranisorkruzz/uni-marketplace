import Link from "next/link";
import { SiteWordmark } from "@/components/site-wordmark";
import { MemberRegistrationForm } from "@/components/member-registration-form";

export default function MemberRegistrationPage() {
  return <main className="simple-page"><SiteWordmark /><section><p className="section-kicker">MEMBER SIGN UP</p><h1>Join your campus.</h1><p>Choose your College and share your student details. A College Admin will review your request before you can use the marketplace.</p><MemberRegistrationForm /><p className="login-register">Already registered? <Link href="/login">Log in</Link></p></section><Link href="/">← Back to home</Link></main>;
}

import Link from "next/link";
import { SiteWordmark } from "@/components/site-wordmark";

export default function MemberRegistrationPlaceholder() {
  return <main className="simple-page"><SiteWordmark /><section><p className="section-kicker">FOR MEMBERS</p><h1>Your College is getting ready.</h1><p>Member sign-up opens when your College joins Campus Market. Ask your College Admin to register your College.</p><Link className="button button-dark" href="/register/college">Register your College <span aria-hidden="true">↗</span></Link></section><Link href="/">← Back to home</Link></main>;
}

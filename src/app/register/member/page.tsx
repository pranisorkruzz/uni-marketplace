import Link from "next/link";

export default function MemberRegistrationPlaceholder() {
  return <main className="simple-page"><Link className="wordmark" href="/"><span className="brand-mark">C</span> CAMPUS<br />MARKET</Link><section><p className="section-kicker">FOR STUDENTS</p><h1>Your campus is getting ready.</h1><p>Student sign-up opens when your College joins Campus Market. Ask your College Admin to register your campus.</p><Link className="button button-dark" href="/register/college">Register your College <span aria-hidden="true">↗</span></Link></section><Link href="/">← Back to home</Link></main>;
}

import Link from "next/link";

export default function LoginPlaceholder() {
  return <main className="simple-page"><Link className="wordmark" href="/"><span className="brand-mark">C</span> CAMPUS<br />MARKET</Link><section><p className="section-kicker">MEMBER ACCESS</p><h1>Log in is coming soon.</h1><p>Accounts open after your College has been approved. We’ll build the sign-in flow next.</p><Link className="button button-dark" href="/register/college">Register a College <span aria-hidden="true">↗</span></Link></section><Link href="/">← Back to home</Link></main>;
}

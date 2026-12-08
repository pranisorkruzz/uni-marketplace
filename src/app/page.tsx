import Link from "next/link";
import { MotionEffects } from "@/components/motion-effects";
import { SiteWordmark } from "@/components/site-wordmark";

export default function Home() {
  return (
    <main>
      <MotionEffects />
      <section className="hero" aria-labelledby="hero-title">
        <header className="site-header page-gutter">
          <SiteWordmark />
          <div className="header-actions">
            <div className="account-links">
              <Link href="/register/member">Student sign up</Link>
              <Link href="/login">Log in <span aria-hidden="true">↗</span></Link>
            </div>
            <Link className="button button-small header-cta" href="/register/college">Register your College <span aria-hidden="true">↗</span></Link>
          </div>
        </header>

        <div className="hero-copy page-gutter">
          <h1 id="hero-title"><span data-reveal>GOOD FINDS.</span><span className="headline-second" data-reveal>CLOSE BY.</span></h1>
          <p className="hero-description" data-reveal>A place to pass things on, find what you need, and meet up just across campus.</p>
          <Link className="button hero-button" data-reveal href="/register/college">Register your College</Link>
          <div className="hero-stamp" aria-hidden="true" />
        </div>

        <div className="hero-footer page-gutter"><span>One good find at a time <b>↓</b></span></div>
      </section>

      <section className="market-section" id="market-board" aria-labelledby="market-title">
        <div className="market-heading"><h2 id="market-title" data-reveal>Start your<br />market.</h2><p data-reveal>Give your College a place to share, browse, and meet up in one familiar place.</p></div>
        <div className="market-mark" aria-hidden="true" />
        <div className="market-cta"><Link className="button button-dark" data-reveal href="/register/college">Register your College <span aria-hidden="true">↗</span></Link><p data-reveal>It takes a few minutes to apply. A Platform Admin reviews every new College.</p></div>
      </section>

      <footer className="site-footer"><SiteWordmark className="footer-wordmark" /><p>A campus-sized market.<br />A little closer to home.</p><div><Link href="/register/college">Register a College</Link><Link href="/register/member">Student sign up</Link><Link href="/login">Log in</Link></div><span className="footer-credit">A market for your campus · © 2026</span></footer>
    </main>
  );
}

import Link from "next/link";
import Image from "next/image";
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
              <Link href="/login">
                Log in <span aria-hidden="true">↗</span>
              </Link>
            </div>
            <Link
              className="button button-small header-cta"
              href="/register/college"
            >
              Register your College <span aria-hidden="true">↗</span>
            </Link>
          </div>
        </header>

        <div className="hero-copy page-gutter">
          <div className="hero-message">
            <h1 id="hero-title">
              <span data-reveal>GOOD FINDS.</span>
              <span className="headline-second" data-reveal>
                CLOSE BY.
              </span>
            </h1>
            <p className="hero-description" data-reveal>
              A place to pass things on, find what you need, and meet up just
              across campus.
            </p>
            <Link
              className="button hero-button"
              data-reveal
              href="/register/college"
            >
              Register your College
            </Link>
          </div>

          <aside
            className="campus-board"
            aria-label="Campus Board: featured listings"
          >
            <div className="campus-board-heading" data-reveal>
              <h2>Campus board</h2>
              <span>GOOD THINGS, NEARBY</span>
            </div>
            <div className="campus-board-grid">
              <article
                className="campus-listing campus-listing--bike"
                data-reveal
              >
                <Image
                  src="/images/parked-bicycle-with-graffitied-building-facade-and.jpg"
                  alt="City bicycle listed on Handover"
                  fill
                  sizes="(min-width: 1051px) 19vw, (min-width: 601px) 42vw, 44vw"
                />
                <div className="campus-listing-caption">
                  <h3>City bicycle</h3>
                  <p>Rs 8,500</p>
                </div>
              </article>
              <article
                className="campus-listing campus-listing--headphones"
                data-reveal
              >
                <Image
                  src="/images/bose-quietcomfort-25-acoustic-noise-cancelling-headphones.jpg"
                  alt="Noise cancelling headphones listed on Handover"
                  fill
                  sizes="(min-width: 1051px) 19vw, (min-width: 601px) 42vw, 44vw"
                />
                <div className="campus-listing-caption">
                  <h3>Headphones</h3>
                  <p>Rs 2,400</p>
                </div>
              </article>
              <article
                className="campus-listing campus-listing--book"
                data-reveal
              >
                <Image
                  src="/images/bodo-language-textbooks.jpg"
                  alt="Textbook listed on Handover"
                  fill
                  sizes="(min-width: 1051px) 19vw, (min-width: 601px) 42vw, 44vw"
                />
                <div className="campus-listing-caption">
                  <h3>Physics textbook</h3>
                  <p>Rs 1,200</p>
                </div>
              </article>
              <article
                className="campus-listing campus-listing--backpack"
                data-reveal
              >
                <Image
                  src="/images/plecak-hiker-50-l-himountain.jpg"
                  alt="Weekend backpack listed on Handover"
                  fill
                  sizes="(min-width: 1051px) 19vw, (min-width: 601px) 42vw, 44vw"
                />
                <div className="campus-listing-caption">
                  <h3>Field trip pack</h3>
                  <p>Rs 3,000</p>
                </div>
              </article>
            </div>
          </aside>
        </div>
      </section>

      <section
        className="market-section"
        id="market-board"
        aria-labelledby="market-title"
      >
        <div className="market-heading">
          <h2 id="market-title" data-reveal>
            Start your
            <br />
            market.
          </h2>
          <p data-reveal>
            Give your College a place to share, browse, and meet up in one
            familiar place.
          </p>
        </div>
        <div className="market-cta">
          <Link
            className="button button-dark"
            data-reveal
            href="/register/college"
          >
            Register your College <span aria-hidden="true">↗</span>
          </Link>
          <p data-reveal>
            It takes a few minutes to apply. A Platform Admin reviews every new
            College.
          </p>
        </div>
      </section>

      <footer className="site-footer">
        <SiteWordmark className="footer-wordmark" />
        <p>
          A campus-sized market.
          <br />A little closer to home.
        </p>
        <div>
          <Link href="/register/college">Register a College</Link>
          <Link href="/register/member">Student sign up</Link>
          <Link href="/login">Log in</Link>
        </div>
        <span className="footer-credit">A market for your campus · © 2026</span>
      </footer>
    </main>
  );
}

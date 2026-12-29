import Link from "next/link";
import Image from "next/image";
import { unstable_cache } from "next/cache";
import { MotionEffects } from "@/components/motion-effects";
import { SiteWordmark } from "@/components/site-wordmark";
import { listCampusBoardListings } from "@/lib/db/queries/listings";
import { formatListingPrice } from "@/lib/listing-format";

const CAMPUS_BOARD_COLLEGE_SLUG = "hetaudacitycollege";
const getCampusBoardListings = unstable_cache(
  () => listCampusBoardListings(CAMPUS_BOARD_COLLEGE_SLUG, 4),
  ["campus-board", CAMPUS_BOARD_COLLEGE_SLUG],
  { revalidate: 60 },
);

export const revalidate = 60;

export default async function Home() {
  const campusListings = await getCampusBoardListings();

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

        <div
          className={`hero-copy page-gutter${campusListings.length === 0 ? " hero-copy--single" : ""}`}
        >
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

          {campusListings.length > 0 && (
            <aside
              className="campus-board"
              aria-label="Campus Board: featured listings"
            >
              <div className="campus-board-heading" data-reveal>
                <h2>Campus board</h2>
                <span>GOOD THINGS, NEARBY</span>
              </div>
              <div className="campus-board-grid">
                {campusListings.map((listing, index) => (
                  <article className="campus-listing" data-reveal key={listing.id}>
                    <Image
                      src={listing.photo}
                      alt={listing.title}
                      fill
                      preload={index < 2}
                      sizes="(min-width: 1051px) 19vw, (min-width: 601px) 42vw, 44vw"
                    />
                    <div className="campus-listing-caption">
                      <h3>{listing.title}</h3>
                      <p>{formatListingPrice(listing.price)}</p>
                    </div>
                  </article>
                ))}
              </div>
            </aside>
          )}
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

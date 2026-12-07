import Link from "next/link";
import { MotionEffects } from "@/components/motion-effects";

const sampleListings = [
  { title: "Books for the next semester", price: "PREVIEW · Rs. 1,200", category: "BOOKS", image: "/images/bodo-language-textbooks.jpg", alt: "A selection of textbooks in Assamese", tilt: "tilt-left" },
  { title: "A bicycle ready to ride", price: "PREVIEW · Rs. 8,500", category: "CYCLES", image: "/images/parked-bicycle-with-graffitied-building-facade-and.jpg", alt: "A bicycle parked outside a painted city storefront", tilt: "tilt-right" },
  { title: "Headphones for the library", price: "PREVIEW · Rs. 2,400", category: "ELECTRONICS", image: "/images/bose-quietcomfort-25-acoustic-noise-cancelling-headphones.jpg", alt: "Over-ear headphones with a carrying case", tilt: "tilt-left" },
  { title: "Room for one more book", price: "PREVIEW · Rs. 3,000", category: "DORM & HOSTEL", image: "/images/plecak-hiker-50-l-himountain.jpg", alt: "A blue hiking backpack", tilt: "tilt-right" },
];

export default function Home() {
  return (
    <main>
      <MotionEffects />
      <section className="hero" aria-labelledby="hero-title">
        <header className="site-header page-gutter">
          <Link className="wordmark" href="/" aria-label="Campus Market home"><span className="brand-mark">C</span> CAMPUS<br />MARKET</Link>
          <nav className="main-nav" aria-label="Main navigation">
            <a href="#how-it-works">How it works</a>
            <a href="#market-board">The market</a>
          </nav>
          <div className="account-links">
            <Link href="/register/member">Student sign up</Link>
            <Link href="/login">Log in <span aria-hidden="true">↗</span></Link>
          </div>
          <Link className="button button-small header-cta" href="/register/college">Bring your College <span aria-hidden="true">↗</span></Link>
        </header>

        <div className="hero-copy page-gutter">
          <h1 id="hero-title"><span data-reveal>GOOD FINDS.</span><span className="headline-second" data-reveal>CLOSE BY.</span></h1>
          <p className="hero-description" data-reveal>A place to pass things on, find what you need, and meet up just across campus.</p>
          <Link className="button hero-button" data-reveal href="/register/college">Register your College</Link>
          <div className="hero-stamp" aria-hidden="true" />
        </div>

        <div className="hero-board page-gutter" aria-label="Sample listings preview">
          <div className="board-label" data-reveal><span>From the campus board</span><span>Example photos</span></div>
          <div className="sample-listings">
            {sampleListings.map((listing, index) => (
              <article className={`sample-listing ${listing.tilt}`} data-reveal key={listing.title}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={listing.image} alt={listing.alt} width="1280" height="960" loading={index === 0 ? "eager" : "lazy"} />
                <div className="listing-meta"><span>{listing.category.toLowerCase()}</span><strong>{listing.title}</strong><b>{listing.price}</b></div>
              </article>
            ))}
          </div>
          <p className="preview-disclaimer" data-reveal>Sample board · These are photo references, not live listings or confirmed prices.</p>
        </div>
        <div className="hero-footer page-gutter"><span>From Kathmandu to every campus</span><span>One good find at a time <b>↓</b></span></div>
      </section>

      <section className="how-section" id="how-it-works" aria-labelledby="how-title">
        <h2 id="how-title" className="section-title" data-reveal>Made for passing things on.</h2>
        <div className="steps">
          <article className="step step-one"><h3 data-reveal>List what you’re done with.</h3><p data-reveal>Books, bikes, dorm finds. Give good things another go.</p></article>
          <article className="step step-two"><h3 data-reveal>Find what your week needs.</h3><p data-reveal>Browse listings shared by people from your own College.</p></article>
          <article className="step step-three"><h3 data-reveal>Meet up. Pass it on.</h3><p data-reveal>Message the seller and arrange an easy campus handoff.</p></article>
          <article className="step step-four"><h3 data-reveal>Keep good things moving.</h3><p data-reveal>Each College has its own market, kept safe by its College Admin.</p></article>
        </div>
      </section>

      <section className="market-section" id="market-board" aria-labelledby="market-title">
        <div className="market-heading"><h2 id="market-title" data-reveal>Start your<br />market.</h2><p data-reveal>Give your College a place to share, browse, and meet up in one familiar place.</p></div>
        <div className="market-mark" aria-hidden="true" />
        <div className="market-cta"><Link className="button button-dark" data-reveal href="/register/college">Register your College <span aria-hidden="true">↗</span></Link><p data-reveal>It takes a few minutes to apply. A Platform Admin reviews every new College.</p></div>
      </section>

      <footer className="site-footer"><Link className="wordmark footer-wordmark" href="/"><span className="brand-mark">C</span> CAMPUS<br />MARKET</Link><p>A campus-sized market.<br />A little closer to home.</p><div><Link href="/register/college">Register a College</Link><Link href="/register/member">Student sign up</Link><Link href="/login">Log in</Link></div><span className="footer-credit">A market for your campus · © 2026</span><p className="photo-credits">Preview photos: <a href="https://commons.wikimedia.org/wiki/File:Bodo_language_textbooks.jpg">Bodo language textbooks</a> by SlowPhoton (<a href="https://creativecommons.org/licenses/by-sa/4.0">CC BY-SA 4.0</a>); <a href="https://commons.wikimedia.org/wiki/File:Parked_bicycle_with_graffitied_building_facade_and_doors_in_Amsterdam.jpg">parked bicycle</a> by Basile Morin (<a href="https://creativecommons.org/licenses/by-sa/4.0">CC BY-SA 4.0</a>); <a href="https://commons.wikimedia.org/wiki/File:Bose_QuietComfort_25_Acoustic_Noise_Cancelling_Headphones_with_Carry_Case.jpg">Bose headphones</a> by Florian Fuchs (<a href="https://creativecommons.org/licenses/by-sa/3.0">CC BY-SA 3.0</a>); <a href="https://commons.wikimedia.org/wiki/File:Plecak_Hiker_50_L_HiMountain.jpg">Hiker backpack</a> by WrS.tm.pl (CC0). Photos via Wikimedia Commons.</p></footer>
    </main>
  );
}

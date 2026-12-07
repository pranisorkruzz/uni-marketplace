import Link from "next/link";

export function SiteWordmark({ className }: { className?: string }) {
  return (
    <Link className={["wordmark", className].filter(Boolean).join(" ")} href="/" aria-label="Campus Market home">
      <span className="brand-mark" aria-hidden="true">C</span> CAMPUS<br />MARKET
    </Link>
  );
}

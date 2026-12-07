import Link from "next/link";

export function ListingNotice({ message, unauthorized }: { message: string; unauthorized: boolean }) {
  return <div className="listing-notice" role="alert"><p>{message}</p>{unauthorized && <Link className="button button-small" href="/login">Log in as a Member</Link>}</div>;
}

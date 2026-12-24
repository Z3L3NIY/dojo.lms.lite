"use client";
import Link from "next/link";

// On /courses the link doesn't change the URL, so nothing remounts the fields:
// reset the form to drop text that was typed but not submitted.
export function ResetFiltersLink() {
  return (
    <Link
      href="/courses"
      onClick={(event) => event.currentTarget.closest("form")?.reset()}
    >
      Скинути
    </Link>
  );
}

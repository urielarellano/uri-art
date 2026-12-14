/** Page icon with "Writing", to tell writings from art where the two are mixed. */
export function WritingBadge({ className = "" }: { className?: string }) {
  return (
    <span
      className={`inline-flex w-fit items-center gap-1 rounded bg-neutral-900/80 px-1.5 py-1 text-xs leading-none text-white ${className}`}
    >
      <svg
        viewBox="0 0 16 16"
        width="12"
        height="12"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="shrink-0"
      >
        <path d="M9.5 1.5H4a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V5L9.5 1.5ZM9.5 1.5V5H13M5.5 8h5M5.5 11h5" />
      </svg>
      Writing
    </span>
  );
}

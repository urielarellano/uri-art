"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

const pip = (cx: number, cy: number) => <circle cx={cx} cy={cy} r="1.15" fill="currentColor" stroke="none" />;

/** The icon choices. To try another, change ICON below. */
const ICONS = {
  // A die turned a little, showing three.
  die: (
    <g transform="rotate(-12 12 12)">
      <rect x="4.5" y="4.5" width="15" height="15" rx="3.5" />
      {pip(8.7, 8.7)}
      {pip(12, 12)}
      {pip(15.3, 15.3)}
    </g>
  ),
  // Crossing arrows, like a music app's shuffle button.
  shuffle: <path d="M3 7h3.5c2 0 3.2.9 4.3 2.6l2.4 4.8c1.1 1.7 2.3 2.6 4.3 2.6H21M3 17h3.5c1.4 0 2.4-.4 3.2-1.2M14.3 8.2C15.1 7.4 16.1 7 17.5 7H21M18 4l3 3-3 3M18 14l3 3-3 3" />,
};
const ICON: keyof typeof ICONS = "die";

/** Dice in the header: opens a random artwork or post (never the one you're on). */
export function SurpriseButton({ className = "" }: { className?: string }) {
  const router = useRouter();
  const [rolling, setRolling] = useState(false);

  const roll = async () => {
    if (rolling) return;
    setRolling(true);
    try {
      const here = decodeURIComponent(window.location.pathname);
      const res = await fetch(`/api/surprise?not=${encodeURIComponent(here)}`, { cache: "no-store" });
      const { href } = (await res.json()) as { href: string | null };
      if (href) router.push(href);
    } catch {
      // Offline or the site is down: the button just does nothing.
    } finally {
      setRolling(false);
    }
  };

  return (
    <button
      type="button"
      onClick={roll}
      aria-label="Surprise me: open a random piece"
      className={`group relative -m-2 inline-flex self-center p-2 text-neutral-500 hover:text-neutral-900 ${className}`}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        width="18"
        height="18"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        // A quick tumble while it picks.
        className={rolling ? "animate-spin [animation-duration:600ms] motion-reduce:animate-none" : ""}
      >
        {ICONS[ICON]}
      </svg>
      {/* Label under the die. Hover only happens with a mouse (Tailwind's hover
          needs a device that can hover), so phones never show it; keyboard focus does. */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-full left-1/2 mt-2 -translate-x-1/2 -translate-y-1 whitespace-nowrap rounded bg-neutral-900 px-2.5 py-1 text-[0.8125rem] text-white opacity-0 transition-[opacity,translate] duration-150 group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100"
      >
        Surprise me
        {/* The bubble's point, aimed up at the die. */}
        <span className="absolute bottom-full left-1/2 -translate-x-1/2 border-x-[6px] border-b-[6px] border-x-transparent border-b-neutral-900" />
      </span>
    </button>
  );
}

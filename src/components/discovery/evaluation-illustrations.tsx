import React from "react";

interface IllustrationProps {
  className?: string;
}

/**
 * Step 2: Three industry experts (two behind, one centered in front with an orange tie).
 */
export function IndustryExpertIllustration({ className = "w-[62%] h-[62%]" }: IllustrationProps) {
  return (
    <svg
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Left background person */}
      <circle cx="32" cy="44" r="11" className="fill-slate-500 dark:fill-slate-400" />
      <path
        d="M14 88C14 74 22 66 32 66C42 66 50 74 50 88V92H14V88Z"
        className="fill-slate-500 dark:fill-slate-400"
      />

      {/* Right background person */}
      <circle cx="88" cy="44" r="11" className="fill-slate-500 dark:fill-slate-400" />
      <path
        d="M70 88C70 74 78 66 88 66C98 66 106 74 106 88V92H70V88Z"
        className="fill-slate-500 dark:fill-slate-400"
      />

      {/* Center foreground professional */}
      <circle
        cx="60"
        cy="38"
        r="14"
        className="fill-slate-800 dark:fill-slate-100 stroke-sky-100 dark:stroke-slate-900"
        strokeWidth="3"
      />
      <path
        d="M34 96C34 77 45 66 60 66C75 66 86 77 86 96C86 98.5 84 100 81.5 100H38.5C36 100 34 98.5 34 96Z"
        className="fill-slate-800 dark:fill-slate-100 stroke-sky-100 dark:stroke-slate-900"
        strokeWidth="3"
      />
      {/* Shirt V-neck */}
      <path
        d="M52 67L60 79L68 67H52Z"
        className="fill-white dark:fill-slate-800"
      />
      {/* Orange tie */}
      <path d="M58 69H62L63.5 86L60 91L56.5 86L58 69Z" fill="#ff6600" />
    </svg>
  );
}

/**
 * Step 3: Document with text lines and a magnifying glass (orange lens ring) over its corner.
 */
export function DueDiligenceIllustration({ className = "w-[62%] h-[62%]" }: IllustrationProps) {
  return (
    <svg
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Document body */}
      <rect
        x="24"
        y="18"
        width="58"
        height="76"
        rx="10"
        className="fill-white dark:fill-slate-800 stroke-slate-700 dark:stroke-slate-200"
        strokeWidth="3.5"
      />
      {/* Text lines */}
      <rect x="35" y="34" width="24" height="5" rx="2.5" fill="#ff6600" />
      <rect
        x="35"
        y="47"
        width="36"
        height="4.5"
        rx="2.25"
        className="fill-slate-400 dark:fill-slate-400"
      />
      <rect
        x="35"
        y="58"
        width="32"
        height="4.5"
        rx="2.25"
        className="fill-slate-400 dark:fill-slate-400"
      />
      <rect
        x="35"
        y="69"
        width="22"
        height="4.5"
        rx="2.25"
        className="fill-slate-300 dark:fill-slate-500"
      />

      {/* Magnifying glass handle */}
      <path
        d="M84 82L98 96"
        className="stroke-slate-800 dark:stroke-slate-100"
        strokeWidth="7"
        strokeLinecap="round"
      />
      {/* Magnifying glass lens */}
      <circle
        cx="72"
        cy="70"
        r="17"
        className="fill-amber-50/90 dark:fill-slate-900/90"
        stroke="#ff6600"
        strokeWidth="5"
      />
      {/* Lens glare */}
      <path
        d="M64 63C66 60.5 69 59.5 72 59.5"
        stroke="#ff6600"
        strokeWidth="2.5"
        strokeLinecap="round"
        opacity="0.65"
      />
    </svg>
  );
}

/**
 * Step 4: Browser window (3 dots) containing an orange megaphone, sound lines, and two grey content lines.
 */
export function FinalResultIllustration({ className = "w-[62%] h-[62%]" }: IllustrationProps) {
  return (
    <svg
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Browser window */}
      <rect
        x="16"
        y="24"
        width="88"
        height="72"
        rx="11"
        className="fill-white dark:fill-slate-800 stroke-slate-700 dark:stroke-slate-200"
        strokeWidth="3.5"
      />
      {/* Title bar divider */}
      <path
        d="M16 41H104"
        className="stroke-slate-300 dark:stroke-slate-600"
        strokeWidth="2.5"
      />
      {/* Three window dots */}
      <circle cx="28" cy="32.5" r="2.8" fill="#ff6600" />
      <circle cx="37" cy="32.5" r="2.8" className="fill-slate-400 dark:fill-slate-400" />
      <circle cx="46" cy="32.5" r="2.8" className="fill-slate-300 dark:fill-slate-500" />

      {/* Orange megaphone inside window */}
      <path
        d="M32 61L54 51V73L32 64V61Z"
        fill="#ff6600"
      />
      <rect x="27" y="59" width="7" height="7" rx="2.5" className="fill-slate-700 dark:fill-slate-200" />
      <path
        d="M35 65L38 75"
        className="stroke-slate-700 dark:stroke-slate-200"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      {/* Small sound lines */}
      <path
        d="M59 56L64 53M60 62H66M59 68L64 71"
        stroke="#ff6600"
        strokeWidth="2.5"
        strokeLinecap="round"
      />

      {/* Two grey content lines */}
      <rect
        x="72"
        y="56"
        width="22"
        height="4.5"
        rx="2.25"
        className="fill-slate-400 dark:fill-slate-400"
      />
      <rect
        x="72"
        y="66"
        width="16"
        height="4.5"
        rx="2.25"
        className="fill-slate-300 dark:fill-slate-500"
      />
      <rect
        x="28"
        y="82"
        width="64"
        height="4.5"
        rx="2.25"
        className="fill-slate-200 dark:fill-slate-600"
      />
    </svg>
  );
}

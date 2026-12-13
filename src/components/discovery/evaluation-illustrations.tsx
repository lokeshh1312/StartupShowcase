import React from "react";

interface IllustrationProps {
  className?: string;
}

/**
 * Step 1: Friendly techie man wearing glasses and a headset with an orange ear cup & mic boom.
 */
export function LuluTechieIllustration({ className = "w-[62%] h-[62%]" }: IllustrationProps) {
  return (
    <svg
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Floating tech spark / circuit dots near shoulders */}
      <circle cx="19" cy="64" r="3" fill="#ff6600" />
      <circle cx="13" cy="76" r="2" fill="#ff6600" opacity="0.7" />
      <circle cx="101" cy="62" r="3" fill="#ff6600" />
      <circle cx="107" cy="75" r="2" fill="#ff6600" opacity="0.7" />
      <path
        d="M19 64L13 76M101 62L107 75"
        stroke="#ff6600"
        strokeWidth="2"
        strokeLinecap="round"
        opacity="0.5"
      />

      {/* Hoodie / collared top */}
      <path
        d="M25 104C25 86 40 77 60 77C80 77 95 86 95 104C95 106.5 93 108 90.5 108H29.5C27 108 25 106.5 25 104Z"
        className="fill-slate-700 dark:fill-slate-300"
      />
      {/* Collar / neckline */}
      <path
        d="M46 78L60 90L74 78"
        className="fill-slate-200 dark:fill-slate-700"
      />
      <path
        d="M45 78L60 91L75 78"
        className="stroke-slate-500 dark:stroke-slate-400"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Neck */}
      <rect
        x="52"
        y="66"
        width="16"
        height="15"
        rx="7"
        className="fill-amber-200 dark:fill-amber-300/90"
      />

      {/* Headset band */}
      <path
        d="M32 52C32 33 44 20 60 20C76 20 88 33 88 52"
        className="stroke-slate-800 dark:stroke-slate-100"
        strokeWidth="5"
        strokeLinecap="round"
      />

      {/* Face */}
      <rect
        x="37"
        y="28"
        width="46"
        height="44"
        rx="21"
        className="fill-amber-100 dark:fill-amber-200"
      />

      {/* Short modern hair */}
      <path
        d="M36 44C36 29 46 21 60 21C74 21 84 29 84 42C80 35 72 33 61 33C49 33 41 37 36 44Z"
        className="fill-slate-800 dark:fill-slate-900"
      />
      <path
        d="M46 24C52 19 64 19 72 24"
        className="stroke-slate-800 dark:stroke-slate-900"
        strokeWidth="5"
        strokeLinecap="round"
      />

      {/* Left ear cup (subtle) */}
      <rect
        x="28"
        y="44"
        width="10"
        height="18"
        rx="5"
        className="fill-slate-700 dark:fill-slate-200"
      />

      {/* Right ear cup (brand orange) */}
      <rect x="82" y="43" width="11" height="20" rx="5.5" fill="#ff6600" />
      {/* Thin microphone boom */}
      <path
        d="M87 60C86 68 78 70 67 68"
        className="stroke-slate-800 dark:stroke-slate-100"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <circle cx="65" cy="68" r="2.8" fill="#ff6600" />

      {/* Rectangular glasses */}
      <rect
        x="41"
        y="44"
        width="16"
        height="11"
        rx="3"
        className="fill-white/75 dark:fill-slate-900/50 stroke-slate-800 dark:stroke-slate-900"
        strokeWidth="2.6"
      />
      <rect
        x="63"
        y="44"
        width="16"
        height="11"
        rx="3"
        className="fill-white/75 dark:fill-slate-900/50 stroke-slate-800 dark:stroke-slate-900"
        strokeWidth="2.6"
      />
      <path
        d="M57 49H63"
        className="stroke-slate-800 dark:stroke-slate-900"
        strokeWidth="2.6"
        strokeLinecap="round"
      />

      {/* Eyes */}
      <circle cx="49" cy="49.5" r="2" className="fill-slate-800 dark:fill-slate-900" />
      <circle cx="71" cy="49.5" r="2" className="fill-slate-800 dark:fill-slate-900" />

      {/* Small friendly smile */}
      <path
        d="M53 60C56 63.5 64 63.5 67 60"
        className="stroke-slate-800 dark:stroke-slate-900"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </svg>
  );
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

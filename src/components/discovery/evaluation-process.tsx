import React from "react";
import Image from "next/image";
import Link from "next/link";
import {
  DueDiligenceIllustration,
  FinalResultIllustration,
  IndustryExpertIllustration,
} from "./evaluation-illustrations";

interface ProcessStep {
  number: number;
  pill: string;
  caption: string;
  circleClasses: string;
  pillClasses: string;
  illustration: React.ReactNode;
}

const BEAD_COUNT = 11;
const ARROW_OFFSETS = ["0s", "-1.15s", "-2.3s"];

function LuluPhotoAvatar() {
  return (
    <>
      {/* Soft pulsing blurred glow behind the ring */}
      <span
        aria-hidden="true"
        data-lulu-effect="glow"
        className="pointer-events-none absolute -inset-[11px] rounded-full lulu-conic-gradient lulu-glow blur-[14px]"
      />

      {/* Rotating 3px masked conic gradient ring outside the circle edge */}
      <span
        aria-hidden="true"
        data-lulu-effect="ring"
        className="pointer-events-none absolute -inset-[7px] rounded-full p-[3px] lulu-conic-gradient lulu-ring lulu-ring-mask"
      />

      {/* Two orbiting spark dots (cyan & brand orange) */}
      <span
        aria-hidden="true"
        data-lulu-effect="sparks"
        className="pointer-events-none absolute -inset-[6px] rounded-full lulu-sparks-orbit"
      >
        <span className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[5px] h-[5px] rounded-full bg-[#22d3ee] shadow-[0_0_8px_2px_rgba(34,211,238,0.9)]" />
        <span className="absolute bottom-0 left-1/2 -translate-x-1/2 translate-y-1/2 w-[5px] h-[5px] rounded-full bg-[#ff6600] shadow-[0_0_8px_2px_rgba(255,102,0,0.9)]" />
      </span>

      {/* Clipped photo circle with breathing drift, scan sweep, and subtle flicker */}
      <span className="relative block w-full h-full rounded-full overflow-hidden bg-slate-900">
        <Image
          src="/lulu/lulu-avatar.webp"
          width={480}
          height={480}
          alt=""
          sizes="(min-width: 1024px) 130px, (min-width: 768px) 94px, 106px"
          className="w-full h-full rounded-full object-cover object-center lulu-breathe"
        />
        <span
          aria-hidden="true"
          data-lulu-effect="scan"
          className="pointer-events-none absolute inset-0 overflow-hidden rounded-full"
        >
          <span className="block w-full h-[18%] bg-gradient-to-b from-transparent via-cyan-200/45 to-transparent mix-blend-screen lulu-scan" />
        </span>
        <span
          aria-hidden="true"
          data-lulu-effect="flicker"
          className="pointer-events-none absolute inset-0 rounded-full bg-sky-400 mix-blend-screen lulu-flicker"
        />
      </span>
    </>
  );
}

const STEPS: ProcessStep[] = [
  {
    number: 1,
    pill: "Lulu",
    caption: "AI Screening",
    circleClasses: "",
    pillClasses:
      "bg-orange-100 dark:bg-orange-500/15 border border-orange-200/90 dark:border-orange-500/25 text-orange-950 dark:text-orange-200 shadow-xs dark:shadow-none",
    illustration: <LuluPhotoAvatar />,
  },
  {
    number: 2,
    pill: "Industry Expert",
    caption: "Screening Round",
    circleClasses:
      "bg-[radial-gradient(circle_at_35%_30%,#f0f9ff,#cde8fe)] dark:bg-[radial-gradient(circle_at_35%_30%,rgba(56,189,248,0.22),rgba(56,189,248,0.08))] ring-1 ring-sky-200/90 dark:ring-sky-400/25 shadow-[0_8px_24px_-6px_rgba(56,189,248,0.20)] dark:shadow-[0_0_28px_-4px_rgba(56,189,248,0.28)]",
    pillClasses:
      "bg-sky-100 dark:bg-sky-500/15 border border-sky-200/90 dark:border-sky-500/25 text-sky-950 dark:text-sky-200 shadow-xs dark:shadow-none",
    illustration: <IndustryExpertIllustration />,
  },
  {
    number: 3,
    pill: "Due Diligence",
    caption: "Verify & Validate",
    circleClasses:
      "bg-[radial-gradient(circle_at_35%_30%,#fefce8,#fde68a)] dark:bg-[radial-gradient(circle_at_35%_30%,rgba(250,204,21,0.20),rgba(250,204,21,0.07))] ring-1 ring-amber-200/90 dark:ring-amber-400/25 shadow-[0_8px_24px_-6px_rgba(245,158,11,0.20)] dark:shadow-[0_0_28px_-4px_rgba(250,204,21,0.24)]",
    pillClasses:
      "bg-amber-100 dark:bg-amber-500/15 border border-amber-200/90 dark:border-amber-500/25 text-amber-950 dark:text-amber-200 shadow-xs dark:shadow-none",
    illustration: <DueDiligenceIllustration />,
  },
  {
    number: 4,
    pill: "Final Result",
    caption: "Featured on Platform",
    circleClasses:
      "bg-[radial-gradient(circle_at_35%_30%,#ecfdf5,#bbf7d0)] dark:bg-[radial-gradient(circle_at_35%_30%,rgba(52,211,153,0.22),rgba(52,211,153,0.08))] ring-1 ring-emerald-200/90 dark:ring-emerald-400/25 shadow-[0_8px_24px_-6px_rgba(16,185,129,0.20)] dark:shadow-[0_0_28px_-4px_rgba(52,211,153,0.28)]",
    pillClasses:
      "bg-emerald-100 dark:bg-emerald-500/15 border border-emerald-200/90 dark:border-emerald-500/25 text-emerald-950 dark:text-emerald-200 shadow-xs dark:shadow-none",
    illustration: <FinalResultIllustration />,
  },
];

function LedStripArrow({ offset }: { offset: string }) {
  return (
    <div
      aria-hidden="true"
      data-led-arrow="true"
      style={{ "--arrow-offset": offset } as React.CSSProperties}
      className="pointer-events-none select-none flex flex-col md:flex-row items-center justify-center gap-[2px] lg:gap-[2px] xl:gap-[3px] my-2 md:my-0 md:mx-2.5 lg:mx-2.5 xl:mx-6 md:mt-[57px] lg:mt-[79px] shrink-0"
    >
      {Array.from({ length: BEAD_COUNT }).map((_, i) => (
        <span
          key={i}
          data-led-bead="true"
          style={{ "--i": i } as React.CSSProperties}
          className="led-bead block rounded-full w-1 h-1 md:w-1 md:h-1 lg:w-[7px] lg:h-1 xl:w-2 xl:h-1"
        />
      ))}
      <svg
        viewBox="0 0 10 12"
        width="10"
        height="12"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        style={{ "--i": BEAD_COUNT } as React.CSSProperties}
        className="led-arrowhead shrink-0 rotate-90 md:rotate-0 mt-[1px] md:mt-0 md:ml-[1px]"
      >
        <path
          d="M2 1.5L8 6L2 10.5"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

function StepBody({
  step,
  interactive = false,
}: {
  step: ProcessStep;
  interactive?: boolean;
}) {
  return (
    <>
      {/* Overlapping orange gradient number badge */}
      <span
        aria-hidden="true"
        className="relative z-10 -mb-4 inline-flex items-center justify-center w-8 h-8 lg:w-9 lg:h-9 rounded-full bg-gradient-to-br from-[#ff7b1a] to-[#e65c00] text-white text-xs sm:text-sm font-bold ring-2 ring-white dark:ring-[#0e0d0d] shadow-sm"
      >
        {step.number}
      </span>

      {/* Big tinted circle with radial gradient, inner ring, and outer glow */}
      <div
        className={`relative flex items-center justify-center w-[106px] h-[106px] md:w-[94px] md:h-[94px] lg:w-[130px] lg:h-[130px] rounded-full ${step.circleClasses} ${interactive
          ? "transition-[transform,box-shadow] duration-200 group-hover:-translate-y-1.5 group-hover:scale-[1.03] group-focus-visible:-translate-y-1.5 group-focus-visible:scale-[1.03] motion-reduce:transform-none motion-reduce:transition-none"
          : ""
          }`}
      >
        {step.illustration}
      </div>

      {/* Pill label */}
      <span
        className={`relative z-10 mt-4 inline-flex items-center justify-center rounded-full px-4 py-1 md:px-3 md:py-1 lg:px-4 lg:py-1.5 text-xs md:text-[11px] lg:text-xs font-bold whitespace-nowrap ${step.pillClasses}`}
      >
        {step.pill}
      </span>

      {/* Caption */}
      <span className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
        {step.caption}
      </span>
    </>
  );
}

export function EvaluationProcess() {
  return (
    <section
      aria-label="Startup evaluation process"
      className="w-full max-w-[1150px] mx-auto mt-8 sm:mt-10 pt-2"
    >
      <div className="flex flex-col md:flex-row items-center md:items-start justify-center gap-1 md:gap-0">
        {STEPS.map((step, index) => (
          <React.Fragment key={step.number}>
            {step.number === 1 ? (
              <Link
                href="/meet-lulu"
                aria-label="Lulu AI Screening: meet Lulu"
                className="group relative flex flex-col items-center text-center focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-4 rounded-2xl"
              >
                <span className="pointer-events-none absolute -top-9 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[11px] font-semibold px-3 py-1 shadow-md opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-150 z-20 [@media(hover:none)]:hidden">
                  Lulu AI Screening
                </span>
                <StepBody step={step} interactive />
                <span className="hidden [@media(hover:none)]:inline-flex mt-1.5 rounded-full bg-orange-50 dark:bg-orange-500/15 border border-orange-200 dark:border-orange-500/30 px-2.5 py-0.5 text-[11px] font-medium text-orange-700 dark:text-orange-300">
                  Tap to meet Lulu
                </span>
              </Link>
            ) : (
              <div className="flex flex-col items-center text-center">
                <StepBody step={step} />
              </div>
            )}

            {index < STEPS.length - 1 && (
              <LedStripArrow offset={ARROW_OFFSETS[index] ?? "0s"} />
            )}
          </React.Fragment>
        ))}
      </div>
    </section>
  );
}

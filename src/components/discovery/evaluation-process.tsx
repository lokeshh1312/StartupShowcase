import React from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowRight,
  Bot,
  FileSearch,
  Megaphone,
  Users,
} from "lucide-react";

interface ProcessStep {
  number: number;
  pill: string;
  caption: string;
  circleClasses: string;
  pillClasses: string;
  icon: React.ReactNode;
}

const STEPS: ProcessStep[] = [
  {
    number: 1,
    pill: "Lulu",
    caption: "AI Screening",
    circleClasses:
      "bg-orange-100/90 dark:bg-orange-500/15 border border-orange-200/80 dark:border-orange-500/25",
    pillClasses:
      "bg-orange-100 dark:bg-orange-500/15 border border-orange-200/80 dark:border-orange-500/25 text-orange-950 dark:text-orange-200",
    icon: (
      <Bot
        className="w-10 h-10 sm:w-8 sm:h-8 lg:w-12 lg:h-12 text-slate-800 dark:text-slate-100"
        aria-hidden="true"
      />
    ),
  },
  {
    number: 2,
    pill: "Industry Expert",
    caption: "Screening Round",
    circleClasses:
      "bg-sky-100/90 dark:bg-sky-500/15 border border-sky-200/80 dark:border-sky-500/25",
    pillClasses:
      "bg-sky-100 dark:bg-sky-500/15 border border-sky-200/80 dark:border-sky-500/25 text-sky-950 dark:text-sky-200",
    icon: (
      <Users
        className="w-10 h-10 sm:w-8 sm:h-8 lg:w-12 lg:h-12 text-slate-800 dark:text-slate-100"
        aria-hidden="true"
      />
    ),
  },
  {
    number: 3,
    pill: "Due Diligence",
    caption: "Verify & Validate",
    circleClasses:
      "bg-amber-100/90 dark:bg-amber-500/15 border border-amber-200/80 dark:border-amber-500/25",
    pillClasses:
      "bg-amber-100 dark:bg-amber-500/15 border border-amber-200/80 dark:border-amber-500/25 text-amber-950 dark:text-amber-200",
    icon: (
      <FileSearch
        className="w-10 h-10 sm:w-8 sm:h-8 lg:w-12 lg:h-12 text-slate-800 dark:text-slate-100"
        aria-hidden="true"
      />
    ),
  },
  {
    number: 4,
    pill: "Final Result",
    caption: "Featured on Platform",
    circleClasses:
      "bg-emerald-100/90 dark:bg-emerald-500/15 border border-emerald-200/80 dark:border-emerald-500/25",
    pillClasses:
      "bg-emerald-100 dark:bg-emerald-500/15 border border-emerald-200/80 dark:border-emerald-500/25 text-emerald-950 dark:text-emerald-200",
    icon: (
      <Megaphone
        className="w-10 h-10 sm:w-8 sm:h-8 lg:w-12 lg:h-12 text-slate-800 dark:text-slate-100"
        aria-hidden="true"
      />
    ),
  },
];

function StepBody({
  step,
  interactive = false,
}: {
  step: ProcessStep;
  interactive?: boolean;
}) {
  return (
    <>
      {/* Overlapping orange number badge */}
      <span
        aria-hidden="true"
        className="relative z-10 -mb-3.5 inline-flex items-center justify-center w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#ff6600] text-white text-xs sm:text-sm font-bold shadow-xs"
      >
        {step.number}
      </span>

      {/* Big tinted circle */}
      <div
        className={`relative flex items-center justify-center w-[120px] h-[120px] sm:w-[100px] sm:h-[100px] lg:w-[150px] lg:h-[150px] rounded-full shadow-2xs ${step.circleClasses} ${
          interactive
            ? "transition-transform duration-200 group-hover:-translate-y-1 group-hover:scale-[1.03] group-focus-visible:-translate-y-1 group-focus-visible:scale-[1.03] motion-reduce:transform-none"
            : ""
        }`}
      >
        {step.icon}
      </div>

      {/* Pill label */}
      <span
        className={`mt-3 inline-flex items-center justify-center rounded-full px-3.5 py-1 sm:px-3 sm:py-0.5 lg:px-4 lg:py-1 text-xs sm:text-[11px] lg:text-xs font-bold whitespace-nowrap ${step.pillClasses}`}
      >
        {step.pill}
      </span>

      {/* Caption */}
      <span className="mt-1 text-xs text-slate-500 dark:text-slate-400">
        {step.caption}
      </span>
    </>
  );
}

export function EvaluationProcess() {
  return (
    <section
      aria-label="Startup evaluation process"
      className="w-full max-w-[1000px] mx-auto mt-8 sm:mt-10 pt-2"
    >
      <div className="flex flex-col sm:flex-row items-center sm:items-start justify-center gap-1 sm:gap-2 lg:gap-4">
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
              <>
                <ArrowDown
                  className="sm:hidden w-5 h-5 text-[#ff6600] my-1.5 shrink-0"
                  aria-hidden="true"
                />
                <ArrowRight
                  className="hidden sm:block w-5 h-5 lg:w-6 lg:h-6 text-[#ff6600] shrink-0 sm:mt-[54px] lg:mt-[78px]"
                  aria-hidden="true"
                />
              </>
            )}
          </React.Fragment>
        ))}
      </div>
    </section>
  );
}

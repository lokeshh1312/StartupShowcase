import React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Calculator,
  ExternalLink,
  Megaphone,
  Palette,
  Rocket,
  Target,
  TrendingUp,
  Users,
  Workflow,
} from "lucide-react";
import type { Metadata } from "next";
import { createMetadata } from "@/lib/seo";

export const metadata: Metadata = createMetadata({
  title: "Meet Lulu | Startup Showcase Global",
  description:
    "Meet Lulu, the AI-assisted evaluation behind Startup Showcase Global, powered by the Founder Skill framework.",
  path: "/meet-lulu",
});

const EVALUATION_SKILLS = [
  {
    title: "Founder Board",
    description: "Founder capabilities, leadership and execution assessment.",
    icon: Users,
  },
  {
    title: "Market Research",
    description: "Market opportunity, customer segments and demand.",
    icon: TrendingUp,
  },
  {
    title: "Competitor Analysis",
    description: "Competitive landscape and differentiation.",
    icon: Target,
  },
  {
    title: "CFO Analysis",
    description: "Financial viability, pricing and unit economics.",
    icon: Calculator,
  },
  {
    title: "Marketing Strategy",
    description: "Customer acquisition and go-to-market strategy.",
    icon: Megaphone,
  },
  {
    title: "Branding & Positioning",
    description: "Brand differentiation and value proposition.",
    icon: Palette,
  },
  {
    title: "Operations Analysis",
    description: "Business operations and execution readiness.",
    icon: Workflow,
  },
  {
    title: "Launch & Growth",
    description: "Launch readiness, scalability and growth potential.",
    icon: Rocket,
  },
];

const EVALUATION_STEPS = [
  {
    number: 1,
    title: "Data Collection",
    description:
      "Collects startup applications, pitch decks, financial information and product details.",
  },
  {
    number: 2,
    title: "AI-Powered Analysis",
    description:
      "Applies relevant Founder Skill capabilities to analyze the submitted information.",
  },
  {
    number: 3,
    title: "Multi-Dimensional Assessment",
    description:
      "Evaluates business, market, product, financial and founder capabilities.",
  },
  {
    number: 4,
    title: "Scoring & Insights",
    description:
      "Generates structured evaluation scores, strengths, weaknesses and risk indicators.",
  },
  {
    number: 5,
    title: "Initial Shortlisting",
    description:
      "Recommends promising startups for review by the Startup Showcase Global team.",
  },
];

const SAMPLE_SCORES = [
  { label: "Market Opportunity", score: 90 },
  { label: "Product Innovation", score: 85 },
  { label: "Business Model", score: 80 },
  { label: "Financial Viability", score: 75 },
  { label: "Founder & Team", score: 82 },
];

export default function MeetLuluPage() {
  return (
    <div className="relative isolate min-h-screen">
      <div className="relative max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
        {/* Back button */}
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-500 rounded-sm"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Home</span>
          </Link>
        </div>

        {/* Header */}
        <div>
          <h1 className="text-[30px] sm:text-[36px] font-semibold leading-[1.15] text-slate-900 dark:text-white tracking-tight">
            Meet Lulu
          </h1>
        </div>

        {/* Content */}
        <div className="relative bg-white/90 dark:bg-white/[0.03] border border-slate-200/90 dark:border-white/10 rounded-3xl p-6 sm:p-10 shadow-xs backdrop-blur-md space-y-8 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
          <section className="space-y-3">
            <p className="text-base sm:text-lg font-semibold text-slate-900 dark:text-white">
              The Intelligence Behind Startup Evaluation
            </p>
            <p>
              Lulu combines advanced AI reasoning with the Founder Skill framework
              to assess startups across business strategy, market opportunities,
              financial viability, product innovation and founder capabilities.
            </p>
          </section>

          <section className="space-y-3 border-t border-slate-100 dark:border-white/5 pt-6">
            <h2 className="text-[22px] sm:text-[24px] font-semibold leading-snug text-slate-900 dark:text-white">
              Founder Skill Framework
            </h2>
            <p>Powered by the Founder Skill framework by Jake Schincariol.</p>
            <p>
              Lulu uses specialized business-analysis skills inspired by the
              framework to evaluate startups from multiple professional
              perspectives.
            </p>
          </section>

          <section className="space-y-4 border-t border-slate-100 dark:border-white/5 pt-6">
            <h2 className="text-[22px] sm:text-[24px] font-semibold leading-snug text-slate-900 dark:text-white">
              Lulu&apos;s specialized evaluation skills
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {EVALUATION_SKILLS.map((skill) => {
                const Icon = skill.icon;
                return (
                  <div
                    key={skill.title}
                    className="flex items-start gap-3.5 p-4 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] min-w-0"
                  >
                    <div className="w-9 h-9 rounded-xl bg-orange-100 dark:bg-orange-500/15 border border-orange-200/80 dark:border-orange-500/25 text-[#ff6600] flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        {skill.title}
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-snug">
                        {skill.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              These are capability groupings, not separate trained AI models.
            </p>
          </section>

          <section className="space-y-4 border-t border-slate-100 dark:border-white/5 pt-6">
            <h2 className="text-[22px] sm:text-[24px] font-semibold leading-snug text-slate-900 dark:text-white">
              How Lulu evaluates startups
            </h2>
            <ol className="space-y-3">
              {EVALUATION_STEPS.map((step) => (
                <li key={step.number} className="flex items-start gap-3.5">
                  <span
                    aria-hidden="true"
                    className="w-7 h-7 rounded-full bg-[#ff6600] text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5"
                  >
                    {step.number}
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      {step.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-0.5">
                      {step.description}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <section className="space-y-4 border-t border-slate-100 dark:border-white/5 pt-6">
            <h2 className="text-[22px] sm:text-[24px] font-semibold leading-snug text-slate-900 dark:text-white">
              Sample Lulu Evaluation Report
            </h2>
            <p>Here is what founders can expect from the AI evaluation.</p>

            <div className="rounded-2xl border border-slate-200/90 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  Sample Startup Assessment
                </h3>
                <span className="inline-flex items-center rounded-full bg-orange-100 dark:bg-orange-500/15 border border-orange-200/80 dark:border-orange-500/30 px-2.5 py-0.5 text-xs font-semibold text-orange-800 dark:text-orange-300">
                  Illustrative
                </span>
              </div>

              <div>
                <div className="text-3xl font-bold text-slate-900 dark:text-white tabular-nums">
                  82/100
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Overall AI assessment
                </p>
              </div>

              <div className="space-y-3">
                {SAMPLE_SCORES.map((row) => (
                  <div key={row.label} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {row.label}
                      </span>
                      <span className="font-semibold text-slate-900 dark:text-white tabular-nums shrink-0">
                        {row.score}/100
                      </span>
                    </div>
                    <div
                      role="progressbar"
                      aria-label={`${row.label} score`}
                      aria-valuenow={row.score}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      className="w-full h-2 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden"
                    >
                      <div
                        className="h-full rounded-full bg-[#ff6600]"
                        style={{ width: `${row.score}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-200/70 dark:border-white/10">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  AI-generated insights
                </h4>
                <ul className="list-disc pl-5 space-y-1 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                  <li>Strong market opportunity.</li>
                  <li>Clear product differentiation.</li>
                  <li>Financial assumptions require further validation.</li>
                  <li>Potential for business scalability.</li>
                </ul>
              </div>

              <p className="text-xs text-slate-500 dark:text-slate-400">
                Illustrative example only. It is not a real startup or a real
                score.
              </p>
            </div>
          </section>

          <section className="space-y-3 border-t border-slate-100 dark:border-white/5 pt-6">
            <h2 className="text-[22px] sm:text-[24px] font-semibold leading-snug text-slate-900 dark:text-white">
              Transparency &amp; Disclaimer
            </h2>
            <ul className="list-disc pl-5 space-y-2 text-slate-700 dark:text-slate-300">
              <li>
                Lulu provides AI-assisted initial evaluation, not investment
                advice.
              </li>
              <li>
                AI scores are preliminary assessments, not guarantees of
                success.
              </li>
              <li>Human experts conduct subsequent evaluation.</li>
              <li>
                Final selection decisions are made by the authorized selection
                committee.
              </li>
              <li>
                Founder Skill is an external framework created by Jake
                Schincariol. Startup Showcase Global acknowledges its creator
                and source.
              </li>
            </ul>
            <p className="pt-2 text-xs sm:text-sm">
              Official framework reference:{" "}
              <a
                href="https://github.com/Jakeschincariol/founder-skill"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-brand-600 dark:text-brand-400 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-500 rounded-sm"
              >
                <span>Founder Skill - Jake Schincariol on GitHub</span>
                <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              </a>
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}

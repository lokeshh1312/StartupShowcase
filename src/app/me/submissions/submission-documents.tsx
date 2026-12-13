"use client";

import React, { useState } from "react";
import { Download, FileText } from "lucide-react";
import { getStartupDocumentLinksAction } from "@/server/actions";
import { formatDocumentSize } from "@/lib/documents";

interface SubmissionDocumentsProps {
  startupId: string;
  hasPitchDeck: boolean;
  hasFinancialProjection: boolean;
  supportingDocs: Array<{ name: string; size: number }>;
}

export function SubmissionDocuments({
  startupId,
  hasPitchDeck,
  hasFinancialProjection,
  supportingDocs,
}: SubmissionDocumentsProps) {
  const [loadingKind, setLoadingKind] = useState<string | null>(null);
  const [error, setError] = useState("");

  if (!hasPitchDeck && !hasFinancialProjection && supportingDocs.length === 0) {
    return null;
  }

  const handleDownload = async (
    kind: "pitch_deck" | "financial_projection" | "supporting",
    supportingIndex?: number
  ) => {
    const key =
      kind === "supporting" ? `supporting-${supportingIndex}` : kind;
    setLoadingKind(key);
    setError("");

    try {
      const res = await getStartupDocumentLinksAction(startupId);
      if ("error" in res) {
        setError(res.error);
        return;
      }

      let targetUrl: string | null = null;
      if (kind === "pitch_deck") {
        targetUrl = res.pitchDeckUrl;
      } else if (kind === "financial_projection") {
        targetUrl = res.financialProjectionUrl;
      } else if (
        typeof supportingIndex === "number" &&
        res.supportingDocs[supportingIndex]
      ) {
        targetUrl = res.supportingDocs[supportingIndex].url;
      }

      if (!targetUrl) {
        setError("Could not generate download link for this file.");
        return;
      }

      window.open(targetUrl, "_blank", "noopener,noreferrer");
    } catch {
      setError("Failed to fetch download link. Please try again.");
    } finally {
      setLoadingKind(null);
    }
  };

  return (
    <div className="pt-2 space-y-2 border-t border-slate-200/70 dark:border-white/10">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
        Confidential Documents
      </p>
      <div className="flex flex-wrap gap-2">
        {hasPitchDeck && (
          <button
            type="button"
            disabled={loadingKind === "pitch_deck"}
            onClick={() => handleDownload("pitch_deck")}
            className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 border border-slate-200/70 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400 shrink-0" />
            <span>Pitch Deck</span>
            <Download className="w-3 h-3 opacity-75 shrink-0" />
            <span>{loadingKind === "pitch_deck" ? "..." : "Download"}</span>
          </button>
        )}
        {hasFinancialProjection && (
          <button
            type="button"
            disabled={loadingKind === "financial_projection"}
            onClick={() => handleDownload("financial_projection")}
            className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 border border-slate-200/70 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400 shrink-0" />
            <span>Financial Projection</span>
            <Download className="w-3 h-3 opacity-75 shrink-0" />
            <span>
              {loadingKind === "financial_projection" ? "..." : "Download"}
            </span>
          </button>
        )}
        {supportingDocs.map((doc, idx) => (
          <button
            key={`${doc.name}-${idx}`}
            type="button"
            disabled={loadingKind === `supporting-${idx}`}
            onClick={() => handleDownload("supporting", idx)}
            className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 border border-slate-200/70 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer max-w-full"
          >
            <FileText className="w-3.5 h-3.5 text-brand-600 dark:text-brand-400 shrink-0" />
            <span className="truncate max-w-[160px]">{doc.name}</span>
            <span className="text-[11px] text-slate-400 shrink-0">
              ({formatDocumentSize(doc.size)})
            </span>
            <Download className="w-3 h-3 opacity-75 shrink-0" />
            <span className="shrink-0">
              {loadingKind === `supporting-${idx}` ? "..." : "Download"}
            </span>
          </button>
        ))}
      </div>
      {error && (
        <p className="text-xs text-red-600 dark:text-red-400 font-medium">
          {error}
        </p>
      )}
    </div>
  );
}

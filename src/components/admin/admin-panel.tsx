"use client";

import React, { useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { Check, X, ShieldCheck, ExternalLink, Info, Sparkles, CheckCircle2, Globe, Plus, Pencil, Trash2, Pin, Trophy } from "lucide-react";
import {
  moderateStartupAction,
  pinStartupAction,
  upsertInvestorRegionAction,
  deleteInvestorRegionAction,
  getTopTenAdminDataAction,
  setMonthlyTopStartupsAction,
} from "@/server/actions";
import { Badge, StageBadge } from "@/components/common/badge";
import { getCountryName, getShortCountryName, getAvailableCountries, formatMonthLabel } from "@/lib/validation";
import { getPreviousMonthStartString, toUtcDateString } from "@/lib/dates";
import type { TopTenEligibleStartup } from "@/server/top-ten";
import { CountryFlag } from "@/components/common/country-flag";
import { formatMoney } from "@/lib/money";
import { Modal } from "@/components/ui/modal";
import { getPlan, type PlanKey } from "@/lib/plans";

interface AdminStartupItem {
  id: string;
  name: string;
  slug: string;
  tagline: string;
  description: string;
  category: string;
  stage: string;
  countryCode: string;
  city?: string | null;
  region?: string | null;
  remoteFirst?: boolean | null;
  websiteUrl?: string | null;
  createdAt: Date;
  status: "pending" | "approved" | "rejected" | "awaiting_payment";
  rejectionReason?: string | null;
  monthLabel: string;
  founder?: unknown;
  founderJson?: unknown;
  paymentAmountCents?: number | null;
  paymentCurrency?: string | null;
  razorpayPaymentId?: string | null;
  paidAt?: Date | null;
  plan?: PlanKey | null;
  ownerEmail?: string | null;
  upgradePaidCents?: number | null;
  countedLikes?: number;
  totalLikes?: number;
  isPinned?: boolean;
  duplicateWarning?: {
    id: string;
    name: string;
    slug: string;
    reason: "domain" | "name_similarity";
    score?: number;
  } | null;
}

function PlanBadge({ plan }: { plan?: PlanKey | null; currency?: string | null }) {
  if (!plan) return null;

  if (plan === "investor_ready") {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 whitespace-nowrap">
        <Sparkles className="w-3 h-3 text-amber-500" />
        <span>Investor Ready+Connect</span>
      </span>
    );
  }

  if (plan === "investor_connect") {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 whitespace-nowrap">
        <span>Investor Connect</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-white/10 whitespace-nowrap">
      <span>Startup Listing</span>
    </span>
  );
}

interface AuditLogItem {
  id: string;
  action: string;
  targetType: string;
  targetId: string;
  actorId: string | null;
  metadata?: Record<string, unknown>;
  createdAt: Date;
}

interface AdminInvestorItem {
  countryCode: string;
  countryName: string;
  investors: number;
  updatedAt: string;
}

interface AdminPanelProps {
  initialPending: AdminStartupItem[];
  initialApproved: AdminStartupItem[];
  initialRejected: AdminStartupItem[];
  auditLogs: AuditLogItem[];
  initialInvestors?: AdminInvestorItem[];
}

export function AdminPanel({
  initialPending,
  initialApproved,
  initialRejected,
  auditLogs,
  initialInvestors = [],
}: AdminPanelProps) {
  const [activeTab, setActiveTab] = useState<"pending" | "approved" | "rejected" | "audit" | "investors" | "top10">("pending");
  const [pendingItems, setPendingItems] = useState<AdminStartupItem[]>(initialPending);
  const [approvedItems, setApprovedItems] = useState<AdminStartupItem[]>(initialApproved);
  const [rejectedItems, setRejectedItems] = useState<AdminStartupItem[]>(initialRejected);
  const [investorItems, setInvestorItems] = useState<AdminInvestorItem[]>(initialInvestors);
  const [editingInvestor, setEditingInvestor] = useState<AdminInvestorItem | null>(null);
  const [editingCount, setEditingCount] = useState<string>("");
  const [isAddingInvestor, setIsAddingInvestor] = useState(false);
  const [newCountryCode, setNewCountryCode] = useState("");
  const [newInvestorCount, setNewInvestorCount] = useState("");
  const [investorError, setInvestorError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectingStartup, setRejectingStartup] = useState<AdminStartupItem | null>(null);
  const [inspectingStartup, setInspectingStartup] = useState<AdminStartupItem | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  // Top 10 curation state
  const topTenMonthOptions = useMemo(() => {
    const now = new Date();
    const options: Array<{ id: string; label: string }> = [];
    for (let i = 0; i < 12; i++) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
      const id = toUtcDateString(d);
      options.push({ id, label: formatMonthLabel(id) });
    }
    return options;
  }, []);
  const previousMonthId = useMemo(() => getPreviousMonthStartString(new Date()), []);
  const previousMonthLabel = useMemo(() => formatMonthLabel(previousMonthId), [previousMonthId]);
  const [topTenMonth, setTopTenMonth] = useState<string>(previousMonthId);
  const [topTenIncludeAll, setTopTenIncludeAll] = useState<boolean>(false);
  const [topTenEligible, setTopTenEligible] = useState<TopTenEligibleStartup[]>([]);
  const [topTenSlots, setTopTenSlots] = useState<string[]>(Array(10).fill(""));
  const [topTenPublishedMonths, setTopTenPublishedMonths] = useState<string[]>([]);
  const [topTenLoading, setTopTenLoading] = useState<boolean>(false);
  const [topTenSaving, setTopTenSaving] = useState<boolean>(false);
  const [topTenError, setTopTenError] = useState<string>("");
  const [topTenSuccess, setTopTenSuccess] = useState<string>("");

  useEffect(() => {
    if (activeTab !== "top10") return;
    let cancelled = false;

    async function loadTopTen() {
      setTopTenLoading(true);
      setTopTenError("");
      const res = await getTopTenAdminDataAction(topTenMonth, topTenIncludeAll);
      if (cancelled) return;

      if ("error" in res) {
        setTopTenError(res.error || "Failed to load Top 10 data.");
        setTopTenLoading(false);
        return;
      }

      setTopTenEligible(res.eligible);
      setTopTenPublishedMonths(res.publishedMonths);
      const nextSlots = Array(10).fill("");
      for (const entry of res.current) {
        if (entry.rank >= 1 && entry.rank <= 10) {
          nextSlots[entry.rank - 1] = entry.startupId;
        }
      }
      setTopTenSlots(nextSlots);
      setTopTenLoading(false);
    }

    loadTopTen();
    return () => {
      cancelled = true;
    };
  }, [activeTab, topTenMonth, topTenIncludeAll]);

  const handleTopTenSlotChange = (index: number, startupId: string) => {
    setTopTenSlots((prev) => {
      const next = [...prev];
      next[index] = startupId;
      return next;
    });
    setTopTenSuccess("");
    setTopTenError("");
  };

  const handleSaveTopTen = async () => {
    setTopTenSaving(true);
    setTopTenError("");
    setTopTenSuccess("");

    const entries = topTenSlots
      .map((startupId, idx) => ({ rank: idx + 1, startupId }))
      .filter((e) => Boolean(e.startupId));

    const res = await setMonthlyTopStartupsAction(topTenMonth, entries);
    if ("error" in res && res.error) {
      setTopTenError(res.error);
      setTopTenSaving(false);
      return;
    }

    setTopTenPublishedMonths((prev) => {
      if (entries.length === 0) {
        return prev.filter((m) => m !== topTenMonth);
      }
      return prev.includes(topTenMonth) ? prev : [topTenMonth, ...prev];
    });
    setTopTenSuccess(
      `Saved Top 10 for ${formatMonthLabel(topTenMonth)}. The home page shows the previous month's Top 10 (currently ${previousMonthLabel}).`
    );
    setTopTenSaving(false);
  };

  const handleClearTopTen = async () => {
    setTopTenSaving(true);
    setTopTenError("");
    setTopTenSuccess("");

    const res = await setMonthlyTopStartupsAction(topTenMonth, []);
    if ("error" in res && res.error) {
      setTopTenError(res.error);
      setTopTenSaving(false);
      return;
    }

    setTopTenSlots(Array(10).fill(""));
    setTopTenPublishedMonths((prev) => prev.filter((m) => m !== topTenMonth));
    setTopTenSuccess(
      `Cleared Top 10 for ${formatMonthLabel(topTenMonth)}. The home page shows the previous month's Top 10 (currently ${previousMonthLabel}).`
    );
    setTopTenSaving(false);
  };

  const handleApprove = (startup: AdminStartupItem) => {
    setBusyId(startup.id);
    setError("");

    startTransition(async () => {
      const res = await moderateStartupAction(startup.id, "approved");
      setBusyId(null);
      if (res?.error) {
        setError(res.error);
      } else {
        setPendingItems((prev) => prev.filter((i) => i.id !== startup.id));
        setApprovedItems((prev) => [{ ...startup, status: "approved" }, ...prev]);
      }
    });
  };

  const handleTogglePin = (startup: AdminStartupItem) => {
    const nextPinned = !startup.isPinned;
    setBusyId(startup.id);
    setError("");

    // Optimistic update
    setApprovedItems((prev) =>
      prev.map((item) =>
        item.id === startup.id ? { ...item, isPinned: nextPinned } : item
      )
    );

    startTransition(async () => {
      const res = await pinStartupAction(startup.id, nextPinned);
      setBusyId(null);
      if (!res.ok) {
        // Revert optimistic update on failure
        setApprovedItems((prev) =>
          prev.map((item) =>
            item.id === startup.id ? { ...item, isPinned: !nextPinned } : item
          )
        );
        setError(res.error || "Failed to update pin status.");
      }
    });
  };

  const handleRejectConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectingStartup) return;

    setBusyId(rejectingStartup.id);
    setError("");

    startTransition(async () => {
      const res = await moderateStartupAction(
        rejectingStartup.id,
        "rejected",
        rejectionReason
      );
      setBusyId(null);
      if (res?.error) {
        setError(res.error);
      } else {
        const updated = {
          ...rejectingStartup,
          status: "rejected" as const,
          rejectionReason,
        };
        setPendingItems((prev) => prev.filter((i) => i.id !== rejectingStartup.id));
        setApprovedItems((prev) => prev.filter((i) => i.id !== rejectingStartup.id));
        setRejectedItems((prev) => [updated, ...prev]);
        setRejectingStartup(null);
        setRejectionReason("");
      }
    });
  };

  const totalInvestors = investorItems.reduce((acc, curr) => acc + curr.investors, 0);

  const handleSaveEditInvestor = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingInvestor) return;
    setInvestorError("");

    const countNum = parseInt(editingCount, 10);
    if (isNaN(countNum) || countNum < 0 || countNum > 10_000_000) {
      setInvestorError("Investors must be an integer between 0 and 10,000,000.");
      return;
    }

    startTransition(async () => {
      const res = await upsertInvestorRegionAction({
        countryCode: editingInvestor.countryCode,
        investors: countNum,
        countryName: editingInvestor.countryName,
      });

      if (res?.error) {
        setInvestorError(res.error);
      } else {
        setInvestorItems((prev) =>
          prev
            .map((item) =>
              item.countryCode === editingInvestor.countryCode
                ? { ...item, investors: countNum, updatedAt: new Date().toISOString() }
                : item
            )
            .sort((a, b) => b.investors - a.investors)
        );
        setEditingInvestor(null);
        setEditingCount("");
      }
    });
  };

  const handleAddInvestor = (e: React.FormEvent) => {
    e.preventDefault();
    setInvestorError("");

    if (!newCountryCode) {
      setInvestorError("Please select a country.");
      return;
    }

    const countNum = parseInt(newInvestorCount, 10);
    if (isNaN(countNum) || countNum < 0 || countNum > 10_000_000) {
      setInvestorError("Investors must be an integer between 0 and 10,000,000.");
      return;
    }

    const countryName = getCountryName(newCountryCode);

    startTransition(async () => {
      const res = await upsertInvestorRegionAction({
        countryCode: newCountryCode,
        investors: countNum,
        countryName,
      });

      if (res?.error) {
        setInvestorError(res.error);
      } else {
        setInvestorItems((prev) =>
          [
            ...prev.filter((i) => i.countryCode !== newCountryCode),
            {
              countryCode: newCountryCode,
              countryName,
              investors: countNum,
              updatedAt: new Date().toISOString(),
            },
          ].sort((a, b) => b.investors - a.investors)
        );
        setIsAddingInvestor(false);
        setNewCountryCode("");
        setNewInvestorCount("");
      }
    });
  };

  const handleDeleteInvestor = (countryCode: string) => {
    if (!window.confirm(`Delete investor entry for ${getCountryName(countryCode)} (${countryCode})?`)) {
      return;
    }
    setInvestorError("");

    startTransition(async () => {
      const res = await deleteInvestorRegionAction(countryCode);
      if (res?.error) {
        setInvestorError(res.error);
      } else {
        setInvestorItems((prev) => prev.filter((i) => i.countryCode !== countryCode));
      }
    });
  };

  return (
    <div className="space-y-6">
      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200/90 dark:border-white/10 pb-3 overflow-x-auto no-scrollbar">
        <button
          onClick={() => setActiveTab("pending")}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-500 ${
            activeTab === "pending"
              ? "bg-brand-600 text-white dark:text-[#0e0d0d] shadow-xs"
              : "bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
          }`}
        >
          Review Queue ({pendingItems.length})
        </button>
        <button
          onClick={() => setActiveTab("approved")}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-500 ${
            activeTab === "approved"
              ? "bg-brand-600 text-white dark:text-[#0e0d0d] shadow-xs"
              : "bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
          }`}
        >
          Approved ({approvedItems.length})
        </button>
        <button
          onClick={() => setActiveTab("rejected")}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-500 ${
            activeTab === "rejected"
              ? "bg-brand-600 text-white dark:text-[#0e0d0d] shadow-xs"
              : "bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
          }`}
        >
          Rejected ({rejectedItems.length})
        </button>
        <button
          onClick={() => setActiveTab("audit")}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-500 ${
            activeTab === "audit"
              ? "bg-brand-600 text-white dark:text-[#0e0d0d] shadow-xs"
              : "bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
          }`}
        >
          Audit Log ({auditLogs.length})
        </button>
        <button
          onClick={() => setActiveTab("investors")}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-500 ${
            activeTab === "investors"
              ? "bg-brand-600 text-white dark:text-[#0e0d0d] shadow-xs"
              : "bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
          }`}
        >
          Investors ({investorItems.length})
        </button>
        <button
          onClick={() => setActiveTab("top10")}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-500 shrink-0 ${
            activeTab === "top10"
              ? "bg-brand-600 text-white dark:text-[#0e0d0d] shadow-xs"
              : "bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
          }`}
        >
          Top 10
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-rose-50/70 dark:bg-rose-950/40 border border-rose-200/80 dark:border-rose-900/60 text-xs text-rose-600 dark:text-rose-400 font-medium">
          {error}
        </div>
      )}

      {/* Policy Notice for Admins */}
      <div className="flex items-start gap-3 p-4 rounded-2xl bg-brand-50/70 dark:bg-brand-950/30 border border-brand-200/80 dark:border-brand-900/60 text-xs text-brand-900 dark:text-brand-200 leading-relaxed">
        <Info className="w-4 h-4 text-brand-600 dark:text-brand-400 shrink-0 mt-0.5" />
        <div>
          <span className="font-semibold">Review &amp; Moderation Policy:</span> Paid startups can be rejected but not deleted. Abandoned unpaid drafts are cleared automatically after 7 days.
        </div>
      </div>

      {/* Tab: Pending */}
      {activeTab === "pending" && (
        <div className="space-y-4">
          {pendingItems.length === 0 ? (
            <div className="p-12 rounded-3xl bg-white/90 dark:bg-white/[0.03] border border-slate-200/90 dark:border-white/10 text-center space-y-2 backdrop-blur-md shadow-xs">
              <ShieldCheck className="w-10 h-10 text-emerald-500 mx-auto" />
              <h3 className="font-semibold text-sm text-slate-900 dark:text-white">
                Queue is clear
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                There are no pending submissions awaiting moderation.
              </p>
            </div>
          ) : (
            pendingItems.map((startup) => (
              <div
                key={startup.id}
                className="p-6 rounded-3xl bg-white/90 dark:bg-white/[0.03] border border-slate-200/90 dark:border-white/10 space-y-4 backdrop-blur-md shadow-xs"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-2 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                        {startup.name}
                      </h3>
                      <StageBadge stage={startup.stage} />
                      <Badge variant="blue">{startup.category}</Badge>
                      <PlanBadge plan={startup.plan} currency={startup.paymentCurrency} />
                    </div>
                    <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      {startup.tagline}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed max-w-3xl">
                      {startup.description}
                    </p>
                    <div className="flex flex-wrap items-center gap-4 text-xs text-slate-400 pt-1">
                      <span>Origin: {getCountryName(startup.countryCode)} ({startup.countryCode})</span>
                      <span>•</span>
                      <span>Cohort: {startup.monthLabel}</span>
                      <span>•</span>
                      <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
                        Paid: {formatMoney(startup.paymentAmountCents ?? 1000, startup.paymentCurrency || "USD")}{startup.plan ? ` (${getPlan(startup.plan).name})` : ""}{startup.upgradePaidCents && startup.upgradePaidCents > 0 ? ` + Upgrade ${formatMoney(startup.upgradePaidCents, "USD")}` : ""}
                        {startup.razorpayPaymentId ? ` (ID: ${startup.razorpayPaymentId})` : ""}
                      </span>
                      <span>•</span>
                      <span data-testid="admin-pending-likes">
                        Likes: <strong className="font-semibold text-slate-700 dark:text-slate-200">{startup.countedLikes ?? 0}</strong>{" "}
                        <span className="text-slate-400 text-[11px]">({startup.totalLikes ?? 0} total)</span>
                      </span>
                      {startup.ownerEmail && (
                        <>
                          <span>•</span>
                          <span className="break-all">
                            Buyer email:{" "}
                            <a
                              href={`mailto:${startup.ownerEmail}`}
                              className="text-brand-600 dark:text-brand-400 underline font-medium"
                            >
                              {startup.ownerEmail}
                            </a>
                          </span>
                        </>
                      )}
                      {startup.websiteUrl && (
                        <>
                          <span>•</span>
                          <a
                            href={startup.websiteUrl}
                            target="_blank"
                            rel="ugc nofollow noopener noreferrer"
                            className="inline-flex items-center gap-1 text-brand-600 dark:text-brand-400 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-500 rounded-sm"
                          >
                            <span>Website</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </>
                      )}
                    </div>

                    {startup.duplicateWarning && (
                      <div className="p-3 rounded-2xl bg-amber-500/10 dark:bg-amber-950/40 border border-amber-500/30 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2">
                        <span className="font-bold shrink-0">⚠️ Likely duplicate:</span>
                        <span>
                          Matches existing startup{" "}
                          <Link
                            href={`/startup/${startup.duplicateWarning.slug}`}
                            target="_blank"
                            className="font-bold underline text-amber-950 dark:text-amber-100 hover:text-brand-600 dark:hover:text-brand-400 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-500 rounded-sm"
                          >
                            {startup.duplicateWarning.name}
                          </Link>{" "}
                          ({startup.duplicateWarning.reason === "domain"
                            ? "matching website domain"
                            : `name similarity ${Math.round((Number(startup.duplicateWarning.score ?? 0) * 100))}%`})
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setInspectingStartup(startup)}
                      className="px-3 py-2 rounded-xl border border-slate-200/90 dark:border-white/10 bg-slate-50 dark:bg-white/5 hover:bg-slate-100 dark:hover:bg-white/10 text-xs font-bold text-slate-700 dark:text-slate-300 transition-colors flex items-center gap-1 cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-500"
                    >
                      <Info className="w-3.5 h-3.5" />
                      <span>Plan Details</span>
                    </button>
                    <button
                      onClick={() => setRejectingStartup(startup)}
                      disabled={busyId === startup.id || isPending}
                      className="px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 text-xs font-bold hover:bg-rose-100 dark:hover:bg-rose-900/50 transition-colors disabled:opacity-50 flex items-center gap-1.5 cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-rose-500"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Reject</span>
                    </button>
                    <button
                      onClick={() => handleApprove(startup)}
                      disabled={busyId === startup.id || isPending}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors disabled:opacity-50 flex items-center gap-1.5 shadow-xs cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-emerald-500"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Approve</span>
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Tab: Top 10 */}
      {activeTab === "top10" && (
        <div className="space-y-6">
          <div className="p-4 sm:p-6 rounded-3xl bg-white/90 dark:bg-white/[0.03] border border-slate-200/90 dark:border-white/10 space-y-5 backdrop-blur-md shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-600 dark:text-brand-400 uppercase tracking-wider font-mono">
                  <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Monthly Top 10</span>
                </div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  Top 10 for {formatMonthLabel(topTenMonth)}
                </h2>
              </div>

              <div className="w-full sm:w-auto sm:min-w-[240px]">
                <label
                  htmlFor="top-ten-month-select"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
                >
                  Select month
                </label>
                <select
                  id="top-ten-month-select"
                  value={topTenMonth}
                  onChange={(e) => {
                    setTopTenMonth(e.target.value);
                    setTopTenSuccess("");
                    setTopTenError("");
                  }}
                  disabled={topTenSaving}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161616] px-3 py-2 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                >
                  {topTenMonthOptions.map((opt) => {
                    const isPublished = topTenPublishedMonths.includes(opt.id);
                    return (
                      <option
                        key={opt.id}
                        value={opt.id}
                        className="bg-white dark:bg-[#161616] text-slate-900 dark:text-white"
                      >
                        {opt.label}
                        {isPublished ? " (published)" : ""}
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>

            <label className="inline-flex items-center gap-2.5 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer min-h-[44px]">
              <input
                type="checkbox"
                checked={topTenIncludeAll}
                onChange={(e) => setTopTenIncludeAll(e.target.checked)}
                disabled={topTenSaving}
                className="w-4 h-4 rounded border-slate-300 dark:border-white/20 text-brand-600 focus:ring-brand-500"
              />
              <span>Show approved startups from all months</span>
            </label>

            {topTenError && (
              <div className="p-3.5 rounded-2xl bg-rose-50/70 dark:bg-rose-950/40 border border-rose-200/80 dark:border-rose-900/60 text-xs text-rose-600 dark:text-rose-400 font-medium">
                {topTenError}
              </div>
            )}

            {topTenSuccess && (
              <div className="p-3.5 rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-900/60 text-xs text-emerald-700 dark:text-emerald-300 font-medium">
                {topTenSuccess}
              </div>
            )}

            {topTenLoading ? (
              <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                Loading eligible startups...
              </div>
            ) : (
              <div className="space-y-3">
                {Array.from({ length: 10 }, (_, idx) => {
                  const rank = idx + 1;
                  const currentVal = topTenSlots[idx] || "";
                  const selectedElsewhere = new Set(
                    topTenSlots.filter((id, i) => Boolean(id) && i !== idx)
                  );

                  return (
                    <div
                      key={rank}
                      className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 min-w-0"
                    >
                      <label
                        htmlFor={`top-ten-slot-${rank}`}
                        className="text-xs font-bold text-slate-700 dark:text-slate-300 tabular-nums sm:w-10 shrink-0"
                      >
                        #{rank}
                      </label>
                      <select
                        id={`top-ten-slot-${rank}`}
                        value={currentVal}
                        onChange={(e) =>
                          handleTopTenSlotChange(idx, e.target.value)
                        }
                        disabled={topTenSaving}
                        className="w-full min-w-0 min-h-[44px] rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161616] px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                      >
                        <option
                          value=""
                          className="bg-white dark:bg-[#161616] text-slate-500 dark:text-slate-400"
                        >
                          No startup
                        </option>
                        {topTenEligible.map((s) => {
                          const isDisabled = selectedElsewhere.has(s.id);
                          return (
                            <option
                              key={s.id}
                              value={s.id}
                              disabled={isDisabled}
                              className="bg-white dark:bg-[#161616] text-slate-900 dark:text-white"
                            >
                              {s.name} · {getShortCountryName(s.countryCode)}
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
              <button
                type="button"
                onClick={handleSaveTopTen}
                disabled={topTenSaving || topTenLoading}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white dark:text-[#0e0d0d] text-xs font-bold transition-colors shadow-xs cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-500"
              >
                {topTenSaving ? "Saving..." : "Save Top 10"}
              </button>
              <button
                type="button"
                onClick={handleClearTopTen}
                disabled={topTenSaving || topTenLoading}
                className="min-h-[44px] px-5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/5 hover:bg-slate-50 dark:hover:bg-white/10 disabled:opacity-50 text-slate-700 dark:text-slate-300 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-500"
              >
                Clear this month
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Tab: Approved */}
      {activeTab === "approved" && (
        <div className="space-y-4">
          {approvedItems.length === 0 ? (
            <div className="p-8 rounded-3xl bg-white/90 dark:bg-white/[0.03] border border-slate-200/90 dark:border-white/10 text-center text-xs text-slate-500 dark:text-slate-400 backdrop-blur-md shadow-xs">
              No approved startups in this view.
            </div>
          ) : (
            approvedItems.map((startup) => (
              <div
                key={startup.id}
                className="p-5 rounded-2xl bg-white/90 dark:bg-white/[0.03] border border-slate-200/90 dark:border-white/10 flex items-center justify-between gap-4 backdrop-blur-md shadow-xs"
              >
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      {startup.name}
                    </h3>
                    {startup.isPinned && (
                      <span
                        className="inline-flex shrink-0"
                        aria-label="Pinned (admin only)"
                        title="Pinned (admin only)"
                      >
                        <Pin className="w-3 h-3 text-brand-500 opacity-80" aria-hidden="true" />
                      </span>
                    )}
                    <Badge variant="blue">{startup.category}</Badge>
                    <PlanBadge plan={startup.plan} currency={startup.paymentCurrency} />
                    <span className="text-xs text-slate-400">({startup.monthLabel})</span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                    {startup.tagline}
                  </p>
                  <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 mt-1">
                    Paid: {formatMoney(startup.paymentAmountCents ?? 1000, startup.paymentCurrency || "USD")}{startup.plan ? ` (${getPlan(startup.plan).name})` : ""}{startup.upgradePaidCents && startup.upgradePaidCents > 0 ? ` + Upgrade ${formatMoney(startup.upgradePaidCents, "USD")}` : ""}
                  </p>
                  {startup.ownerEmail && (
                    <p className="text-xs text-slate-400 mt-1 break-all">
                      Buyer email:{" "}
                      <a
                        href={`mailto:${startup.ownerEmail}`}
                        className="text-brand-600 dark:text-brand-400 underline font-medium"
                      >
                        {startup.ownerEmail}
                      </a>
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-4 shrink-0">
                  <div className="text-right" data-testid="admin-startup-likes">
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      {startup.countedLikes ?? 0}{" "}
                      <span className="text-[11px] font-normal text-slate-400 dark:text-slate-500">
                        ({startup.totalLikes ?? 0} total)
                      </span>
                    </div>
                    <div className="text-[10px] uppercase tracking-wider text-slate-400 dark:text-slate-500 font-semibold">
                      Likes
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => handleTogglePin(startup)}
                      disabled={busyId === startup.id || isPending}
                      aria-label={startup.isPinned ? `Unpin ${startup.name}` : `Pin ${startup.name}`}
                      title={startup.isPinned ? "Unpin from top" : "Pin to top"}
                      className={`min-h-[36px] min-w-[36px] px-2.5 py-1.5 rounded-lg border text-xs font-bold transition-colors disabled:opacity-50 inline-flex items-center justify-center gap-1 cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-500 ${
                        startup.isPinned
                          ? "border-brand-300 dark:border-brand-700 bg-brand-50 dark:bg-brand-950/40 text-brand-600 dark:text-brand-400 hover:bg-brand-100 dark:hover:bg-brand-900/50"
                          : "border-slate-200/90 dark:border-white/10 bg-slate-50 dark:bg-white/5 hover:bg-slate-100 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300"
                      }`}
                    >
                      <Pin className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{startup.isPinned ? "Unpin" : "Pin"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setInspectingStartup(startup)}
                      className="px-3 py-1.5 rounded-lg border border-slate-200/90 dark:border-white/10 bg-slate-50 dark:bg-white/5 hover:bg-slate-100 dark:hover:bg-white/10 text-xs font-bold text-slate-700 dark:text-slate-300 transition-colors flex items-center gap-1 cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-500"
                    >
                      <Info className="w-3 h-3" />
                      <span>Plan Details</span>
                    </button>
                    <Link
                      href={`/startup/${startup.slug}`}
                      className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-xs font-bold text-slate-700 dark:text-slate-300 transition-colors flex items-center gap-1 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-500"
                    >
                      <span>View</span>
                      <ExternalLink className="w-3 h-3" />
                    </Link>
                    <button
                      onClick={() => setRejectingStartup(startup)}
                      disabled={busyId === startup.id || isPending}
                      className="px-3.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 text-xs font-bold hover:bg-rose-100 dark:hover:bg-rose-900/50 transition-colors disabled:opacity-50 flex items-center gap-1.5 cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-rose-500"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Reject / Unpublish</span>
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Tab: Top 10 */}
      {activeTab === "top10" && (
        <div className="space-y-6">
          <div className="p-4 sm:p-6 rounded-3xl bg-white/90 dark:bg-white/[0.03] border border-slate-200/90 dark:border-white/10 space-y-5 backdrop-blur-md shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-600 dark:text-brand-400 uppercase tracking-wider font-mono">
                  <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Monthly Top 10</span>
                </div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  Top 10 for {formatMonthLabel(topTenMonth)}
                </h2>
              </div>

              <div className="w-full sm:w-auto sm:min-w-[240px]">
                <label
                  htmlFor="top-ten-month-select"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
                >
                  Select month
                </label>
                <select
                  id="top-ten-month-select"
                  value={topTenMonth}
                  onChange={(e) => {
                    setTopTenMonth(e.target.value);
                    setTopTenSuccess("");
                    setTopTenError("");
                  }}
                  disabled={topTenSaving}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161616] px-3 py-2 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                >
                  {topTenMonthOptions.map((opt) => {
                    const isPublished = topTenPublishedMonths.includes(opt.id);
                    return (
                      <option
                        key={opt.id}
                        value={opt.id}
                        className="bg-white dark:bg-[#161616] text-slate-900 dark:text-white"
                      >
                        {opt.label}
                        {isPublished ? " (published)" : ""}
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>

            <label className="inline-flex items-center gap-2.5 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer min-h-[44px]">
              <input
                type="checkbox"
                checked={topTenIncludeAll}
                onChange={(e) => setTopTenIncludeAll(e.target.checked)}
                disabled={topTenSaving}
                className="w-4 h-4 rounded border-slate-300 dark:border-white/20 text-brand-600 focus:ring-brand-500"
              />
              <span>Show approved startups from all months</span>
            </label>

            {topTenError && (
              <div className="p-3.5 rounded-2xl bg-rose-50/70 dark:bg-rose-950/40 border border-rose-200/80 dark:border-rose-900/60 text-xs text-rose-600 dark:text-rose-400 font-medium">
                {topTenError}
              </div>
            )}

            {topTenSuccess && (
              <div className="p-3.5 rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-900/60 text-xs text-emerald-700 dark:text-emerald-300 font-medium">
                {topTenSuccess}
              </div>
            )}

            {topTenLoading ? (
              <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                Loading eligible startups...
              </div>
            ) : (
              <div className="space-y-3">
                {Array.from({ length: 10 }, (_, idx) => {
                  const rank = idx + 1;
                  const currentVal = topTenSlots[idx] || "";
                  const selectedElsewhere = new Set(
                    topTenSlots.filter((id, i) => Boolean(id) && i !== idx)
                  );

                  return (
                    <div
                      key={rank}
                      className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 min-w-0"
                    >
                      <label
                        htmlFor={`top-ten-slot-${rank}`}
                        className="text-xs font-bold text-slate-700 dark:text-slate-300 tabular-nums sm:w-10 shrink-0"
                      >
                        #{rank}
                      </label>
                      <select
                        id={`top-ten-slot-${rank}`}
                        value={currentVal}
                        onChange={(e) =>
                          handleTopTenSlotChange(idx, e.target.value)
                        }
                        disabled={topTenSaving}
                        className="w-full min-w-0 min-h-[44px] rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161616] px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                      >
                        <option
                          value=""
                          className="bg-white dark:bg-[#161616] text-slate-500 dark:text-slate-400"
                        >
                          No startup
                        </option>
                        {topTenEligible.map((s) => {
                          const isDisabled = selectedElsewhere.has(s.id);
                          return (
                            <option
                              key={s.id}
                              value={s.id}
                              disabled={isDisabled}
                              className="bg-white dark:bg-[#161616] text-slate-900 dark:text-white"
                            >
                              {s.name} · {getShortCountryName(s.countryCode)}
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
              <button
                type="button"
                onClick={handleSaveTopTen}
                disabled={topTenSaving || topTenLoading}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white dark:text-[#0e0d0d] text-xs font-bold transition-colors shadow-xs cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-500"
              >
                {topTenSaving ? "Saving..." : "Save Top 10"}
              </button>
              <button
                type="button"
                onClick={handleClearTopTen}
                disabled={topTenSaving || topTenLoading}
                className="min-h-[44px] px-5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/5 hover:bg-slate-50 dark:hover:bg-white/10 disabled:opacity-50 text-slate-700 dark:text-slate-300 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-500"
              >
                Clear this month
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Tab: Rejected */}
      {activeTab === "rejected" && (
        <div className="space-y-4">
          {rejectedItems.length === 0 ? (
            <div className="p-8 rounded-3xl bg-white/90 dark:bg-white/[0.03] border border-slate-200/90 dark:border-white/10 text-center text-xs text-slate-500 dark:text-slate-400 backdrop-blur-md shadow-xs">
              No rejected startups.
            </div>
          ) : (
            rejectedItems.map((startup) => (
              <div
                key={startup.id}
                className="p-5 rounded-2xl bg-white/90 dark:bg-white/[0.03] border border-slate-200/90 dark:border-white/10 space-y-2 backdrop-blur-md shadow-xs"
              >
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      {startup.name}
                    </h3>
                    {startup.isPinned && (
                      <span
                        className="inline-flex shrink-0"
                        aria-label="Pinned (admin only)"
                        title="Pinned (admin only)"
                      >
                        <Pin className="w-3 h-3 text-brand-500 opacity-80" aria-hidden="true" />
                      </span>
                    )}
                    <Badge variant="blue">{startup.category}</Badge>
                    <PlanBadge plan={startup.plan} currency={startup.paymentCurrency} />
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-300 ml-1">
                      Likes: <strong className="font-semibold text-slate-900 dark:text-white">{startup.countedLikes ?? 0}</strong>{" "}
                      <span className="text-slate-400 text-[11px] font-normal">
                        ({startup.totalLikes ?? 0} total)
                      </span>
                    </span>
                  </div>
                  <span className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                    Rejected
                  </span>
                </div>
                {startup.ownerEmail && (
                  <p className="text-xs text-slate-400 break-all">
                    Buyer email:{" "}
                    <a
                      href={`mailto:${startup.ownerEmail}`}
                      className="text-brand-600 dark:text-brand-400 underline font-medium"
                    >
                      {startup.ownerEmail}
                    </a>
                  </p>
                )}
                {startup.rejectionReason && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-white/5 border border-slate-200/60 dark:border-white/5 p-2.5 rounded-xl">
                    Reason: {startup.rejectionReason}
                  </p>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* Tab: Top 10 */}
      {activeTab === "top10" && (
        <div className="space-y-6">
          <div className="p-4 sm:p-6 rounded-3xl bg-white/90 dark:bg-white/[0.03] border border-slate-200/90 dark:border-white/10 space-y-5 backdrop-blur-md shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-600 dark:text-brand-400 uppercase tracking-wider font-mono">
                  <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Monthly Top 10</span>
                </div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  Top 10 for {formatMonthLabel(topTenMonth)}
                </h2>
              </div>

              <div className="w-full sm:w-auto sm:min-w-[240px]">
                <label
                  htmlFor="top-ten-month-select"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
                >
                  Select month
                </label>
                <select
                  id="top-ten-month-select"
                  value={topTenMonth}
                  onChange={(e) => {
                    setTopTenMonth(e.target.value);
                    setTopTenSuccess("");
                    setTopTenError("");
                  }}
                  disabled={topTenSaving}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161616] px-3 py-2 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                >
                  {topTenMonthOptions.map((opt) => {
                    const isPublished = topTenPublishedMonths.includes(opt.id);
                    return (
                      <option
                        key={opt.id}
                        value={opt.id}
                        className="bg-white dark:bg-[#161616] text-slate-900 dark:text-white"
                      >
                        {opt.label}
                        {isPublished ? " (published)" : ""}
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>

            <label className="inline-flex items-center gap-2.5 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer min-h-[44px]">
              <input
                type="checkbox"
                checked={topTenIncludeAll}
                onChange={(e) => setTopTenIncludeAll(e.target.checked)}
                disabled={topTenSaving}
                className="w-4 h-4 rounded border-slate-300 dark:border-white/20 text-brand-600 focus:ring-brand-500"
              />
              <span>Show approved startups from all months</span>
            </label>

            {topTenError && (
              <div className="p-3.5 rounded-2xl bg-rose-50/70 dark:bg-rose-950/40 border border-rose-200/80 dark:border-rose-900/60 text-xs text-rose-600 dark:text-rose-400 font-medium">
                {topTenError}
              </div>
            )}

            {topTenSuccess && (
              <div className="p-3.5 rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-900/60 text-xs text-emerald-700 dark:text-emerald-300 font-medium">
                {topTenSuccess}
              </div>
            )}

            {topTenLoading ? (
              <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                Loading eligible startups...
              </div>
            ) : (
              <div className="space-y-3">
                {Array.from({ length: 10 }, (_, idx) => {
                  const rank = idx + 1;
                  const currentVal = topTenSlots[idx] || "";
                  const selectedElsewhere = new Set(
                    topTenSlots.filter((id, i) => Boolean(id) && i !== idx)
                  );

                  return (
                    <div
                      key={rank}
                      className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 min-w-0"
                    >
                      <label
                        htmlFor={`top-ten-slot-${rank}`}
                        className="text-xs font-bold text-slate-700 dark:text-slate-300 tabular-nums sm:w-10 shrink-0"
                      >
                        #{rank}
                      </label>
                      <select
                        id={`top-ten-slot-${rank}`}
                        value={currentVal}
                        onChange={(e) =>
                          handleTopTenSlotChange(idx, e.target.value)
                        }
                        disabled={topTenSaving}
                        className="w-full min-w-0 min-h-[44px] rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161616] px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                      >
                        <option
                          value=""
                          className="bg-white dark:bg-[#161616] text-slate-500 dark:text-slate-400"
                        >
                          No startup
                        </option>
                        {topTenEligible.map((s) => {
                          const isDisabled = selectedElsewhere.has(s.id);
                          return (
                            <option
                              key={s.id}
                              value={s.id}
                              disabled={isDisabled}
                              className="bg-white dark:bg-[#161616] text-slate-900 dark:text-white"
                            >
                              {s.name} · {getShortCountryName(s.countryCode)}
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
              <button
                type="button"
                onClick={handleSaveTopTen}
                disabled={topTenSaving || topTenLoading}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white dark:text-[#0e0d0d] text-xs font-bold transition-colors shadow-xs cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-500"
              >
                {topTenSaving ? "Saving..." : "Save Top 10"}
              </button>
              <button
                type="button"
                onClick={handleClearTopTen}
                disabled={topTenSaving || topTenLoading}
                className="min-h-[44px] px-5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/5 hover:bg-slate-50 dark:hover:bg-white/10 disabled:opacity-50 text-slate-700 dark:text-slate-300 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-500"
              >
                Clear this month
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Tab: Audit Log */}
      {activeTab === "audit" && (
        <div className="p-6 rounded-3xl bg-white/90 dark:bg-white/[0.03] border border-slate-200/90 dark:border-white/10 space-y-4 backdrop-blur-md shadow-xs">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-sm text-slate-900 dark:text-white">
              Security & Moderation Audit Trail (Latest {auditLogs.length} Entries)
            </h3>
            <span className="text-xs text-slate-400">Append-only audit record</span>
          </div>
          {auditLogs.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">No moderation actions recorded yet.</p>
          ) : (
            <div className="space-y-2 font-mono text-xs">
              {auditLogs.map((log) => (
                <div
                  key={log.id}
                  className="p-3.5 rounded-xl bg-slate-50/70 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="space-y-1">
                    <div>
                      <span className="font-bold text-brand-600 dark:text-brand-400">
                        {log.action}
                      </span>{" "}
                      on <span className="font-semibold text-slate-700 dark:text-slate-300">{log.targetType}</span>{" "}
                      <span className="text-slate-400 text-[11px]">({log.targetId.slice(0, 8)}...)</span>
                    </div>
                    {log.metadata && Object.keys(log.metadata).length > 0 && (() => {
                      const prevStatus = log.metadata.previous_status ?? log.metadata.previousStatus;
                      const nextStatus = log.metadata.new_status ?? log.metadata.newStatus;
                      return (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {prevStatus && nextStatus ? (
                            <span>
                              Status transition:{" "}
                              <span className="text-rose-500 font-semibold">{String(prevStatus)}</span>
                              {" → "}
                              <span className="text-emerald-500 font-semibold">{String(nextStatus)}</span>
                            </span>
                          ) : (
                            <span>Details: {JSON.stringify(log.metadata)}</span>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                  <div className="text-slate-400 text-xs shrink-0 sm:text-right">
                    <div>{new Date(log.createdAt).toLocaleString()}</div>
                    {log.actorId && (
                      <div className="text-[10px] text-slate-500">
                        Admin: {log.actorId.slice(0, 8)}...
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab: Top 10 */}
      {activeTab === "top10" && (
        <div className="space-y-6">
          <div className="p-4 sm:p-6 rounded-3xl bg-white/90 dark:bg-white/[0.03] border border-slate-200/90 dark:border-white/10 space-y-5 backdrop-blur-md shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-600 dark:text-brand-400 uppercase tracking-wider font-mono">
                  <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Monthly Top 10</span>
                </div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  Top 10 for {formatMonthLabel(topTenMonth)}
                </h2>
              </div>

              <div className="w-full sm:w-auto sm:min-w-[240px]">
                <label
                  htmlFor="top-ten-month-select"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
                >
                  Select month
                </label>
                <select
                  id="top-ten-month-select"
                  value={topTenMonth}
                  onChange={(e) => {
                    setTopTenMonth(e.target.value);
                    setTopTenSuccess("");
                    setTopTenError("");
                  }}
                  disabled={topTenSaving}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161616] px-3 py-2 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                >
                  {topTenMonthOptions.map((opt) => {
                    const isPublished = topTenPublishedMonths.includes(opt.id);
                    return (
                      <option
                        key={opt.id}
                        value={opt.id}
                        className="bg-white dark:bg-[#161616] text-slate-900 dark:text-white"
                      >
                        {opt.label}
                        {isPublished ? " (published)" : ""}
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>

            <label className="inline-flex items-center gap-2.5 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer min-h-[44px]">
              <input
                type="checkbox"
                checked={topTenIncludeAll}
                onChange={(e) => setTopTenIncludeAll(e.target.checked)}
                disabled={topTenSaving}
                className="w-4 h-4 rounded border-slate-300 dark:border-white/20 text-brand-600 focus:ring-brand-500"
              />
              <span>Show approved startups from all months</span>
            </label>

            {topTenError && (
              <div className="p-3.5 rounded-2xl bg-rose-50/70 dark:bg-rose-950/40 border border-rose-200/80 dark:border-rose-900/60 text-xs text-rose-600 dark:text-rose-400 font-medium">
                {topTenError}
              </div>
            )}

            {topTenSuccess && (
              <div className="p-3.5 rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-900/60 text-xs text-emerald-700 dark:text-emerald-300 font-medium">
                {topTenSuccess}
              </div>
            )}

            {topTenLoading ? (
              <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                Loading eligible startups...
              </div>
            ) : (
              <div className="space-y-3">
                {Array.from({ length: 10 }, (_, idx) => {
                  const rank = idx + 1;
                  const currentVal = topTenSlots[idx] || "";
                  const selectedElsewhere = new Set(
                    topTenSlots.filter((id, i) => Boolean(id) && i !== idx)
                  );

                  return (
                    <div
                      key={rank}
                      className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 min-w-0"
                    >
                      <label
                        htmlFor={`top-ten-slot-${rank}`}
                        className="text-xs font-bold text-slate-700 dark:text-slate-300 tabular-nums sm:w-10 shrink-0"
                      >
                        #{rank}
                      </label>
                      <select
                        id={`top-ten-slot-${rank}`}
                        value={currentVal}
                        onChange={(e) =>
                          handleTopTenSlotChange(idx, e.target.value)
                        }
                        disabled={topTenSaving}
                        className="w-full min-w-0 min-h-[44px] rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161616] px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                      >
                        <option
                          value=""
                          className="bg-white dark:bg-[#161616] text-slate-500 dark:text-slate-400"
                        >
                          No startup
                        </option>
                        {topTenEligible.map((s) => {
                          const isDisabled = selectedElsewhere.has(s.id);
                          return (
                            <option
                              key={s.id}
                              value={s.id}
                              disabled={isDisabled}
                              className="bg-white dark:bg-[#161616] text-slate-900 dark:text-white"
                            >
                              {s.name} · {getShortCountryName(s.countryCode)}
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
              <button
                type="button"
                onClick={handleSaveTopTen}
                disabled={topTenSaving || topTenLoading}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white dark:text-[#0e0d0d] text-xs font-bold transition-colors shadow-xs cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-500"
              >
                {topTenSaving ? "Saving..." : "Save Top 10"}
              </button>
              <button
                type="button"
                onClick={handleClearTopTen}
                disabled={topTenSaving || topTenLoading}
                className="min-h-[44px] px-5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/5 hover:bg-slate-50 dark:hover:bg-white/10 disabled:opacity-50 text-slate-700 dark:text-slate-300 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-500"
              >
                Clear this month
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Tab: Investors */}
      {activeTab === "investors" && (
        <div className="space-y-6">
          {/* Summary & Add Country Bar */}
          <div className="p-6 rounded-3xl bg-white/90 dark:bg-white/[0.03] border border-slate-200/90 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4 backdrop-blur-md shadow-xs">
            <div className="space-y-1">
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider font-mono">
                Global Investor Registry
              </div>
              <div className="flex items-baseline gap-3">
                <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
                  {totalInvestors.toLocaleString("en-US")}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Total registered investors across {investorItems.length} countries
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setInvestorError("");
                setIsAddingInvestor(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-bold transition-all shadow-xs cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-500 shrink-0 self-start sm:self-auto"
            >
              <Plus className="w-4 h-4" />
              <span>Add Country</span>
            </button>
          </div>

          {investorError && (
            <div className="p-4 rounded-2xl bg-rose-50/70 dark:bg-rose-950/40 border border-rose-200/80 dark:border-rose-900/60 text-xs text-rose-600 dark:text-rose-400 font-medium">
              {investorError}
            </div>
          )}

          {/* Investor Regions Table / List */}
          {investorItems.length === 0 ? (
            <div className="p-12 rounded-3xl bg-white/90 dark:bg-white/[0.03] border border-slate-200/90 dark:border-white/10 text-center space-y-2 backdrop-blur-md shadow-xs">
              <Globe className="w-10 h-10 text-slate-400 mx-auto" />
              <h3 className="font-semibold text-sm text-slate-900 dark:text-white">
                No investor regions configured
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Click &quot;Add Country&quot; to seed or record registered investor numbers.
              </p>
            </div>
          ) : (
            <div className="rounded-3xl border border-slate-200/90 dark:border-white/10 bg-white/90 dark:bg-white/[0.03] overflow-hidden backdrop-blur-md shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50/70 dark:bg-white/5 border-b border-slate-200/90 dark:border-white/10 text-slate-500 dark:text-slate-400 font-medium font-mono text-[11px] uppercase tracking-wider">
                    <tr>
                      <th scope="col" className="py-3 px-4 sm:px-6">Country</th>
                      <th scope="col" className="py-3 px-4 sm:px-6">ISO</th>
                      <th scope="col" className="py-3 px-4 sm:px-6 text-right">Investors</th>
                      <th scope="col" className="py-3 px-4 sm:px-6 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/60 dark:divide-white/5 text-slate-700 dark:text-slate-300">
                    {investorItems.map((item) => (
                      <tr key={item.countryCode} className="hover:bg-slate-50/50 dark:hover:bg-white/[0.02] transition-colors">
                        <td className="py-3.5 px-4 sm:px-6 font-semibold text-slate-900 dark:text-white flex items-center gap-2.5">
                          <CountryFlag code={item.countryCode} className="text-lg" />
                          <span>{item.countryName || getCountryName(item.countryCode)}</span>
                        </td>
                        <td className="py-3.5 px-4 sm:px-6 font-mono font-semibold text-slate-500 dark:text-slate-400">
                          {item.countryCode}
                        </td>
                        <td className="py-3.5 px-4 sm:px-6 text-right font-mono font-bold text-slate-900 dark:text-white text-sm">
                          {item.investors.toLocaleString("en-US")}
                        </td>
                        <td className="py-3.5 px-4 sm:px-6 text-right">
                          <div className="inline-flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingInvestor(item);
                                setEditingCount(String(item.investors));
                                setInvestorError("");
                              }}
                              className="p-1.5 rounded-lg text-slate-600 hover:text-brand-600 dark:text-slate-400 dark:hover:text-brand-400 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-500"
                              title="Edit investor count"
                              aria-label={`Edit ${item.countryName} investors`}
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteInvestor(item.countryCode)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-rose-500"
                              title="Delete country"
                              aria-label={`Delete ${item.countryName}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab: Top 10 */}
      {activeTab === "top10" && (
        <div className="space-y-6">
          <div className="p-4 sm:p-6 rounded-3xl bg-white/90 dark:bg-white/[0.03] border border-slate-200/90 dark:border-white/10 space-y-5 backdrop-blur-md shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-600 dark:text-brand-400 uppercase tracking-wider font-mono">
                  <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Monthly Top 10</span>
                </div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  Top 10 for {formatMonthLabel(topTenMonth)}
                </h2>
              </div>

              <div className="w-full sm:w-auto sm:min-w-[240px]">
                <label
                  htmlFor="top-ten-month-select"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
                >
                  Select month
                </label>
                <select
                  id="top-ten-month-select"
                  value={topTenMonth}
                  onChange={(e) => {
                    setTopTenMonth(e.target.value);
                    setTopTenSuccess("");
                    setTopTenError("");
                  }}
                  disabled={topTenSaving}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161616] px-3 py-2 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                >
                  {topTenMonthOptions.map((opt) => {
                    const isPublished = topTenPublishedMonths.includes(opt.id);
                    return (
                      <option
                        key={opt.id}
                        value={opt.id}
                        className="bg-white dark:bg-[#161616] text-slate-900 dark:text-white"
                      >
                        {opt.label}
                        {isPublished ? " (published)" : ""}
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>

            <label className="inline-flex items-center gap-2.5 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer min-h-[44px]">
              <input
                type="checkbox"
                checked={topTenIncludeAll}
                onChange={(e) => setTopTenIncludeAll(e.target.checked)}
                disabled={topTenSaving}
                className="w-4 h-4 rounded border-slate-300 dark:border-white/20 text-brand-600 focus:ring-brand-500"
              />
              <span>Show approved startups from all months</span>
            </label>

            {topTenError && (
              <div className="p-3.5 rounded-2xl bg-rose-50/70 dark:bg-rose-950/40 border border-rose-200/80 dark:border-rose-900/60 text-xs text-rose-600 dark:text-rose-400 font-medium">
                {topTenError}
              </div>
            )}

            {topTenSuccess && (
              <div className="p-3.5 rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-900/60 text-xs text-emerald-700 dark:text-emerald-300 font-medium">
                {topTenSuccess}
              </div>
            )}

            {topTenLoading ? (
              <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                Loading eligible startups...
              </div>
            ) : (
              <div className="space-y-3">
                {Array.from({ length: 10 }, (_, idx) => {
                  const rank = idx + 1;
                  const currentVal = topTenSlots[idx] || "";
                  const selectedElsewhere = new Set(
                    topTenSlots.filter((id, i) => Boolean(id) && i !== idx)
                  );

                  return (
                    <div
                      key={rank}
                      className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 min-w-0"
                    >
                      <label
                        htmlFor={`top-ten-slot-${rank}`}
                        className="text-xs font-bold text-slate-700 dark:text-slate-300 tabular-nums sm:w-10 shrink-0"
                      >
                        #{rank}
                      </label>
                      <select
                        id={`top-ten-slot-${rank}`}
                        value={currentVal}
                        onChange={(e) =>
                          handleTopTenSlotChange(idx, e.target.value)
                        }
                        disabled={topTenSaving}
                        className="w-full min-w-0 min-h-[44px] rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161616] px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                      >
                        <option
                          value=""
                          className="bg-white dark:bg-[#161616] text-slate-500 dark:text-slate-400"
                        >
                          No startup
                        </option>
                        {topTenEligible.map((s) => {
                          const isDisabled = selectedElsewhere.has(s.id);
                          return (
                            <option
                              key={s.id}
                              value={s.id}
                              disabled={isDisabled}
                              className="bg-white dark:bg-[#161616] text-slate-900 dark:text-white"
                            >
                              {s.name} · {getShortCountryName(s.countryCode)}
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
              <button
                type="button"
                onClick={handleSaveTopTen}
                disabled={topTenSaving || topTenLoading}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 disabled:opacity-50 text-white dark:text-[#0e0d0d] text-xs font-bold transition-colors shadow-xs cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-500"
              >
                {topTenSaving ? "Saving..." : "Save Top 10"}
              </button>
              <button
                type="button"
                onClick={handleClearTopTen}
                disabled={topTenSaving || topTenLoading}
                className="min-h-[44px] px-5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/5 hover:bg-slate-50 dark:hover:bg-white/10 disabled:opacity-50 text-slate-700 dark:text-slate-300 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-500"
              >
                Clear this month
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Investor Count Modal */}
      {editingInvestor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 space-y-4 border border-slate-200/90 dark:border-white/10 shadow-2xl">
            <div className="flex items-center gap-3">
              <CountryFlag code={editingInvestor.countryCode} className="text-2xl" />
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  Edit Investors: {editingInvestor.countryName}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                  ISO Code: {editingInvestor.countryCode}
                </p>
              </div>
            </div>

            <form onSubmit={handleSaveEditInvestor} className="space-y-4">
              <div>
                <label
                  htmlFor="edit-investor-count"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Number of Investors
                </label>
                <input
                  id="edit-investor-count"
                  type="number"
                  required
                  min={0}
                  max={10000000}
                  step={1}
                  value={editingCount}
                  onChange={(e) => setEditingCount(e.target.value)}
                  className="w-full p-3 rounded-xl bg-slate-50/70 dark:bg-white/5 border border-slate-200/90 dark:border-white/10 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500 font-mono"
                />
                <span className="text-[11px] text-slate-400 mt-1 block">
                  Allowed range: 0 to 10,000,000
                </span>
              </div>

              {investorError && (
                <div className="p-3 rounded-xl bg-rose-50/70 dark:bg-rose-950/40 border border-rose-200/80 dark:border-rose-900/60 text-xs text-rose-600 dark:text-rose-400">
                  {investorError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingInvestor(null);
                    setEditingCount("");
                    setInvestorError("");
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-500"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-500 shadow-xs"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Investor Country Modal */}
      {isAddingInvestor && (() => {
        const existingCodes = new Set(investorItems.map((i) => i.countryCode));
        const availableList = getAvailableCountries().filter((c) => !existingCodes.has(c.code));

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-200">
            <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 space-y-4 border border-slate-200/90 dark:border-white/10 shadow-2xl">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  Add Country to Investor Network
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Select a country and enter the verified investor community count.
                </p>
              </div>

              <form onSubmit={handleAddInvestor} className="space-y-4">
                <div>
                  <label
                    htmlFor="add-investor-country"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Select Country
                  </label>
                  <select
                    id="add-investor-country"
                    required
                    value={newCountryCode}
                    onChange={(e) => setNewCountryCode(e.target.value)}
                    className="w-full p-3 rounded-xl bg-slate-50/70 dark:bg-white/5 border border-slate-200/90 dark:border-white/10 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500"
                  >
                    <option value="">-- Choose Country --</option>
                    {availableList.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.name} ({c.code})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="add-investor-count"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Number of Investors
                  </label>
                  <input
                    id="add-investor-count"
                    type="number"
                    required
                    min={0}
                    max={10000000}
                    step={1}
                    value={newInvestorCount}
                    onChange={(e) => setNewInvestorCount(e.target.value)}
                    placeholder="e.g. 5000"
                    className="w-full p-3 rounded-xl bg-slate-50/70 dark:bg-white/5 border border-slate-200/90 dark:border-white/10 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500 font-mono"
                  />
                </div>

                {investorError && (
                  <div className="p-3 rounded-xl bg-rose-50/70 dark:bg-rose-950/40 border border-rose-200/80 dark:border-rose-900/60 text-xs text-rose-600 dark:text-rose-400">
                    {investorError}
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsAddingInvestor(false);
                      setNewCountryCode("");
                      setNewInvestorCount("");
                      setInvestorError("");
                    }}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-500"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isPending}
                    className="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-500 shadow-xs"
                  >
                    Add Region
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* Rejection Modal */}
      {rejectingStartup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 space-y-4 border border-slate-200/90 dark:border-white/10 shadow-2xl">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Reject Submission: {rejectingStartup.name}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Provide feedback to the founder regarding why this submission is not approved.
            </p>
            {Boolean(rejectingStartup.upgradePaidCents && rejectingStartup.upgradePaidCents > 0) && (
              <p className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-200 font-medium">
                This startup also has a paid plan upgrade. Refund it separately in Razorpay.
              </p>
            )}

            <form onSubmit={handleRejectConfirm} className="space-y-4">
              <textarea
                required
                rows={3}
                maxLength={500}
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                placeholder="e.g. Please provide a working prototype demo or more specific market details."
                className="w-full p-3 rounded-xl bg-slate-50/70 dark:bg-white/5 border border-slate-200/90 dark:border-white/10 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500 transition-colors"
              />

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setRejectingStartup(null);
                    setRejectionReason("");
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-500"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-rose-500 shadow-xs"
                >
                  Confirm Rejection
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Plan & Review Detail Modal */}
      {inspectingStartup && (() => {
        const planKey = inspectingStartup.plan || "basic";
        const planMeta = getPlan(planKey);
        const founderObj = (inspectingStartup.founderJson || inspectingStartup.founder || {}) as {
          name?: string;
          role?: string;
          quote?: string;
          email?: string;
        };

        return (
          <Modal
            isOpen={Boolean(inspectingStartup)}
            onClose={() => setInspectingStartup(null)}
            title={`Review Details: ${inspectingStartup.name}`}
            subtitle={inspectingStartup.tagline}
            maxWidth="max-w-2xl"
          >
            <div className="space-y-6 pt-2 text-xs">
              {/* Plan & Fulfilment Section */}
              <div className="p-4 rounded-2xl bg-brand-50/60 dark:bg-brand-950/30 border border-brand-200/80 dark:border-brand-900/50 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 font-mono">
                      Selected Plan
                    </span>
                    <h4 className="text-base font-semibold text-slate-900 dark:text-white">
                      {planMeta.name}
                    </h4>
                  </div>
                  <PlanBadge plan={inspectingStartup.plan} currency={inspectingStartup.paymentCurrency} />
                </div>

                <div className="space-y-1.5 pt-1">
                  <p className="font-semibold text-slate-800 dark:text-slate-200">
                    Customer Entitlements / Services:
                  </p>
                  <ul className="space-y-1 pl-1">
                    {planMeta.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2 text-slate-700 dark:text-slate-300">
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <p className="text-[11px] text-brand-900 dark:text-brand-300 bg-brand-100/60 dark:bg-brand-900/40 p-2.5 rounded-xl border border-brand-200 dark:border-brand-800/60">
                  Fulfilment of investor services is manual, by email. Use the buyer email shown on this card.
                </p>
              </div>

              {/* Founder Information */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/90 dark:border-white/10 space-y-2">
                <h5 className="font-semibold text-slate-900 dark:text-white text-xs uppercase tracking-wider font-mono">
                  Founder Information
                </h5>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-slate-700 dark:text-slate-300">
                  <div>
                    <span className="text-slate-400">Name:</span> {founderObj.name || "N/A"}
                  </div>
                  <div>
                    <span className="text-slate-400">Role:</span> {founderObj.role || "Founder"}
                  </div>
                  {inspectingStartup.ownerEmail && (
                    <div className="sm:col-span-2 break-all">
                      <span className="text-slate-400">Buyer Email (Account):</span>{" "}
                      <a
                        href={`mailto:${inspectingStartup.ownerEmail}`}
                        className="text-brand-600 dark:text-brand-400 underline font-medium"
                      >
                        {inspectingStartup.ownerEmail}
                      </a>
                    </div>
                  )}
                  {founderObj.email && (
                    <div className="sm:col-span-2">
                      <span className="text-slate-400">Email:</span>{" "}
                      <a href={`mailto:${founderObj.email}`} className="text-brand-600 dark:text-brand-400 underline">
                        {founderObj.email}
                      </a>
                    </div>
                  )}
                  {founderObj.quote && (
                    <div className="sm:col-span-2 italic text-slate-500">
                      &quot;{founderObj.quote}&quot;
                    </div>
                  )}
                </div>
              </div>

              {/* Payment Info Section */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/90 dark:border-white/10 space-y-2">
                <h5 className="font-semibold text-slate-900 dark:text-white text-xs uppercase tracking-wider font-mono">
                  Payment Verification Record
                </h5>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-slate-700 dark:text-slate-300">
                  <div>
                    <span className="text-slate-400">Plan:</span>{" "}
                    <span className="font-semibold">{planMeta.name}</span>
                  </div>
                  <div>
                    <span className="text-slate-400">Amount:</span>{" "}
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                      {formatMoney(inspectingStartup.paymentAmountCents ?? planMeta.priceCents, inspectingStartup.paymentCurrency || "USD")}{inspectingStartup.upgradePaidCents && inspectingStartup.upgradePaidCents > 0 ? ` + Upgrade ${formatMoney(inspectingStartup.upgradePaidCents, "USD")}` : ""}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400">Razorpay Payment ID:</span>{" "}
                    <span className="font-mono text-[11px]">{inspectingStartup.razorpayPaymentId || "None / N/A"}</span>
                  </div>
                  <div>
                    <span className="text-slate-400">Status:</span>{" "}
                    <span className="font-semibold capitalize">{inspectingStartup.status}</span>
                  </div>
                </div>
              </div>
            </div>
          </Modal>
        );
      })()}
    </div>
  );
}

"use client";

import React, { useState, useTransition, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  Rocket,
  CheckCircle2,
  Sparkles,
  Globe,
  User,
  ArrowRight,
  Upload,
  X,
  Image as ImageIcon,
  FileText,
  Info,
} from "lucide-react";
import {
  submitStartupAction,
  updateStartupAction,
  uploadStartupImageAction,
  uploadStartupDocumentAction,
  confirmPaymentAction,
  getStartupPaymentOrderAction,
} from "@/server/actions";
import {
  MAX_DOCUMENT_SIZE_BYTES,
  MAX_SUPPORTING_DOCS,
  formatDocumentSize,
  type DocumentKind,
  type SupportingDocItem,
} from "@/lib/documents";
import { openRazorpayCheckout } from "@/lib/razorpay-client";
import { CATEGORIES, STAGES } from "@/lib/validation";
import { TurnstileWidget } from "@/components/common/turnstile";
import { FittedImage } from "@/components/common/fitted-image";
import { isAllowedImageUrl } from "@/lib/images";
import { CreditCard } from "lucide-react";
import { PlanPickerModal } from "@/components/plans/plan-picker-modal";
import { DEFAULT_PLAN, type PlanKey } from "@/lib/plans";
import type { Startup } from "@/db/schema";

interface SubmitFormProps {
  countries: Array<{ code: string; name: string }>;
  userDisplayName?: string;
  initialStartup?: Partial<Startup>;
  initialDocuments?: {
    pitchDeckPath: string;
    financialProjectionPath: string;
    supportingDocs: SupportingDocItem[];
  };
}

export function SubmitStartupForm({
  countries,
  userDisplayName,
  initialStartup,
  initialDocuments,
}: SubmitFormProps) {
  const isEditing = Boolean(initialStartup?.id);
  const formRef = useRef<HTMLFormElement>(null);
  const [isPlanPickerOpen, setIsPlanPickerOpen] = useState(false);

  const [name, setName] = useState(initialStartup?.name || "");
  const [tagline, setTagline] = useState(initialStartup?.tagline || "");
  const [description, setDescription] = useState(initialStartup?.description || "");
  const [category, setCategory] = useState<string>(
    initialStartup?.category || CATEGORIES[0]
  );
  const [stage, setStage] = useState<string>(initialStartup?.stage || STAGES[0]);
  const [countryCode, setCountryCode] = useState<string>(
    initialStartup?.countryCode || "US"
  );
  const [city, setCity] = useState(initialStartup?.city || "");
  const [region, setRegion] = useState(initialStartup?.region || "");
  const [remoteFirst, setRemoteFirst] = useState(
    Boolean(initialStartup?.remoteFirst)
  );
  const [websiteUrl, setWebsiteUrl] = useState(initialStartup?.websiteUrl || "");
  const [linkedinUrl, setLinkedinUrl] = useState(initialStartup?.linkedinUrl || "");
  const [pitchDeckPath, setPitchDeckPath] = useState(
    initialDocuments?.pitchDeckPath || ""
  );
  const [pitchDeckInfo, setPitchDeckInfo] = useState<{ name: string; size?: number } | null>(
    initialDocuments?.pitchDeckPath
      ? { name: initialDocuments.pitchDeckPath.split("/").pop() || "Pitch Deck" }
      : null
  );
  const [uploadingPitchDeck, setUploadingPitchDeck] = useState(false);
  const [pitchDeckError, setPitchDeckError] = useState("");

  const [financialProjectionPath, setFinancialProjectionPath] = useState(
    initialDocuments?.financialProjectionPath || ""
  );
  const [financialProjectionInfo, setFinancialProjectionInfo] = useState<{
    name: string;
    size?: number;
  } | null>(
    initialDocuments?.financialProjectionPath
      ? {
          name:
            initialDocuments.financialProjectionPath.split("/").pop() ||
            "Financial Projection",
        }
      : null
  );
  const [uploadingFinancialProjection, setUploadingFinancialProjection] = useState(false);
  const [financialProjectionError, setFinancialProjectionError] = useState("");

  const [supportingDocs, setSupportingDocs] = useState<SupportingDocItem[]>(
    initialDocuments?.supportingDocs || []
  );
  const [uploadingSupporting, setUploadingSupporting] = useState(false);
  const [supportingError, setSupportingError] = useState("");
  const [supportingInfoOpen, setSupportingInfoOpen] = useState(false);
  const supportingInfoRef = useRef<HTMLDivElement | null>(null);
  const pitchDeckInputRef = useRef<HTMLInputElement | null>(null);
  const financialProjectionInputRef = useRef<HTMLInputElement | null>(null);
  const supportingDocsInputRef = useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    if (!supportingInfoOpen) return;
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (
        supportingInfoRef.current &&
        !supportingInfoRef.current.contains(event.target as Node)
      ) {
        setSupportingInfoOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSupportingInfoOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [supportingInfoOpen]);
  const [problemStatement, setProblemStatement] = useState(
    initialStartup?.problem || ""
  );
  const [solutionDescription, setSolutionDescription] = useState(
    initialStartup?.solution || ""
  );
  const [techStackInput, setTechStackInput] = useState(
    Array.isArray(initialStartup?.techStackJson)
      ? (initialStartup.techStackJson as string[]).join(", ")
      : ""
  );
  const [keyFeaturesInput, setKeyFeaturesInput] = useState(
    Array.isArray(initialStartup?.keyFeaturesJson)
      ? (initialStartup.keyFeaturesJson as string[]).join(", ")
      : ""
  );
  const [traction, setTraction] = useState(initialStartup?.traction || "");

  const initialFounder = (initialStartup?.founderJson || {}) as {
    name?: string;
    role?: string;
    quote?: string;
  };
  const [founderName, setFounderName] = useState(
    initialFounder.name || userDisplayName || ""
  );
  const [founderRole, setFounderRole] = useState(
    initialFounder.role || "Founder & CEO"
  );
  const [founderQuote, setFounderQuote] = useState(
    initialFounder.quote || ""
  );

  // Image upload states
  const [logoUrl, setLogoUrl] = useState<string>(initialStartup?.thumbnail || "");
  const [coverUrl, setCoverUrl] = useState<string>(initialStartup?.coverImage || "");
  const [logoUploading, setLogoUploading] = useState(false);
  const [coverUploading, setCoverUploading] = useState(false);
  const [logoUploadError, setLogoUploadError] = useState("");
  const [coverUploadError, setCoverUploadError] = useState("");

  const logoFileInputRef = useRef<HTMLInputElement>(null);
  const coverFileInputRef = useRef<HTMLInputElement>(null);

  // CAPTCHA token
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaResetSignal, setCaptchaResetSignal] = useState(0);

  const [error, setError] = useState("");
  const [submittedStartup, setSubmittedStartup] = useState<{
    id: string;
    name: string;
    slug: string;
  } | null>(null);
  const [pendingPayment, setPendingPayment] = useState<{
    startup: { id: string; name: string; slug: string };
    order: { orderId: string; amount: number; currency: string; keyId: string };
  } | null>(null);
  const [verifyingPayment, setVerifyingPayment] = useState(false);
  const [paymentError, setPaymentError] = useState("");
  const [isPending, startTransition] = useTransition();

  const handleFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    type: "logo" | "cover"
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (type === "logo") {
      setLogoUploading(true);
      setLogoUploadError("");
    } else {
      setCoverUploading(true);
      setCoverUploadError("");
    }

    try {
      // Client-side quick validation before upload
      if (file.size > 2 * 1024 * 1024) {
        throw new Error("File exceeds 2 MB limit. Please choose a smaller image.");
      }
      if (
        !["image/png", "image/jpeg", "image/webp"].includes(file.type.toLowerCase())
      ) {
        throw new Error(
          "Invalid file type. Only PNG, JPEG, and WebP are allowed (SVGs are rejected)."
        );
      }

      const formData = new FormData();
      formData.append("file", file);

      const res = await uploadStartupImageAction(formData);

      if (!res.success) {
        if (type === "logo") setLogoUploadError(res.error);
        else setCoverUploadError(res.error);
      } else {
        if (type === "logo") setLogoUrl(res.url);
        else setCoverUrl(res.url);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to upload image.";
      if (type === "logo") setLogoUploadError(msg);
      else setCoverUploadError(msg);
    } finally {
      if (type === "logo") setLogoUploading(false);
      else setCoverUploading(false);
      // Reset input value so same file can be re-selected if desired
      e.target.value = "";
    }
  };

  const triggerCheckout = async (data: {
    startup: { id: string; name: string; slug: string };
    order: { orderId: string; amount: number; currency: string; keyId: string };
  }) => {
    setPaymentError("");
    const opened = await openRazorpayCheckout({
      keyId: data.order.keyId,
      orderId: data.order.orderId,
      amount: data.order.amount,
      currency: data.order.currency,
      startupName: data.startup.name,
      userName: founderName || userDisplayName,
      onSuccess: async (rzpRes) => {
        setVerifyingPayment(true);
        const confirmRes = await confirmPaymentAction({
          startupId: data.startup.id,
          razorpayOrderId: rzpRes.razorpay_order_id,
          razorpayPaymentId: rzpRes.razorpay_payment_id,
          razorpaySignature: rzpRes.razorpay_signature,
        });
        setVerifyingPayment(false);
        if (confirmRes?.success) {
          setPendingPayment(null);
          setSubmittedStartup({
            id: data.startup.id,
            name: data.startup.name,
            slug: data.startup.slug,
          });
        } else {
          setPaymentError(
            confirmRes?.error ||
              "Payment verification timed out. If payment was deducted, our webhook will verify your submission automatically."
          );
        }
      },
      onDismiss: () => {
        // Keeps user on pending payment screen
      },
    });

    if (!opened) {
      setPaymentError(
        "We couldn't open the payment window. Turn off your ad blocker or Brave Shields for this site, then click Pay again."
      );
    }
  };

  const buildPayload = () => {
    const techStack = techStackInput
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    const keyFeatures = keyFeaturesInput
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    return {
      name,
      tagline,
      description,
      category,
      stage,
      countryCode,
      city: city || undefined,
      region: region || undefined,
      remoteFirst,
      websiteUrl: websiteUrl || undefined,
      linkedinUrl: linkedinUrl || undefined,
      pitchDeckPath: pitchDeckPath || undefined,
      financialProjectionPath: financialProjectionPath || undefined,
      supportingDocs,
      thumbnail: logoUrl || undefined,
      coverImage: coverUrl || undefined,
      problem: problemStatement || undefined,
      solution: solutionDescription || undefined,
      techStack: techStack.length > 0 ? techStack : undefined,
      keyFeatures: keyFeatures.length > 0 ? keyFeatures : undefined,
      traction: traction || undefined,
      founder: {
        name: founderName || userDisplayName || "Founder",
        role: founderRole || "Founder",
        quote: founderQuote || "",
      },
      captchaToken: captchaToken || undefined,
    };
  };

  const doSubmit = (plan: PlanKey) => {
    setError("");
    const payload = buildPayload();

    startTransition(async () => {
      try {
        const res = await submitStartupAction(payload, plan);
        if (res?.error) {
          setError(res.error);
          setCaptchaToken("");
          setCaptchaResetSignal((prev) => prev + 1);
        } else if (res?.startup) {
          if (res.paymentRequired && res.order) {
            const orderData = {
              startup: { id: res.startup.id, name: res.startup.name, slug: res.startup.slug },
              order: res.order,
            };
            setPendingPayment(orderData);
            triggerCheckout(orderData);
          } else {
            setSubmittedStartup({
              id: res.startup.id,
              name: res.startup.name,
              slug: res.startup.slug,
            });
          }
        } else {
          setError("No response from the server. Please try again.");
        }
      } catch {
        setError("Something went wrong submitting your startup. Please try again.");
        setCaptchaToken("");
        setCaptchaResetSignal((prev) => prev + 1);
      }
    });
  };

  const handleEditSubmit = () => {
    setError("");
    const payload = buildPayload();

    startTransition(async () => {
      try {
        if (initialStartup?.id) {
          const res = await updateStartupAction(initialStartup.id, payload);
          if (res?.error) {
            setError(res.error);
            setCaptchaToken("");
            setCaptchaResetSignal((prev) => prev + 1);
          } else if (res?.startup) {
            setSubmittedStartup({
              id: res.startup.id,
              name: res.startup.name,
              slug: res.startup.slug,
            });
          }
        }
      } catch {
        setError("Something went wrong updating your startup. Please try again.");
        setCaptchaToken("");
        setCaptchaResetSignal((prev) => prev + 1);
      }
    });
  };

  const handleDocumentUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: DocumentKind
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (file.size === 0) {
      const msg = "The selected file is empty.";
      if (kind === "pitch_deck") setPitchDeckError(msg);
      else if (kind === "financial_projection") setFinancialProjectionError(msg);
      else setSupportingError(msg);
      return;
    }

    if (file.size > MAX_DOCUMENT_SIZE_BYTES) {
      const msg = "File exceeds the 5 MB size limit.";
      if (kind === "pitch_deck") setPitchDeckError(msg);
      else if (kind === "financial_projection") setFinancialProjectionError(msg);
      else setSupportingError(msg);
      return;
    }

    if (kind === "supporting" && supportingDocs.length >= MAX_SUPPORTING_DOCS) {
      setSupportingError(`Maximum ${MAX_SUPPORTING_DOCS} supporting documents allowed.`);
      return;
    }

    if (kind === "pitch_deck") {
      setUploadingPitchDeck(true);
      setPitchDeckError("");
    } else if (kind === "financial_projection") {
      setUploadingFinancialProjection(true);
      setFinancialProjectionError("");
    } else {
      setUploadingSupporting(true);
      setSupportingError("");
    }

    try {
      const fd = new FormData();
      fd.append("kind", kind);
      fd.append("file", file);
      const res = await uploadStartupDocumentAction(fd);

      if (!res.success) {
        if (kind === "pitch_deck") setPitchDeckError(res.error);
        else if (kind === "financial_projection") setFinancialProjectionError(res.error);
        else setSupportingError(res.error);
        return;
      }

      if (kind === "pitch_deck") {
        setPitchDeckPath(res.path);
        setPitchDeckInfo({ name: res.name, size: res.size });
        setError("");
      } else if (kind === "financial_projection") {
        setFinancialProjectionPath(res.path);
        setFinancialProjectionInfo({ name: res.name, size: res.size });
      } else {
        setSupportingDocs((prev) => [
          ...prev,
          { path: res.path, name: res.name, size: res.size },
        ]);
      }
    } catch {
      const msg = "Upload failed. Please check your connection and try again.";
      if (kind === "pitch_deck") setPitchDeckError(msg);
      else if (kind === "financial_projection") setFinancialProjectionError(msg);
      else setSupportingError(msg);
    } finally {
      if (kind === "pitch_deck") setUploadingPitchDeck(false);
      else if (kind === "financial_projection") setUploadingFinancialProjection(false);
      else setUploadingSupporting(false);
    }
  };

  const handleChoosePlanClick = () => {
    if (formRef.current) {
      const isValid = formRef.current.reportValidity();
      if (!isValid) return;
    }
    if (!isEditing && !pitchDeckPath) {
      const msg = "Please upload your pitch deck (PDF, PPT or PPTX, max 5 MB).";
      setPitchDeckError(msg);
      setError(msg);
      return;
    }
    setIsPlanPickerOpen(true);
  };

  const handlePlanSelect = (plan: PlanKey) => {
    setIsPlanPickerOpen(false);
    doSubmit(plan);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isEditing) {
      handleEditSubmit();
    } else {
      handleChoosePlanClick();
    }
  };

  const handlePayPending = async (plan: PlanKey = DEFAULT_PLAN) => {
    if (!pendingPayment) return;
    setPaymentError("");
    setVerifyingPayment(true);
    try {
      const res = await getStartupPaymentOrderAction(pendingPayment.startup.id, plan);
      setVerifyingPayment(false);
      if (!res || "error" in res) {
        setPaymentError(res?.error || "Failed to initiate payment.");
        return;
      }
      if (!res.paymentRequired) {
        setPendingPayment(null);
        setSubmittedStartup({
          id: pendingPayment.startup.id,
          name: pendingPayment.startup.name,
          slug: pendingPayment.startup.slug,
        });
        return;
      }
      triggerCheckout({
        startup: pendingPayment.startup,
        order: {
          orderId: res.orderId,
          amount: res.amount,
          currency: res.currency,
          keyId: res.keyId,
        },
      });
    } catch {
      setVerifyingPayment(false);
      setPaymentError("Failed to initiate payment. Please try again.");
    }
  };

  if (pendingPayment) {
    return (
      <div className="p-8 sm:p-12 rounded-3xl bg-white/90 dark:bg-white/[0.03] border border-amber-200/80 dark:border-amber-900/50 text-center space-y-6 shadow-xs backdrop-blur-md">
        <div className="w-16 h-16 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-600 dark:text-amber-400 mx-auto flex items-center justify-center shadow-xs">
          {verifyingPayment ? (
            <Sparkles className="w-8 h-8 animate-spin text-brand-600 dark:text-brand-400" />
          ) : (
            <CreditCard className="w-8 h-8" />
          )}
        </div>

        <div className="space-y-2">
          <h2 className="text-[22px] sm:text-[24px] font-semibold text-slate-900 dark:text-white">
            {verifyingPayment
              ? "Verifying Payment..."
              : `Payment Pending for "${pendingPayment.startup.name}"`}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            {verifyingPayment
              ? "Please wait while our server authoritatively verifies your payment signature with Razorpay."
              : `Your startup submission details are securely saved as awaiting payment. To enter the review queue, complete the one-time listing fee.`}
          </p>
        </div>

        {paymentError && (
          <div className="p-4 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-600 dark:text-red-400 font-medium max-w-md mx-auto">
            {paymentError}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          {!verifyingPayment && (
            <button
              type="button"
              onClick={() => setIsPlanPickerOpen(true)}
              className="px-6 py-3 rounded-xl bg-brand-600 hover:bg-brand-500 text-white dark:text-[#0e0d0d] font-medium text-xs transition-colors shadow-xs flex items-center gap-2 cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-500"
            >
              <CreditCard className="w-4 h-4" />
              <span>Choose Plan &amp; Pay</span>
            </button>
          )}
          <Link
            href="/me/submissions"
            className="px-5 py-3 rounded-xl border border-slate-200/90 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5 text-slate-700 dark:text-slate-300 font-medium text-xs transition-colors shadow-2xs focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-500"
          >
            Go to My Submissions
          </Link>
        </div>

        <PlanPickerModal
          isOpen={isPlanPickerOpen}
          onClose={() => setIsPlanPickerOpen(false)}
          onSelect={(plan) => {
            setIsPlanPickerOpen(false);
            handlePayPending(plan);
          }}
          disabled={verifyingPayment}
        />
      </div>
    );
  }

  if (submittedStartup) {
    return (
      <div className="p-8 sm:p-12 rounded-3xl bg-white/90 dark:bg-white/[0.03] border border-slate-200/90 dark:border-white/10 text-center space-y-6 shadow-xs backdrop-blur-md">
        <div className="w-16 h-16 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-600 dark:text-emerald-400 mx-auto flex items-center justify-center shadow-xs">
          <CheckCircle2 className="w-8 h-8" />
        </div>

        <div className="space-y-2">
          <h2 className="text-[22px] sm:text-[24px] font-semibold text-slate-900 dark:text-white">
            {isEditing ? "Startup Updated Successfully!" : "Payment Verified & Submitted for Review!"}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            {isEditing
              ? `Your changes for "${submittedStartup.name}" have been saved and remain in the review queue.`
              : `Your payment was confirmed and "${submittedStartup.name}" has officially entered our admin review queue! We have sent a confirmation receipt to your email.`}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link
            href="/me/submissions"
            className="px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-white dark:text-[#0e0d0d] font-medium text-xs transition-colors shadow-xs focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-500"
          >
            Go to My Submissions
          </Link>
          <Link
            href="/"
            className="px-5 py-2.5 rounded-xl border border-slate-200/90 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5 text-slate-700 dark:text-slate-300 font-medium text-xs transition-colors shadow-2xs focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-500"
          >
            Explore Directory
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} className="space-y-8">
      {error && (
        <div className="p-4 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-600 dark:text-red-400 font-medium">
          {error}
        </div>
      )}

      {/* 1. Basic Info */}
      <div className="p-6 sm:p-8 rounded-3xl bg-white/90 dark:bg-white/[0.03] border border-slate-200/90 dark:border-white/10 space-y-5 shadow-xs backdrop-blur-md">
        <div className="flex items-center gap-2 border-b border-slate-100 dark:border-white/5 pb-3">
          <Rocket className="w-4 h-4 text-brand-600 dark:text-brand-400" />
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white uppercase tracking-wider font-mono">
            Startup Essentials
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div className="space-y-1.5 sm:col-span-2">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Startup Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              maxLength={100}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Acme AI, TerraVolt"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50/70 dark:bg-white/5 border border-slate-200/90 dark:border-white/10 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-hidden focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500 transition-all"
            />
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Tagline (One-liner pitch) <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              minLength={10}
              maxLength={160}
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              placeholder="e.g. Autonomous irrigation networks powered by edge intelligence"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50/70 dark:bg-white/5 border border-slate-200/90 dark:border-white/10 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-hidden focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500 transition-all"
            />
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Detailed Description <span className="text-red-500">*</span>
            </label>
            <textarea
              required
              rows={4}
              minLength={20}
              maxLength={2000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe what you are building, how it works, and why it matters..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50/70 dark:bg-white/5 border border-slate-200/90 dark:border-white/10 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-hidden focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500 transition-all"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Primary Category <span className="text-red-500">*</span>
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50/70 dark:bg-white/5 border border-slate-200/90 dark:border-white/10 text-sm text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500 transition-all"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Maturity Stage <span className="text-red-500">*</span>
            </label>
            <select
              value={stage}
              onChange={(e) => setStage(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50/70 dark:bg-white/5 border border-slate-200/90 dark:border-white/10 text-sm text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500 transition-all"
            >
              {STAGES.map((stg) => (
                <option key={stg} value={stg}>
                  {stg}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* 2. Visuals & File Uploads (Supabase Storage) */}
      <div className="p-6 sm:p-8 rounded-3xl bg-white/90 dark:bg-white/[0.03] border border-slate-200/90 dark:border-white/10 space-y-5 shadow-xs backdrop-blur-md">
        <div className="flex items-center gap-2 border-b border-slate-100 dark:border-white/5 pb-3">
          <ImageIcon className="w-4 h-4 text-brand-600 dark:text-brand-400" />
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white uppercase tracking-wider font-mono">
            Branding & Visuals (Uploads)
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          {/* Logo / Thumbnail Upload */}
          <div className="space-y-3">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
              Startup Logo (PNG, JPEG, WebP &bull; Max 2 MB)
            </label>

            {logoUrl && isAllowedImageUrl(logoUrl) ? (
              <div className="relative w-24 h-24 rounded-2xl overflow-hidden border border-slate-200/90 dark:border-white/10 bg-white dark:bg-white/5 group shadow-xs">
                <Image
                  src={logoUrl}
                  alt="Uploaded Logo"
                  fill
                  className="object-contain"
                />
                <button
                  type="button"
                  onClick={() => setLogoUrl("")}
                  className="absolute top-1 right-1 p-1 bg-red-600 text-white rounded-full opacity-80 hover:opacity-100 transition-opacity cursor-pointer"
                  title="Remove Logo"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <div>
                <input
                  type="file"
                  ref={logoFileInputRef}
                  onChange={(e) => handleFileUpload(e, "logo")}
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={logoUploading}
                  onClick={() => logoFileInputRef.current?.click()}
                  className="w-full min-h-[144px] flex flex-col items-center justify-center p-6 border-2 border-dashed border-slate-300 dark:border-white/10 hover:border-brand-500 dark:hover:border-brand-400 rounded-2xl bg-slate-50/50 dark:bg-white/[0.02] transition-colors text-slate-600 dark:text-slate-300 cursor-pointer disabled:opacity-60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-500"
                >
                  <Upload className="w-6 h-6 mb-2 text-slate-400" />
                  <span className="text-xs font-bold">
                    {logoUploading ? "Uploading & Verifying..." : "Upload Logo Image"}
                  </span>
                  <span className="text-[11px] text-slate-400 dark:text-slate-500 mt-1 text-center">
                    PNG, JPEG, WebP up to 2MB
                  </span>
                  <span className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 text-center">
                    Recommended: 512 × 512 px (square). Minimum 256 × 256 px.
                  </span>
                </button>
              </div>
            )}
            {logoUploadError && (
              <p className="text-xs text-red-500 font-medium">{logoUploadError}</p>
            )}
          </div>

          {/* Cover Image Upload */}
          <div className="space-y-3">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block">
              Cover Image / Banner (PNG, JPEG, WebP &bull; Max 2 MB)
            </label>

            {coverUrl && isAllowedImageUrl(coverUrl) ? (
              <div className="relative w-full h-24 rounded-2xl overflow-hidden border border-slate-200/90 dark:border-white/10 bg-slate-50 dark:bg-white/5 group shadow-xs">
                <FittedImage
                  src={coverUrl}
                  alt="Uploaded Cover"
                  sizes="(max-width: 640px) 100vw, 400px"
                />
                <button
                  type="button"
                  onClick={() => setCoverUrl("")}
                  className="absolute top-1 right-1 p-1 bg-red-600 text-white rounded-full opacity-80 hover:opacity-100 transition-opacity cursor-pointer"
                  title="Remove Cover Image"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <div>
                <input
                  type="file"
                  ref={coverFileInputRef}
                  onChange={(e) => handleFileUpload(e, "cover")}
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={coverUploading}
                  onClick={() => coverFileInputRef.current?.click()}
                  className="w-full min-h-[144px] flex flex-col items-center justify-center p-6 border-2 border-dashed border-slate-300 dark:border-white/10 hover:border-brand-500 dark:hover:border-brand-400 rounded-2xl bg-slate-50/50 dark:bg-white/[0.02] transition-colors text-slate-600 dark:text-slate-300 cursor-pointer disabled:opacity-60 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-500"
                >
                  <Upload className="w-6 h-6 mb-2 text-slate-400" />
                  <span className="text-xs font-bold">
                    {coverUploading ? "Uploading & Verifying..." : "Upload Cover Image"}
                  </span>
                  <span className="text-[11px] text-slate-400 dark:text-slate-500 mt-1 text-center">
                    Landscape banner image up to 2MB
                  </span>
                  <span className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 text-center">
                    Recommended: 1600 × 900 px (16:9). Minimum 1200 × 675 px.
                  </span>
                </button>
              </div>
            )}
            {coverUploadError && (
              <p className="text-xs text-red-500 font-medium">{coverUploadError}</p>
            )}
          </div>
        </div>
      </div>

      {/* 3. Location & Geography */}
      <div className="p-6 sm:p-8 rounded-3xl bg-white/90 dark:bg-white/[0.03] border border-slate-200/90 dark:border-white/10 space-y-5 shadow-xs backdrop-blur-md">
        <div className="flex items-center gap-2 border-b border-slate-100 dark:border-white/5 pb-3">
          <Globe className="w-4 h-4 text-brand-600 dark:text-brand-400" />
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white uppercase tracking-wider font-mono">
            Geography & Origin
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Country <span className="text-red-500">*</span>
            </label>
            <select
              value={countryCode}
              onChange={(e) => setCountryCode(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50/70 dark:bg-white/5 border border-slate-200/90 dark:border-white/10 text-sm text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500 transition-all"
            >
              {countries.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name} ({c.code})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              City (Optional)
            </label>
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="e.g. Berlin, Austin, Tokyo"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50/70 dark:bg-white/5 border border-slate-200/90 dark:border-white/10 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-hidden focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500 transition-all"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              State / Province / Region
            </label>
            <input
              type="text"
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              placeholder="e.g. Bavaria, California, Kanto"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50/70 dark:bg-white/5 border border-slate-200/90 dark:border-white/10 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-hidden focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500 transition-all"
            />
          </div>

          <div className="sm:col-span-3 flex items-center gap-2">
            <input
              type="checkbox"
              id="remoteFirst"
              checked={remoteFirst}
              onChange={(e) => setRemoteFirst(e.target.checked)}
              className="w-4 h-4 rounded-md border-slate-300 dark:border-white/20 text-brand-600 focus:ring-brand-500 cursor-pointer"
            />
            <label
              htmlFor="remoteFirst"
              className="text-xs text-slate-700 dark:text-slate-300 font-medium cursor-pointer"
            >
              This is a remote-first / distributed startup
            </label>
          </div>
        </div>
      </div>

      {/* 4. Links & Product Details */}
      <div className="p-6 sm:p-8 rounded-3xl bg-white/90 dark:bg-white/[0.03] border border-slate-200/90 dark:border-white/10 space-y-5 shadow-xs backdrop-blur-md">
        <div className="flex items-center gap-2 border-b border-slate-100 dark:border-white/5 pb-3">
          <Sparkles className="w-4 h-4 text-brand-600 dark:text-brand-400" />
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white uppercase tracking-wider font-mono">
            Links & Product Details
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div className="space-y-1.5 sm:col-span-2">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Website URL
            </label>
            <input
              type="text"
              value={websiteUrl}
              onChange={(e) => setWebsiteUrl(e.target.value)}
              placeholder="https://example.com"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50/70 dark:bg-white/5 border border-slate-200/90 dark:border-white/10 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-hidden focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500 transition-all"
            />
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <label
              htmlFor="linkedin-url-input"
              className="text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              LinkedIn URL (optional)
            </label>
            <input
              id="linkedin-url-input"
              type="text"
              maxLength={300}
              value={linkedinUrl}
              onChange={(e) => setLinkedinUrl(e.target.value)}
              placeholder="https://www.linkedin.com/company/your-startup"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50/70 dark:bg-white/5 border border-slate-200/90 dark:border-white/10 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-hidden focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500 transition-all"
            />
          </div>

          {/* Private Documents Section */}
          <div className="sm:col-span-2 space-y-5 pt-2 border-t border-slate-200/80 dark:border-white/10">
            {/* 1. Pitch Deck */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Pitch Deck {!isEditing && <span className="text-red-500">*</span>}
                </label>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  PDF, PPT, PPTX · Max 5 MB
                </span>
              </div>
              <input
                ref={pitchDeckInputRef}
                type="file"
                accept=".pdf,.ppt,.pptx"
                onChange={(e) => handleDocumentUpload(e, "pitch_deck")}
                className="sr-only"
                aria-label="Upload Pitch Deck"
              />
              {pitchDeckPath && pitchDeckInfo ? (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-xl bg-slate-50/70 dark:bg-white/5 border border-slate-200/90 dark:border-white/10">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileText className="w-4 h-4 text-brand-600 dark:text-brand-400 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-900 dark:text-white truncate">
                        {pitchDeckInfo.name}
                      </p>
                      {pitchDeckInfo.size !== undefined && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {formatDocumentSize(pitchDeckInfo.size)}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={uploadingPitchDeck}
                      onClick={() => pitchDeckInputRef.current?.click()}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/5 hover:bg-slate-50 dark:hover:bg-white/10 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                    >
                      {uploadingPitchDeck ? "Uploading..." : "Replace"}
                    </button>
                    <button
                      type="button"
                      disabled={uploadingPitchDeck}
                      onClick={() => {
                        setPitchDeckPath("");
                        setPitchDeckInfo(null);
                        setPitchDeckError("");
                      }}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-rose-50/70 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-950/50 text-xs font-semibold text-rose-600 dark:text-rose-400 transition-colors cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={uploadingPitchDeck}
                  onClick={() => pitchDeckInputRef.current?.click()}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-dashed border-slate-300 dark:border-white/20 bg-slate-50/50 dark:bg-white/[0.03] hover:bg-slate-100/70 dark:hover:bg-white/[0.06] text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Upload className="w-4 h-4 shrink-0" />
                  <span>{uploadingPitchDeck ? "Uploading Pitch Deck..." : "Upload Pitch Deck"}</span>
                </button>
              )}
              {pitchDeckError && (
                <p className="text-xs text-red-600 dark:text-red-400 font-medium">
                  {pitchDeckError}
                </p>
              )}
            </div>

            {/* 2. Financial Projection */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Financial Projection (optional)
                </label>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  PDF, XLS, XLSX · Max 5 MB
                </span>
              </div>
              <input
                ref={financialProjectionInputRef}
                type="file"
                accept=".pdf,.xls,.xlsx"
                onChange={(e) => handleDocumentUpload(e, "financial_projection")}
                className="sr-only"
                aria-label="Upload Financial Projection"
              />
              {financialProjectionPath && financialProjectionInfo ? (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-xl bg-slate-50/70 dark:bg-white/5 border border-slate-200/90 dark:border-white/10">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileText className="w-4 h-4 text-brand-600 dark:text-brand-400 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-900 dark:text-white truncate">
                        {financialProjectionInfo.name}
                      </p>
                      {financialProjectionInfo.size !== undefined && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {formatDocumentSize(financialProjectionInfo.size)}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={uploadingFinancialProjection}
                      onClick={() => financialProjectionInputRef.current?.click()}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/5 hover:bg-slate-50 dark:hover:bg-white/10 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                    >
                      {uploadingFinancialProjection ? "Uploading..." : "Replace"}
                    </button>
                    <button
                      type="button"
                      disabled={uploadingFinancialProjection}
                      onClick={() => {
                        setFinancialProjectionPath("");
                        setFinancialProjectionInfo(null);
                        setFinancialProjectionError("");
                      }}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-rose-50/70 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-950/50 text-xs font-semibold text-rose-600 dark:text-rose-400 transition-colors cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={uploadingFinancialProjection}
                  onClick={() => financialProjectionInputRef.current?.click()}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-dashed border-slate-300 dark:border-white/20 bg-slate-50/50 dark:bg-white/[0.03] hover:bg-slate-100/70 dark:hover:bg-white/[0.06] text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Upload className="w-4 h-4 shrink-0" />
                  <span>
                    {uploadingFinancialProjection
                      ? "Uploading Financial Projection..."
                      : "Upload Financial Projection"}
                  </span>
                </button>
              )}
              {financialProjectionError && (
                <p className="text-xs text-red-600 dark:text-red-400 font-medium">
                  {financialProjectionError}
                </p>
              )}
            </div>

            {/* 3. Supporting Documents */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="relative flex items-center gap-1.5" ref={supportingInfoRef}>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Supporting Documents (optional)
                  </label>
                  <button
                    type="button"
                    aria-label="More information"
                    aria-expanded={supportingInfoOpen}
                    aria-describedby={supportingInfoOpen ? "supporting-docs-info" : undefined}
                    onClick={() => setSupportingInfoOpen((prev) => !prev)}
                    onMouseEnter={() => setSupportingInfoOpen(true)}
                    onMouseLeave={() => setSupportingInfoOpen(false)}
                    className="w-6 h-6 rounded-full inline-flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-500"
                  >
                    <Info className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                  {supportingInfoOpen && (
                    <div
                      id="supporting-docs-info"
                      role="tooltip"
                      className="absolute left-0 top-full mt-1.5 z-30 w-72 max-w-[calc(100vw-3rem)] rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#1a1a1a] p-3 text-xs text-slate-700 dark:text-slate-300 shadow-lg leading-relaxed"
                    >
                      Add proof that supports your startup, for example evidence, testing reports, market research, customer letters or pilot results.
                    </div>
                  )}
                </div>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Up to 5 files · PDF, DOC, DOCX, XLS, XLSX, PPT, PPTX, PNG, JPG · Max 5 MB each
                </span>
              </div>
              <input
                ref={supportingDocsInputRef}
                type="file"
                accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.png,.jpg,.jpeg"
                onChange={(e) => handleDocumentUpload(e, "supporting")}
                className="sr-only"
                aria-label="Upload Supporting Document"
              />
              {supportingDocs.length > 0 && (
                <div className="space-y-2">
                  {supportingDocs.map((doc) => (
                    <div
                      key={doc.path}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl bg-slate-50/70 dark:bg-white/5 border border-slate-200/90 dark:border-white/10"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FileText className="w-4 h-4 text-brand-600 dark:text-brand-400 shrink-0" />
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-slate-900 dark:text-white truncate">
                            {doc.name}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {formatDocumentSize(doc.size)}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setSupportingDocs((prev) =>
                            prev.filter((d) => d.path !== doc.path)
                          )
                        }
                        className="min-h-[44px] px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-rose-50/70 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-950/50 text-xs font-semibold text-rose-600 dark:text-rose-400 transition-colors cursor-pointer shrink-0"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}
              {supportingDocs.length < MAX_SUPPORTING_DOCS && (
                <button
                  type="button"
                  disabled={uploadingSupporting}
                  onClick={() => supportingDocsInputRef.current?.click()}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-dashed border-slate-300 dark:border-white/20 bg-slate-50/50 dark:bg-white/[0.03] hover:bg-slate-100/70 dark:hover:bg-white/[0.06] text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Upload className="w-4 h-4 shrink-0" />
                  <span>
                    {uploadingSupporting
                      ? "Uploading Supporting Document..."
                      : `Add Supporting Document (${supportingDocs.length}/${MAX_SUPPORTING_DOCS})`}
                  </span>
                </button>
              )}
              {supportingError && (
                <p className="text-xs text-red-600 dark:text-red-400 font-medium">
                  {supportingError}
                </p>
              )}
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400">
              Documents are private. Only you and the Startup Showcase Global review team can see them.
            </p>
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Problem Statement
            </label>
            <textarea
              rows={2}
              maxLength={1000}
              value={problemStatement}
              onChange={(e) => setProblemStatement(e.target.value)}
              placeholder="What specific friction or challenge are your users dealing with?"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50/70 dark:bg-white/5 border border-slate-200/90 dark:border-white/10 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-hidden focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500 transition-all"
            />
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Solution Description
            </label>
            <textarea
              rows={2}
              maxLength={1000}
              value={solutionDescription}
              onChange={(e) => setSolutionDescription(e.target.value)}
              placeholder="How does your technology solve this uniquely?"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50/70 dark:bg-white/5 border border-slate-200/90 dark:border-white/10 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-hidden focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500 transition-all"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Technologies / Tech Stack (Comma-separated)
            </label>
            <input
              type="text"
              value={techStackInput}
              onChange={(e) => setTechStackInput(e.target.value)}
              placeholder="e.g. Next.js, PyTorch, Supabase, Rust"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50/70 dark:bg-white/5 border border-slate-200/90 dark:border-white/10 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-hidden focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500 transition-all"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Key Features (Comma-separated)
            </label>
            <input
              type="text"
              value={keyFeaturesInput}
              onChange={(e) => setKeyFeaturesInput(e.target.value)}
              placeholder="e.g. Real-time telemetry, AI forecasting, Multi-tenant"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50/70 dark:bg-white/5 border border-slate-200/90 dark:border-white/10 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-hidden focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500 transition-all"
            />
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Current Traction / Milestones (Optional)
            </label>
            <input
              type="text"
              maxLength={500}
              value={traction}
              onChange={(e) => setTraction(e.target.value)}
              placeholder="e.g. 500 active beta testers, $12k ARR, closed $100k pre-seed"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50/70 dark:bg-white/5 border border-slate-200/90 dark:border-white/10 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-hidden focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500 transition-all"
            />
          </div>
        </div>
      </div>

      {/* 5. Founder Profile */}
      <div className="p-6 sm:p-8 rounded-3xl bg-white/90 dark:bg-white/[0.03] border border-slate-200/90 dark:border-white/10 space-y-5 shadow-xs backdrop-blur-md">
        <div className="flex items-center gap-2 border-b border-slate-100 dark:border-white/5 pb-3">
          <User className="w-4 h-4 text-brand-600 dark:text-brand-400" />
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white uppercase tracking-wider font-mono">
            Founder Details
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Founder Name
            </label>
            <input
              type="text"
              value={founderName}
              onChange={(e) => setFounderName(e.target.value)}
              placeholder="e.g. Sarah Connor"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50/70 dark:bg-white/5 border border-slate-200/90 dark:border-white/10 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-hidden focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500 transition-all"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Founder Role / Title
            </label>
            <input
              type="text"
              value={founderRole}
              onChange={(e) => setFounderRole(e.target.value)}
              placeholder="e.g. Co-Founder & CTO"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50/70 dark:bg-white/5 border border-slate-200/90 dark:border-white/10 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-hidden focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500 transition-all"
            />
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Founder Vision / Quote (Optional)
            </label>
            <input
              type="text"
              maxLength={500}
              value={founderQuote}
              onChange={(e) => setFounderQuote(e.target.value)}
              placeholder="e.g. We are building the operating system for zero-emission transit."
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50/70 dark:bg-white/5 border border-slate-200/90 dark:border-white/10 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-hidden focus:ring-2 focus:ring-brand-500/30 focus:border-brand-500 transition-all"
            />
          </div>
        </div>
      </div>

      {/* Cloudflare Turnstile CAPTCHA */}
      <TurnstileWidget
        onVerify={(token) => setCaptchaToken(token)}
        onExpire={() => setCaptchaToken("")}
        resetSignal={captchaResetSignal}
      />

      {/* Submit / Save Button */}
      <div className="flex flex-wrap items-center justify-end gap-4">
        {isEditing ? (
          <button
            type="submit"
            disabled={isPending || logoUploading || coverUploading}
            className="px-8 py-3.5 rounded-2xl bg-brand-600 hover:bg-brand-500 text-white dark:text-[#0e0d0d] font-medium text-sm transition-all shadow-md hover:shadow-lg disabled:opacity-60 flex items-center gap-2 cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-500"
          >
            {isPending ? (
              <span>Saving Changes...</span>
            ) : (
              <>
                <span>Save Changes</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        ) : (
          <button
            type="button"
            onClick={handleChoosePlanClick}
            disabled={isPending || logoUploading || coverUploading}
            className="px-8 py-3.5 rounded-2xl bg-brand-600 hover:bg-brand-500 text-white dark:text-[#0e0d0d] font-medium text-sm transition-all shadow-md hover:shadow-lg disabled:opacity-60 flex items-center gap-2 cursor-pointer focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-500"
          >
            {isPending ? (
              <span>Processing Order...</span>
            ) : (
              <>
                <CreditCard className="w-4 h-4" />
                <span>Pay &amp; Choose Plan</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        )}
      </div>

      {!isEditing && (
        <PlanPickerModal
          isOpen={isPlanPickerOpen}
          onClose={() => setIsPlanPickerOpen(false)}
          onSelect={handlePlanSelect}
          disabled={isPending}
        />
      )}
    </form>
  );
}

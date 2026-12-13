"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { eq, and, sql } from "drizzle-orm";
import { z } from "zod";
import {
  getCurrentUser,
  getCurrentUserProfile,
  createClient,
} from "@/lib/supabase/server";
import {
  toggleVote,
  toggleSave,
  addComment,
  createStartup,
  moderateStartup,
  setStartupPinned,
  hideComment,
  deleteStartup,
  updateStartup,
  getStartupDocumentLinks,
  type StartupDocumentLinksResult,
} from "@/server/startups";
import { uploadStartupImage, uploadStartupDocument } from "@/server/storage";
import type { DocumentKind } from "@/lib/documents";
import { verifyTurnstileToken, extractCaptchaToken } from "@/server/captcha";
import { createStartupSchema, investorRegionSchema } from "@/lib/validation";
import {
  upsertInvestorRegion,
  deleteInvestorRegion,
  getAdminInvestorRegions,
} from "@/server/investor-network";
import {
  getTopTenAdminData,
  setMonthlyTopStartups,
} from "@/server/top-ten";
import { getUtcMonthStart, toUtcDateString } from "@/lib/dates";
import { formatActionError } from "@/server/errors";
import { captureException } from "@/lib/error-tracking";
import {
  checkRateLimit,
  getRequestIp,
  hashEmail,
  RATE_LIMIT_MESSAGE,
} from "@/server/rate-limit";
import { db } from "@/db";
import { profiles, auditLog, payments } from "@/db/schema";
import { createAdminClient } from "@/lib/supabase/admin";
import { getOrCreateStartupOrder, getOrCreateUpgradeOrder, markPaymentPaid } from "@/server/payments";
import { verifyPaymentSignature, fetchRazorpayPayment } from "@/server/razorpay";
import { PLAN_KEYS, type PlanKey, DEFAULT_PLAN } from "@/lib/plans";

const planEnumSchema = z.enum(PLAN_KEYS);

/**
 * Vote on a startup (authenticated & verified only)
 */
export async function voteAction(startupIdOrSlug: string, desiredLiked: boolean = true) {
  const user = await getCurrentUser();
  if (!user) {
    return { error: "unauthenticated" };
  }

  if (!user.email_confirmed_at) {
    return { error: "Please verify your email first." };
  }

  try {
    // Rate limit per user (at most 30 toggles per hour)
    const userLimit = await checkRateLimit(`vote:user:${user.id}`, 30, 3600);
    if (!userLimit.allowed) {
      return { error: RATE_LIMIT_MESSAGE };
    }

    const result = await toggleVote(startupIdOrSlug, user.id, desiredLiked);
    revalidatePath("/startup/[slug]", "page");
    revalidatePath("/", "page");
    revalidatePath("/browse", "page");
    return { success: true, ...result };
  } catch (err: unknown) {
    return { error: formatActionError(err) };
  }
}

/**
 * Save/Bookmark a startup (authenticated & verified only)
 */
export async function saveAction(startupIdOrSlug: string) {
  const user = await getCurrentUser();
  if (!user) {
    return { error: "unauthenticated" };
  }

  if (!user.email_confirmed_at) {
    return { error: "Please verify your email first." };
  }

  try {
    // Rate limit per user (at most 60 toggles per hour)
    const userLimit = await checkRateLimit(`save:user:${user.id}`, 60, 3600);
    if (!userLimit.allowed) {
      return { error: RATE_LIMIT_MESSAGE };
    }

    const result = await toggleSave(startupIdOrSlug, user.id);
    revalidatePath("/startup/[slug]", "page");
    revalidatePath("/saved", "page");
    return { success: true, ...result };
  } catch (err: unknown) {
    return { error: formatActionError(err) };
  }
}

/**
 * Add a comment to an approved startup (authenticated & verified only)
 */
export async function addCommentAction(
  startupIdOrSlug: string,
  content: string
) {
  const user = await getCurrentUser();
  if (!user) {
    return { error: "unauthenticated" };
  }

  if (!user.email_confirmed_at) {
    return { error: "Please verify your email first." };
  }

  try {
    // Rate limit per user (at most 15 comments per hour)
    const userLimit = await checkRateLimit(`comment:user:${user.id}`, 15, 3600);
    if (!userLimit.allowed) {
      return { error: RATE_LIMIT_MESSAGE };
    }

    const comment = await addComment(startupIdOrSlug, content, user.id);
    revalidatePath(`/startup/${startupIdOrSlug}`);
    return { success: true, comment };
  } catch (err: unknown) {
    return { error: formatActionError(err) };
  }
}

/**
 * Upload a startup logo or cover image with magic byte verification.
 */
export async function uploadStartupImageAction(formData: FormData): Promise<
  | { success: false; error: string }
  | { success: true; url: string; path: string }
> {
  const authData = await getCurrentUserProfile();
  if (!authData) {
    return { success: false, error: "unauthenticated" };
  }

  // Require verified email
  if (!authData.user.email_confirmed_at) {
    return { success: false, error: "Please verify your email before uploading images." };
  }

  // Require founder role (or admin)
  if (authData.profile.role !== "founder" && authData.profile.role !== "admin") {
    return { success: false, error: "Only founders can upload startup images." };
  }

  // Rate limit: 10 uploads per user per hour
  const rateLimitKey = `upload:user:${authData.user.id}`;
  const rateLimitResult = await checkRateLimit(rateLimitKey, 10, 3600);
  if (!rateLimitResult.allowed) {
    return { success: false, error: "Upload rate limit exceeded: Maximum 10 uploads per hour." };
  }

  // Max 20 live objects per user in startup-images bucket
  try {
    const admin = createAdminClient();
    const { data: objects, error: listError } = await admin.storage
      .from("startup-images")
      .list(authData.user.id);

    if (!listError && objects && objects.length >= 20) {
      return {
        success: false,
        error: "Image storage limit reached: A maximum of 20 images is permitted per account.",
      };
    }
  } catch (err: unknown) {
    if (process.env.NODE_ENV === "production") {
      throw err;
    }
    // In local dev without keys, proceed
  }

  try {
    const file = formData.get("file");
    if (!file || !(file instanceof Blob)) {
      return { success: false, error: "No image file provided." };
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const declaredMime = file.type || undefined;

    const result = await uploadStartupImage(buffer, authData.user.id, declaredMime);
    return { success: true, url: result.url, path: result.path };
  } catch (err: unknown) {
    return { success: false, error: formatActionError(err) };
  }
}

const documentKindSchema = z.enum([
  "pitch_deck",
  "financial_projection",
  "supporting",
]);

/**
 * Upload a confidential startup document (pitch deck, financial projection, or supporting doc)
 * into the private 'startup-documents' bucket (authenticated verified founders/admins only).
 */
export async function uploadStartupDocumentAction(formData: FormData): Promise<
  | { success: false; error: string }
  | { success: true; path: string; name: string; size: number }
> {
  const authData = await getCurrentUserProfile();
  if (!authData) {
    return { success: false, error: "unauthenticated" };
  }

  if (!authData.user.email_confirmed_at) {
    return { success: false, error: "Please verify your email before uploading documents." };
  }

  if (authData.profile.role !== "founder" && authData.profile.role !== "admin") {
    return { success: false, error: "Only founders can upload startup documents." };
  }

  const parsedKind = documentKindSchema.safeParse(formData.get("kind"));
  if (!parsedKind.success) {
    return { success: false, error: "Invalid document category." };
  }

  const rateLimitKey = `upload-doc:user:${authData.user.id}`;
  const rateLimitResult = await checkRateLimit(rateLimitKey, 20, 3600);
  if (!rateLimitResult.allowed) {
    return {
      success: false,
      error: "Upload rate limit exceeded: Maximum 20 document uploads per hour.",
    };
  }

  try {
    const file = formData.get("file");
    if (!file || !(file instanceof Blob)) {
      return { success: false, error: "No document file provided." };
    }

    const originalName =
      typeof (file as File).name === "string" && (file as File).name.trim()
        ? (file as File).name
        : "document";

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const declaredMime = file.type || undefined;

    const result = await uploadStartupDocument(
      buffer,
      authData.user.id,
      parsedKind.data as DocumentKind,
      originalName,
      declaredMime
    );

    return {
      success: true,
      path: result.path,
      name: result.name,
      size: result.size,
    };
  } catch (err: unknown) {
    return { success: false, error: formatActionError(err) };
  }
}

/**
 * Generate 60-second signed download links for a startup's confidential documents.
 * Allowed ONLY for the startup's owner or an admin.
 */
export async function getStartupDocumentLinksAction(
  startupId: string
): Promise<
  | ({ success: true } & StartupDocumentLinksResult)
  | { error: string }
> {
  const authData = await getCurrentUserProfile();
  if (!authData) {
    return { error: "unauthenticated" };
  }

  const parsedId = z.string().uuid("Invalid startup ID.").safeParse(startupId);
  if (!parsedId.success) {
    return { error: "Invalid startup ID." };
  }

  try {
    const isAdmin = authData.profile.role === "admin";
    const links = await getStartupDocumentLinks(
      parsedId.data,
      authData.user.id,
      isAdmin
    );
    return { success: true, ...links };
  } catch (err: unknown) {
    return { error: formatActionError(err) };
  }
}

/**
 * Submit a startup (authenticated verified founders only, protected by CAPTCHA)
 */
export async function submitStartupAction(rawData: unknown, plan?: unknown) {
  const authData = await getCurrentUserProfile();
  if (!authData) {
    return { error: "unauthenticated" };
  }

  const { user, profile } = authData;

  if (!user.email_confirmed_at) {
    return { error: "Please verify your email first." };
  }

  if (profile.role !== "founder" && profile.role !== "admin") {
    return {
      error:
        "Only users with the Founder role can submit startups. Please update your role or register as a founder.",
    };
  }

  // Validate plan choice (enum basic|investor_connect|investor_ready, default basic)
  let targetPlan: PlanKey = DEFAULT_PLAN;
  const rawPlan =
    plan !== undefined
      ? plan
      : typeof rawData === "object" && rawData !== null && "plan" in rawData
      ? (rawData as { plan?: unknown }).plan
      : undefined;

  if (rawPlan !== undefined) {
    const parsedPlan = planEnumSchema.safeParse(rawPlan);
    if (!parsedPlan.success) {
      return { error: "Invalid listing plan selected. Please choose Startup Listing, Investor Connect, or Investor Ready+Connect." };
    }
    targetPlan = parsedPlan.data;
  }

  try {
    // Extract captchaToken if provided in rawData
    const dataObj = (typeof rawData === "object" && rawData !== null ? rawData : {}) as Record<string, unknown>;
    const captchaToken = extractCaptchaToken(dataObj);

    const ip = await getRequestIp();
    const captchaRes = await verifyTurnstileToken(captchaToken, ip);
    if (!captchaRes.success) {
      return { error: captchaRes.error || "Security verification failed." };
    }

    // Rate limit per user (at most 5 submissions per hour)
    const userLimit = await checkRateLimit(`submit:user:${user.id}`, 5, 3600);
    if (!userLimit.allowed) {
      return { error: RATE_LIMIT_MESSAGE };
    }

    const validated = createStartupSchema.parse(rawData);
    const created = await createStartup(validated, user.id);
    const {
      sortPriority: _sortPriority,
      pitchDeckPath: _pitchDeckPath,
      financialProjectionPath: _financialProjectionPath,
      supportingDocsJson: _supportingDocsJson,
      ...publicCreated
    } = created;
    void _sortPriority;
    void _pitchDeckPath;
    void _financialProjectionPath;
    void _supportingDocsJson;

    // Create or retrieve Razorpay order for this submission
    const orderInfo = await getOrCreateStartupOrder(created.id, user.id, targetPlan);

    // If payment is not required (development only when Razorpay keys are unset)
    if (!orderInfo.paymentRequired) {
      await markPaymentPaid({
        razorpayOrderId: orderInfo.orderId,
        razorpayPaymentId: `mock_pay_${created.id.slice(0, 8)}`,
      });
      revalidatePath("/me/submissions");
      return {
        success: true,
        startup: publicCreated,
        paymentRequired: false,
      };
    }

    revalidatePath("/me/submissions");
    return {
      success: true,
      startup: publicCreated,
      paymentRequired: true,
      order: {
        orderId: orderInfo.orderId,
        amount: orderInfo.amount,
        currency: orderInfo.currency,
        keyId: orderInfo.keyId,
        plan: orderInfo.plan,
      },
    };
  } catch (err: unknown) {
    return { error: formatActionError(err) };
  }
}

/**
 * Get or resume Razorpay order for an awaiting_payment startup
 */
export async function getStartupPaymentOrderAction(startupId: string, plan?: unknown) {
  const authData = await getCurrentUserProfile();
  if (!authData) {
    return { error: "unauthenticated" };
  }

  let targetPlan: PlanKey = DEFAULT_PLAN;
  if (plan !== undefined) {
    const parsedPlan = planEnumSchema.safeParse(plan);
    if (!parsedPlan.success) {
      return { error: "Invalid listing plan selected. Please choose Startup Listing, Investor Connect, or Investor Ready+Connect." };
    }
    targetPlan = parsedPlan.data;
  }

  try {
    const orderInfo = await getOrCreateStartupOrder(startupId, authData.user.id, targetPlan);
    return { success: true, ...orderInfo };
  } catch (err: unknown) {
    return { error: formatActionError(err) };
  }
}

/**
 * Get Razorpay order for upgrading a startup's listing plan
 */
export async function getStartupUpgradeOrderAction(startupId: string, plan: unknown) {
  const authData = await getCurrentUserProfile();
  if (!authData) {
    return { error: "unauthenticated" };
  }

  const parsedPlan = planEnumSchema.safeParse(plan);
  if (!parsedPlan.success) {
    return {
      error:
        "Invalid listing plan selected. Please choose Startup Listing, Investor Connect, or Investor Ready+Connect.",
    };
  }

  try {
    const orderInfo = await getOrCreateUpgradeOrder(
      startupId,
      authData.user.id,
      parsedPlan.data
    );

    if (!orderInfo.paymentRequired) {
      await markPaymentPaid({
        razorpayOrderId: orderInfo.orderId,
        razorpayPaymentId: `mock_pay_upg_${startupId.slice(0, 8)}`,
      });
      revalidatePath("/me/submissions");
      revalidatePath("/admin");
    }

    return { success: true, ...orderInfo };
  } catch (err: unknown) {
    return { error: formatActionError(err) };
  }
}

/**
 * Authoritative client payment confirmation
 * 1. Verifies HMAC-SHA256 signature with RAZORPAY_KEY_SECRET using timingSafeEqual
 * 2. Confirms order belongs to startup owned by current user
 * 3. Fetches payment from Razorpay and checks status captured/authorized, amount and currency equal what we stored
 * 4. Calls markPaymentPaid
 */
export async function confirmPaymentAction(params: {
  startupId: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}) {
  const authData = await getCurrentUserProfile();
  if (!authData) {
    return { error: "unauthenticated" };
  }

  const { startupId, razorpayOrderId, razorpayPaymentId, razorpaySignature } = params;

  if (!startupId || !razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
    return { error: "Missing required payment parameters." };
  }

  try {
    // 1. Verify HMAC-SHA256 signature
    const isValidSignature = verifyPaymentSignature({
      orderId: razorpayOrderId,
      paymentId: razorpayPaymentId,
      signature: razorpaySignature,
    });

    if (!isValidSignature) {
      return { error: "Invalid payment signature verification failed." };
    }

    // 2. Confirm order belongs to a startup owned by current user
    const [paymentRecord] = await db
      .select({
        id: payments.id,
        startupId: payments.startupId,
        userId: payments.userId,
        amountCents: payments.amountCents,
        currency: payments.currency,
        status: payments.status,
      })
      .from(payments)
      .where(eq(payments.razorpayOrderId, razorpayOrderId))
      .limit(1);

    if (!paymentRecord) {
      return { error: "Payment order record not found." };
    }

    if (paymentRecord.startupId !== startupId) {
      return { error: "Payment does not match this startup." };
    }

    if (paymentRecord.userId !== authData.user.id) {
      return { error: "Forbidden: You do not own this submission." };
    }

    // Check if already paid or refunded
    if (paymentRecord.status === "paid") {
      return { success: true };
    }

    if (paymentRecord.status === "refunded") {
      return {
        error: "Payment was refunded.",
      };
    }

    // 3. To be safe, fetch payment from Razorpay API and check status, order_id, amount, and currency
    const paymentFromRzp = await fetchRazorpayPayment(razorpayPaymentId);
    if (!paymentFromRzp) {
      return { error: "Failed to verify payment with Razorpay." };
    }

    // Only mark paid after Razorpay confirms payment is captured (an authorized payment is not captured yet)
    if (paymentFromRzp.status !== "captured") {
      return {
        error: `Payment is not captured (status: ${paymentFromRzp.status}). An authorized payment is not captured yet.`,
      };
    }

    // Verify fetched Razorpay payment's order_id matches the order being confirmed
    if (paymentFromRzp.order_id !== razorpayOrderId) {
      return { error: "Payment order ID mismatch." };
    }

    if (paymentFromRzp.amount !== paymentRecord.amountCents) {
      return { error: "Payment amount mismatch." };
    }

    if (paymentFromRzp.currency !== paymentRecord.currency) {
      return { error: "Payment currency mismatch." };
    }

    // 4. Mark paid (single idempotent function)
    const result = await markPaymentPaid({
      razorpayOrderId,
      razorpayPaymentId,
    });

    if (!result.success) {
      return { error: result.error || "Failed to mark payment as paid." };
    }

    revalidatePath("/me/submissions");
    revalidatePath("/admin");
    return { success: true };
  } catch (err: unknown) {
    return { error: formatActionError(err) };
  }
}

/**
 * Edit a pending startup (owner or admin)
 */
export async function updateStartupAction(startupId: string, rawData: unknown) {
  const authData = await getCurrentUserProfile();
  if (!authData) {
    return { error: "unauthenticated" };
  }

  try {
    const isAdmin = authData.profile.role === "admin";
    const updated = await updateStartup(startupId, rawData, authData.user.id, isAdmin);
    const {
      sortPriority: _sortPriority,
      pitchDeckPath: _pitchDeckPath,
      financialProjectionPath: _financialProjectionPath,
      supportingDocsJson: _supportingDocsJson,
      ...publicUpdated
    } = updated as typeof updated & {
      isPinned?: unknown;
    };
    void _sortPriority;
    void _pitchDeckPath;
    void _financialProjectionPath;
    void _supportingDocsJson;
    delete publicUpdated.isPinned;
    revalidatePath("/me/submissions");
    revalidatePath(`/startup/${updated.slug}`);
    revalidatePath("/admin");
    return { success: true, startup: publicUpdated };
  } catch (err: unknown) {
    return { error: formatActionError(err) };
  }
}

/**
 * Delete a pending startup (owner or admin)
 */
export async function deleteStartupAction(startupId: string) {
  const authData = await getCurrentUserProfile();
  if (!authData) {
    return { error: "unauthenticated" };
  }

  try {
    const isAdmin = authData.profile.role === "admin";
    await deleteStartup(startupId, authData.user.id, isAdmin);
    revalidatePath("/me/submissions");
    revalidatePath("/admin");
    revalidatePath("/");
    revalidateTag("public-home");
    revalidatePath("/browse");
    return { success: true };
  } catch (err: unknown) {
    return { error: formatActionError(err) };
  }
}

/**
 * Moderate a startup (admin only)
 */
export async function moderateStartupAction(
  idOrSlug: string,
  status: "approved" | "rejected" | "pending",
  rejectionReason?: string
) {
  const authData = await getCurrentUserProfile();
  if (!authData || authData.profile.role !== "admin") {
    return { error: "Forbidden: Admin privileges required." };
  }

  try {
    const updated = await moderateStartup(idOrSlug, status, authData.user.id, rejectionReason);
    revalidatePath("/admin");
    revalidatePath("/");
    revalidateTag("public-home");
    revalidatePath("/browse");
    return { success: true, startup: updated };
  } catch (err: unknown) {
    return { error: formatActionError(err) };
  }
}

const pinStartupInputSchema = z.object({
  startupId: z.string().uuid("Invalid startup ID."),
  pinned: z.boolean(),
});

/**
 * Pin or unpin an approved startup (admin only)
 */
export async function pinStartupAction(
  startupId: string,
  pinned: boolean
): Promise<{ ok: true } | { ok: false; error: string }> {
  const authData = await getCurrentUserProfile();
  if (!authData || authData.profile.role !== "admin") {
    return { ok: false, error: "Forbidden: Admin privileges required." };
  }

  const parsed = pinStartupInputSchema.safeParse({ startupId, pinned });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message || "Invalid input." };
  }

  try {
    await setStartupPinned(parsed.data.startupId, parsed.data.pinned, authData.user.id);
    revalidatePath("/admin");
    revalidatePath("/");
    revalidateTag("public-home");
    revalidatePath("/browse");
    revalidatePath("/months", "layout");
    revalidatePath("/categories", "layout");
    revalidatePath("/countries", "layout");
    return { ok: true };
  } catch (err: unknown) {
    return { ok: false, error: formatActionError(err) };
  }
}

const topTenMonthSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])-01$/, "Invalid month format (expected YYYY-MM-01).");

const getTopTenAdminDataSchema = z.object({
  month: topTenMonthSchema,
  includeAllMonths: z.boolean(),
});

const setMonthlyTopStartupsSchema = z.object({
  month: topTenMonthSchema,
  entries: z
    .array(
      z.object({
        rank: z.number().int().min(1).max(10),
        startupId: z.string().uuid("Invalid startup ID."),
      })
    )
    .max(10, "At most 10 entries are allowed.")
    .superRefine((items, ctx) => {
      const ranks = new Set<number>();
      const ids = new Set<string>();
      for (const item of items) {
        if (ranks.has(item.rank)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Duplicate rank ${item.rank}.`,
          });
        }
        ranks.add(item.rank);
        if (ids.has(item.startupId)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Duplicate startup selected.",
          });
        }
        ids.add(item.startupId);
      }
    }),
});

/**
 * Fetch eligible startups and current Top 10 entries for a given month (admin only)
 */
export async function getTopTenAdminDataAction(
  month: string,
  includeAllMonths: boolean
) {
  const authData = await getCurrentUserProfile();
  if (!authData || authData.profile.role !== "admin") {
    return { error: "Forbidden: Admin privileges required." };
  }

  const parsed = getTopTenAdminDataSchema.safeParse({ month, includeAllMonths });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || "Invalid input." };
  }

  try {
    const data = await getTopTenAdminData(
      parsed.data.month,
      parsed.data.includeAllMonths
    );
    return data;
  } catch (err: unknown) {
    return { error: formatActionError(err) };
  }
}

/**
 * Atomically replace a month's Top 10 startups (admin only)
 */
export async function setMonthlyTopStartupsAction(
  month: string,
  entries: Array<{ rank: number; startupId: string }>
) {
  const authData = await getCurrentUserProfile();
  if (!authData || authData.profile.role !== "admin") {
    return { error: "Forbidden: Admin privileges required." };
  }

  const parsed = setMonthlyTopStartupsSchema.safeParse({ month, entries });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || "Invalid input." };
  }

  const currentMonth = toUtcDateString(getUtcMonthStart(new Date()));
  if (parsed.data.month > currentMonth) {
    return { error: "Cannot set Top 10 for a future month." };
  }

  try {
    await setMonthlyTopStartups(
      parsed.data.month,
      parsed.data.entries,
      authData.user.id
    );
    revalidatePath("/");
    revalidateTag("public-home");
    revalidatePath("/admin");
    return { success: true };
  } catch (err: unknown) {
    return { error: formatActionError(err) };
  }
}

/**
 * Hide a comment (admin only)
 */
export async function hideCommentAction(commentId: string) {
  const authData = await getCurrentUserProfile();
  if (!authData || authData.profile.role !== "admin") {
    return { error: "Forbidden: Admin privileges required." };
  }

  try {
    const updated = await hideComment(commentId, authData.user.id);
    revalidatePath("/admin");
    return { success: true, comment: updated };
  } catch (err: unknown) {
    return { error: formatActionError(err) };
  }
}

/**
 * Upsert/update investor region count (admin only)
 */
export async function upsertInvestorRegionAction(input: unknown) {
  const authData = await getCurrentUserProfile();
  if (!authData || authData.profile.role !== "admin") {
    return { error: "Forbidden: Admin privileges required." };
  }

  const parsed = investorRegionSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || "Invalid input." };
  }

  try {
    await upsertInvestorRegion(
      parsed.data.countryCode,
      parsed.data.investors,
      parsed.data.countryName
    );
    revalidatePath("/admin");
    return { success: true };
  } catch (err: unknown) {
    return { error: formatActionError(err) };
  }
}

/**
 * Delete investor region (admin only)
 */
export async function deleteInvestorRegionAction(countryCode: string) {
  const authData = await getCurrentUserProfile();
  if (!authData || authData.profile.role !== "admin") {
    return { error: "Forbidden: Admin privileges required." };
  }

  if (typeof countryCode !== "string" || !countryCode.trim()) {
    return { error: "Invalid country code." };
  }

  try {
    await deleteInvestorRegion(countryCode);
    revalidatePath("/admin");
    return { success: true };
  } catch (err: unknown) {
    return { error: formatActionError(err) };
  }
}

/**
 * List investor regions for admin panel
 */
export async function getAdminInvestorRegionsAction() {
  const authData = await getCurrentUserProfile();
  if (!authData || authData.profile.role !== "admin") {
    return { error: "Forbidden: Admin privileges required." };
  }

  try {
    const regions = await getAdminInvestorRegions();
    return { success: true, regions };
  } catch (err: unknown) {
    return { error: formatActionError(err) };
  }
}

/**
 * Allow a Google / OAuth user with 'community' role to pick their initial role (founder or investor, never admin).
 * Can only be performed once (when role_chosen_at IS NULL and current role is 'community').
 */
export async function chooseInitialRoleAction(role: "founder" | "investor") {
  const authData = await getCurrentUserProfile();
  if (!authData) {
    return { error: "unauthenticated" };
  }

  if (authData.profile.role === "admin") {
    return { error: "Forbidden: Admin accounts cannot change their role." };
  }

  if (!["founder", "investor"].includes(role)) {
    return { error: "Invalid role selected. Only founder or investor may be chosen." };
  }

  try {
    const [freshProfile] = await db
      .select({
        role: profiles.role,
        roleChosenAt: profiles.roleChosenAt,
      })
      .from(profiles)
      .where(eq(profiles.id, authData.user.id))
      .limit(1);

    if (!freshProfile) {
      return { error: "Profile not found." };
    }

    if (freshProfile.role === "admin") {
      return { error: "Forbidden: Admin accounts cannot change their role." };
    }

    if (freshProfile.role !== "community") {
      return { error: "Role cannot be changed once established." };
    }

    if (freshProfile.roleChosenAt) {
      return { error: "Initial role has already been chosen." };
    }

    const now = new Date();
    await db
      .update(profiles)
      .set({
        role,
        roleChosenAt: now,
        updatedAt: now,
      })
      .where(
        and(
          eq(profiles.id, authData.user.id),
          eq(profiles.role, "community"),
          sql`${profiles.roleChosenAt} IS NULL`
        )
      );

    await db.insert(auditLog).values({
      actorId: authData.user.id,
      action: `profile.initial_role:${role}`,
      targetType: "profile",
      targetId: authData.user.id,
      metadata: { previous_role: "community", new_role: role },
    });

    revalidatePath("/", "layout");
    return { success: true, role };
  } catch (err: unknown) {
    return { error: formatActionError(err) };
  }
}

/**
 * Allow a Google / OAuth user with 'community' role who wishes to remain 'community' to record their choice.
 * Sets role_chosen_at = now() only if role === "community" and role_chosen_at IS NULL.
 * Can only be performed once (same guards, audit-log like the existing action, never touches admin).
 */
export async function chooseCommunityRoleAction() {
  const authData = await getCurrentUserProfile();
  if (!authData) {
    return { error: "unauthenticated" };
  }

  if (authData.profile.role === "admin") {
    return { error: "Forbidden: Admin accounts cannot change their role." };
  }

  try {
    const [freshProfile] = await db
      .select({
        role: profiles.role,
        roleChosenAt: profiles.roleChosenAt,
      })
      .from(profiles)
      .where(eq(profiles.id, authData.user.id))
      .limit(1);

    if (!freshProfile) {
      return { error: "Profile not found." };
    }

    if (freshProfile.role === "admin") {
      return { error: "Forbidden: Admin accounts cannot change their role." };
    }

    if (freshProfile.role !== "community") {
      return { error: "Role cannot be changed once established." };
    }

    if (freshProfile.roleChosenAt) {
      return { error: "Initial role has already been chosen." };
    }

    const now = new Date();
    await db
      .update(profiles)
      .set({
        roleChosenAt: now,
        updatedAt: now,
      })
      .where(
        and(
          eq(profiles.id, authData.user.id),
          eq(profiles.role, "community"),
          sql`${profiles.roleChosenAt} IS NULL`
        )
      );

    await db.insert(auditLog).values({
      actorId: authData.user.id,
      action: "profile.initial_role:community",
      targetType: "profile",
      targetId: authData.user.id,
      metadata: { previous_role: "community", new_role: "community" },
    });

    revalidatePath("/", "layout");
    return { success: true, role: "community" };
  } catch (err: unknown) {
    return { error: formatActionError(err) };
  }
}

/**
 * Sign In with email & password
 */
export async function signInAction(formData: FormData) {
  try {
    const email = formData.get("email")?.toString()?.trim();
    const password = formData.get("password")?.toString();

    if (!email || !password) {
      return { error: "Email and password are required." };
    }

    const emailHash = hashEmail(email);
    const emailLimit = await checkRateLimit(
      `auth:signin:email:${emailHash}`,
      10,
      900
    );
    if (!emailLimit.allowed) {
      return { error: RATE_LIMIT_MESSAGE };
    }

    const ip = await getRequestIp();
    if (ip !== null) {
      const ipLimit = await checkRateLimit(`auth:signin:ip:${ip}`, 10, 900);
      if (!ipLimit.allowed) {
        return { error: RATE_LIMIT_MESSAGE };
      }
    }

    const supabase = await createClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error || !data.user) {
      return { error: "Email or password is incorrect." };
    }

    revalidatePath("/", "layout");
    return { success: true };
  } catch (err: unknown) {
    return { error: formatActionError(err) };
  }
}

/**
 * Sign Up with email, password & chosen role metadata (protected by CAPTCHA)
 */
export async function signUpAction(formData: FormData) {
  try {
    const email = formData.get("email")?.toString()?.trim();
    const password = formData.get("password")?.toString();
    const name = formData.get("name")?.toString()?.trim() || "";
    const role = formData.get("role")?.toString()?.trim() || "community";
    const captchaToken = extractCaptchaToken(formData);

    if (!email || !password) {
      return { error: "Email and password are required." };
    }

    if (password.length < 10) {
      return { error: "Password must be at least 10 characters long." };
    }

    const ip = await getRequestIp();
    const captchaRes = await verifyTurnstileToken(captchaToken, ip);
    if (!captchaRes.success) {
      return { error: captchaRes.error || "Security verification failed." };
    }

    const emailHash = hashEmail(email);
    const emailLimit = await checkRateLimit(
      `auth:signup:email:${emailHash}`,
      5,
      3600
    );
    if (!emailLimit.allowed) {
      return { error: RATE_LIMIT_MESSAGE };
    }

    if (ip !== null) {
      const ipLimit = await checkRateLimit(`auth:signup:ip:${ip}`, 10, 3600);
      if (!ipLimit.allowed) {
        return { error: RATE_LIMIT_MESSAGE };
      }
    } else {
      const globalLimit = await checkRateLimit("auth:signup:global", 200, 3600);
      if (!globalLimit.allowed) {
        return { error: RATE_LIMIT_MESSAGE };
      }
    }

    const safeRole = ["founder", "investor", "community"].includes(role)
      ? role
      : "community";

    const supabase = await createClient();
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          name,
          role: safeRole,
        },
      },
    });

    if (error) {
      const msg = error.message?.toLowerCase() || "";
      if (
        msg.includes("already registered") ||
        msg.includes("user already exists")
      ) {
        return {
          success: true,
          needsConfirmation: true,
          email,
          message: "If an account exists, we sent an email.",
        };
      }
      return { error: formatActionError(error) };
    }

    if (data.session) {
      revalidatePath("/", "layout");
      return { success: true, needsConfirmation: false };
    }

    return {
      success: true,
      needsConfirmation: true,
      email,
      message: "If an account exists, we sent an email.",
    };
  } catch (err: unknown) {
    return { error: formatActionError(err) };
  }
}

/**
 * Sign Out
 */
export async function signOutAction() {
  try {
    const supabase = await createClient();
    await supabase.auth.signOut();
  } catch (err: unknown) {
    console.error("[SignOut Error]:", err);
  }
  revalidatePath("/", "layout");
  redirect("/");
}

/**
 * Forgot password (protected by CAPTCHA)
 */
export async function forgotPasswordAction(formData: FormData) {
  try {
    const email = formData.get("email")?.toString()?.trim();
    const captchaToken = extractCaptchaToken(formData);

    if (!email) {
      return { error: "Email is required." };
    }

    const ip = await getRequestIp();
    const captchaRes = await verifyTurnstileToken(captchaToken, ip);
    if (!captchaRes.success) {
      return { error: captchaRes.error || "Security verification failed." };
    }

    const emailHash = hashEmail(email);
    const emailLimit = await checkRateLimit(
      `auth:forgot:email:${emailHash}`,
      5,
      3600
    );
    if (!emailLimit.allowed) {
      return { error: RATE_LIMIT_MESSAGE };
    }

    if (ip !== null) {
      const ipLimit = await checkRateLimit(`auth:forgot:ip:${ip}`, 5, 3600);
      if (!ipLimit.allowed) {
        return { error: RATE_LIMIT_MESSAGE };
      }
    } else {
      const globalLimit = await checkRateLimit("auth:forgot:global", 200, 3600);
      if (!globalLimit.allowed) {
        return { error: RATE_LIMIT_MESSAGE };
      }
    }

    const supabase = await createClient();
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${siteUrl}/auth/callback?redirect=${encodeURIComponent("/reset-password")}`,
    });

    if (error) {
      const lowerMsg = (error.message || "").toLowerCase();
      const errorCode =
        "code" in error && typeof (error as { code?: unknown }).code === "string"
          ? (error as { code: string }).code.toLowerCase()
          : "";
      const errorStatus =
        "status" in error && typeof (error as { status?: unknown }).status === "number"
          ? (error as { status: number }).status
          : undefined;

      if (
        errorStatus === 429 ||
        errorCode === "over_email_send_rate_limit" ||
        lowerMsg.includes("over_email_send_rate_limit") ||
        lowerMsg.includes("rate limit")
      ) {
        return { error: RATE_LIMIT_MESSAGE };
      }

      captureException(error, {
        actionName: "forgotPasswordAction",
        extra: { emailHash },
      });
    }

    return {
      success: true,
      message: "If an account exists, we sent an email.",
    };
  } catch (err: unknown) {
    return { error: formatActionError(err) };
  }
}

/**
 * Reset password (protected by CAPTCHA)
 */
export async function resetPasswordAction(formData: FormData) {
  try {
    const password = formData.get("password")?.toString();
    const captchaToken = extractCaptchaToken(formData);

    if (!password || password.length < 10) {
      return { error: "Password must be at least 10 characters long." };
    }

    const ip = await getRequestIp();
    const captchaRes = await verifyTurnstileToken(captchaToken, ip);
    if (!captchaRes.success) {
      return { error: captchaRes.error || "Security verification failed." };
    }

    const supabase = await createClient();
    const { error } = await supabase.auth.updateUser({
      password,
    });

    if (error) {
      if ((error.message || "").toLowerCase().includes("auth session missing")) {
        return {
          error:
            "Your reset link has expired or was opened in a different browser. Please request a new link.",
        };
      }
      return { error: formatActionError(error) };
    }

    revalidatePath("/", "layout");
    return { success: true };
  } catch (err: unknown) {
    return { error: formatActionError(err) };
  }
}


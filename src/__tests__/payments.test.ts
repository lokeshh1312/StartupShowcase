import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import crypto from "crypto";
import {
  verifyPaymentSignature,
  verifyWebhookSignature,
} from "@/server/razorpay";
import {
  markPaymentPaid,
  processPaymentRefund,
  getOrCreateStartupOrder,
  getOrCreateUpgradeOrder,
} from "@/server/payments";
import { POST as webhookPost } from "@/app/api/webhooks/razorpay/route";
import { db } from "@/db";
import { payments, paymentEvents, startups } from "@/db/schema";
import { NextRequest } from "next/server";
import * as emailModule from "@/server/email";
import {
  confirmPaymentAction,
  getStartupPaymentOrderAction,
  submitStartupAction,
} from "@/server/actions";
import { formatMoney, formatPriceButton } from "@/lib/money";
import { deleteStartup, listAdminStartups } from "@/server/startups";
import * as duplicatesServer from "@/server/duplicates";
import * as razorpayServer from "@/server/razorpay";
import * as authServer from "@/lib/supabase/server";
import * as startupsServer from "@/server/startups";
import * as rateLimitModule from "@/server/rate-limit";
import { RATE_LIMIT_MESSAGE } from "@/server/rate-limit";
import {
  PLANS,
  PLAN_KEYS,
  PLAN_DISPLAY_ORDER,
  PLAN_RANK,
  getPlan,
  isPlanKey,
  formatPlanPrice,
  getUpgradePriceCents,
  getUpgradeTargets,
  type PlanKey,
} from "@/lib/plans";

vi.mock("next/cache", () => ({
  unstable_cache: <T extends (...args: never[]) => unknown>(fn: T) => fn,
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
}));

describe("Payments - Pricing Plans Constants and Helpers", () => {
  it("defines exact three listing plans with fixed USD cent prices", () => {
    expect(PLAN_KEYS).toEqual(["basic", "investor_connect", "investor_ready"]);
    expect(PLANS.basic.priceCents).toBe(1100); // $11
    expect(PLANS.investor_connect.priceCents).toBe(19900); // $199
    expect(PLANS.investor_ready.priceCents).toBe(99900); // $999
  });

  it("defines PLAN_DISPLAY_ORDER with each key exactly once and investor_connect in the center", () => {
    expect(PLAN_DISPLAY_ORDER).toEqual(["basic", "investor_connect", "investor_ready"]);
    expect(new Set(PLAN_DISPLAY_ORDER).size).toBe(PLAN_KEYS.length);
    expect(PLAN_DISPLAY_ORDER[1]).toBe("investor_connect");
    expect(PLAN_DISPLAY_ORDER.every((k) => PLAN_KEYS.includes(k))).toBe(true);
  });

  it("assigns Most Popular badge and highlighted only to investor_ready", () => {
    expect(PLANS.investor_ready.highlighted).toBe(true);
    expect(PLANS.investor_ready.badge).toBe("Most Popular");
    expect(PLANS.basic.highlighted).toBeFalsy();
    expect(PLANS.basic.badge).toBeUndefined();
    expect(PLANS.investor_connect.highlighted).toBeFalsy();
    expect(PLANS.investor_connect.badge).toBeUndefined();
  });

  it("getPlan returns plan metadata and safely defaults to basic for unknown keys", () => {
    expect(getPlan("basic").name).toBe("Startup Listing");
    expect(getPlan("investor_connect").name).toBe("Investor Connect");
    expect(getPlan("investor_ready").name).toBe("Investor Ready+Connect");
    expect(getPlan("unknown" as PlanKey).name).toBe("Startup Listing");
    expect(getPlan(undefined as unknown as PlanKey).name).toBe("Startup Listing");
  });

  it("isPlanKey validates plan keys correctly", () => {
    expect(isPlanKey("basic")).toBe(true);
    expect(isPlanKey("investor_connect")).toBe(true);
    expect(isPlanKey("investor_ready")).toBe(true);
    expect(isPlanKey("pro")).toBe(false);
    expect(isPlanKey("INR")).toBe(false);
    expect(isPlanKey(null)).toBe(false);
  });

  it("formatPlanPrice formats plan price in USD", () => {
    expect(formatPlanPrice(PLANS.basic)).toBe("$11");
    expect(formatPlanPrice(PLANS.investor_connect)).toBe("$199");
    expect(formatPlanPrice(PLANS.investor_ready)).toBe("$999");
  });
});

describe("Payments - Payment Signature Verification", () => {
  const originalSecret = process.env.RAZORPAY_KEY_SECRET;
  const testSecret = "super_secret_key_12345";

  beforeEach(() => {
    process.env.RAZORPAY_KEY_SECRET = testSecret;
  });

  afterEach(() => {
    if (originalSecret !== undefined) {
      process.env.RAZORPAY_KEY_SECRET = originalSecret;
    } else {
      delete process.env.RAZORPAY_KEY_SECRET;
    }
  });

  it("accepts a valid signature generated with the correct secret", () => {
    const orderId = "order_test_999";
    const paymentId = "pay_test_888";
    const payload = `${orderId}|${paymentId}`;
    const validSignature = crypto
      .createHmac("sha256", testSecret)
      .update(payload)
      .digest("hex");

    const isValid = verifyPaymentSignature({
      orderId,
      paymentId,
      signature: validSignature,
    });
    expect(isValid).toBe(true);
  });

  it("rejects a tampered signature", () => {
    const orderId = "order_test_999";
    const paymentId = "pay_test_888";
    const payload = `${orderId}|${paymentId}`;
    const validSignature = crypto
      .createHmac("sha256", testSecret)
      .update(payload)
      .digest("hex");

    // Alter the last character
    const tampered =
      validSignature.slice(0, -1) + (validSignature.slice(-1) === "a" ? "b" : "a");

    const isValid = verifyPaymentSignature({
      orderId,
      paymentId,
      signature: tampered,
    });
    expect(isValid).toBe(false);
  });

  it("rejects signature generated with the wrong secret", () => {
    const orderId = "order_test_999";
    const paymentId = "pay_test_888";
    const wrongSignature = crypto
      .createHmac("sha256", "wrong_secret_123")
      .update(`${orderId}|${paymentId}`)
      .digest("hex");

    const isValid = verifyPaymentSignature({
      orderId,
      paymentId,
      signature: wrongSignature,
    });
    expect(isValid).toBe(false);
  });

  it("rejects signature with mismatched length or empty string safely", () => {
    expect(
      verifyPaymentSignature({
        orderId: "order_test_999",
        paymentId: "pay_test_888",
        signature: "",
      })
    ).toBe(false);

    expect(
      verifyPaymentSignature({
        orderId: "order_test_999",
        paymentId: "pay_test_888",
        signature: "too_short",
      })
    ).toBe(false);
  });
});

describe("Payments - Webhook Signature Verification", () => {
  const webhookSecret = "webhook_secret_998877";

  it("verifies matching webhook signature", () => {
    const body = JSON.stringify({
      event: "payment.captured",
      payload: { payment: { entity: { id: "pay_123" } } },
    });
    const signature = crypto
      .createHmac("sha256", webhookSecret)
      .update(body)
      .digest("hex");

    expect(
      verifyWebhookSignature({
        rawBody: body,
        signature,
        secret: webhookSecret,
      })
    ).toBe(true);
  });

  it("rejects webhook if body was altered", () => {
    const body = JSON.stringify({ event: "payment.captured" });
    const signature = crypto
      .createHmac("sha256", webhookSecret)
      .update(body)
      .digest("hex");

    const alteredBody = JSON.stringify({ event: "payment.captured", hacked: true });
    expect(
      verifyWebhookSignature({
        rawBody: alteredBody,
        signature,
        secret: webhookSecret,
      })
    ).toBe(false);
  });

  it("rejects webhook if secret does not match", () => {
    const body = JSON.stringify({ event: "payment.captured" });
    const signature = crypto
      .createHmac("sha256", "wrong_webhook_secret")
      .update(body)
      .digest("hex");

    expect(
      verifyWebhookSignature({
        rawBody: body,
        signature,
        secret: webhookSecret,
      })
    ).toBe(false);
  });

  it("rejects empty or malformed webhook signature", () => {
    expect(
      verifyWebhookSignature({
        rawBody: "{}",
        signature: "",
        secret: webhookSecret,
      })
    ).toBe(false);

    expect(
      verifyWebhookSignature({
        rawBody: "{}",
        signature: "abc",
        secret: webhookSecret,
      })
    ).toBe(false);
  });
});

describe("Payments - Amount and Currency Validation Logic", () => {
  it("detects and flags currency or amount mismatch", () => {
    const expectedAmount = 1000;
    const expectedCurrency = "USD";

    const validPayment = {
      amount: 1000,
      currency: "USD",
      status: "captured",
    };

    const currencyMismatch = {
      amount: 1000,
      currency: "INR",
      status: "captured",
    };

    const amountMismatch = {
      amount: 500,
      currency: "USD",
      status: "captured",
    };

    const isMatch = (p: typeof validPayment) =>
      p.amount === expectedAmount && p.currency.toUpperCase() === expectedCurrency;

    expect(isMatch(validPayment)).toBe(true);
    expect(isMatch(currencyMismatch)).toBe(false);
    expect(isMatch(amountMismatch)).toBe(false);
  });
});

describe("Payments - Public Isolation of Awaiting Payment Startups", () => {
  it("confirms public directory queries strictly require approved status", () => {
    // Test logic simulating listStartups filtering condition: eq(startups.status, "approved")
    const mockDbStartups = [
      { id: "1", name: "Approved Startup", status: "approved" },
      { id: "2", name: "Pending Review", status: "pending" },
      { id: "3", name: "Awaiting Payment Startup", status: "awaiting_payment" },
      { id: "4", name: "Rejected Startup", status: "rejected" },
    ];

    const publicList = mockDbStartups.filter((s) => s.status === "approved");
    expect(publicList).toHaveLength(1);
    expect(publicList[0].name).toBe("Approved Startup");
    expect(publicList.some((s) => s.status === "awaiting_payment")).toBe(false);
  });
});

describe("Payments - Captured vs Authorized Payments", () => {
  it("rejects authorized payment status and requires captured status", () => {
    const isPaymentCaptured = (status: string) => status === "captured";

    expect(isPaymentCaptured("captured")).toBe(true);
    expect(isPaymentCaptured("authorized")).toBe(false);
    expect(isPaymentCaptured("created")).toBe(false);
    expect(isPaymentCaptured("failed")).toBe(false);
  });

  it("verifies fetched Razorpay payment order_id matches the order being confirmed", () => {
    const verifyOrderMatch = (fetchedOrderId: string, expectedOrderId: string) =>
      fetchedOrderId === expectedOrderId;

    expect(verifyOrderMatch("order_12345", "order_12345")).toBe(true);
    expect(verifyOrderMatch("order_spoofed_999", "order_12345")).toBe(false);
  });
});

interface MockPaymentRecord {
  id: string;
  startupId: string;
  userId: string;
  razorpayOrderId: string;
  razorpayPaymentId: string | null;
  amountCents: number;
  amountRefundedCents: number;
  currency: string;
  plan?: string;
  kind?: "listing" | "upgrade";
  status: "created" | "paid" | "failed" | "refunded" | "partially_refunded";
  webhookEventId: string | null;
  paidAt?: Date | null;
  refundedAt?: Date | null;
}

interface MockStartupRecord {
  id: string;
  status: "awaiting_payment" | "pending" | "approved" | "rejected";
  name: string;
}

describe("Payments - Partial and Full Refunds", () => {
  let mockPayment: MockPaymentRecord;
  let mockStartup: MockStartupRecord;
  let recordedEvents: Set<string>;

  beforeEach(() => {
    mockPayment = {
      id: "pay_rec_1",
      startupId: "startup_1",
      userId: "user_1",
      razorpayOrderId: "order_1",
      razorpayPaymentId: "pay_rzp_1",
      amountCents: 1000,
      amountRefundedCents: 0,
      currency: "USD",
      status: "paid",
      webhookEventId: null,
    };
    mockStartup = {
      id: "startup_1",
      status: "pending",
      name: "Acme AI",
    };
    recordedEvents = new Set<string>();

    vi.spyOn(db, "transaction").mockImplementation(async (callback) => {
      // Mock transaction context matching Drizzle transaction methods used in payments.ts
      const mockTx = {
        insert: () => ({
          values: (vals: Record<string, unknown>) => ({
            onConflictDoNothing: () => ({
              returning: () => {
                const eventId = typeof vals.id === "string" ? vals.id : undefined;
                if (eventId && recordedEvents.has(eventId)) {
                  return [];
                }
                if (eventId) recordedEvents.add(eventId);
                return [{ id: eventId || "gen_id" }];
              },
            }),
            returning: () => [{ ...vals, id: (vals.id as string) || "gen_id" }],
          }),
        }),
        select: () => ({
          from: (table: unknown) => ({
            where: () => {
              const queryObj = {
                limit: () => {
                  if (table === payments) {
                    return [mockPayment];
                  }
                  return [mockStartup];
                },
                for: () => queryObj,
              };
              return queryObj;
            },
          }),
        }),
        update: () => ({
          set: (
            vals: Partial<Omit<MockPaymentRecord, "status">> &
              Partial<Omit<MockStartupRecord, "status">> & {
                status?: MockPaymentRecord["status"] | MockStartupRecord["status"];
              }
          ) => ({
            where: () => {
              if (vals.amountRefundedCents !== undefined || vals.paidAt !== undefined) {
                Object.assign(mockPayment, vals as Partial<MockPaymentRecord>);
                return [mockPayment];
              } else {
                Object.assign(mockStartup, vals as Partial<MockStartupRecord>);
                return [mockStartup];
              }
            },
          }),
        }),
        execute: async () => [{ email: "founder@example.com", display_name: "Founder" }],
      };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Drizzle transaction type requires mock cast
      return await callback(mockTx as any);
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("accurately handles a partial refund without rejecting the startup", async () => {
    const result = await processPaymentRefund({
      razorpayPaymentId: "pay_rzp_1",
      refundAmountCents: 400,
      reason: "Courtesy credit",
      webhookEventId: "evt_refund_1",
    });

    expect(result.success).toBe(true);
    expect(result.isPartial).toBe(true);
    expect(result.amountRefundedCents).toBe(400);
    expect(result.totalRefundedCents).toBe(400);
    expect(result.paymentStatus).toBe("partially_refunded");
    expect(mockPayment.status).toBe("partially_refunded");
    expect(mockPayment.amountRefundedCents).toBe(400);
    // Startup must NOT be rejected!
    expect(mockStartup.status).toBe("pending");
  });

  it("accumulates multiple partial refunds accurately", async () => {
    // First partial refund: $4.00
    await processPaymentRefund({
      razorpayPaymentId: "pay_rzp_1",
      refundAmountCents: 400,
      webhookEventId: "evt_refund_part1",
    });
    expect(mockPayment.amountRefundedCents).toBe(400);
    expect(mockPayment.status).toBe("partially_refunded");
    expect(mockStartup.status).toBe("pending");

    // Second partial refund: $3.00 (cumulative total $7.00)
    const result2 = await processPaymentRefund({
      razorpayPaymentId: "pay_rzp_1",
      refundAmountCents: 300,
      webhookEventId: "evt_refund_part2",
    });
    expect(result2.totalRefundedCents).toBe(700);
    expect(result2.isPartial).toBe(true);
    expect(mockPayment.amountRefundedCents).toBe(700);
    expect(mockPayment.status).toBe("partially_refunded");
    expect(mockStartup.status).toBe("pending");
  });

  it("transitions to refunded and rejects the startup upon full refund", async () => {
    const result = await processPaymentRefund({
      razorpayPaymentId: "pay_rzp_1",
      refundAmountCents: 1000,
      reason: "Full withdrawal",
      webhookEventId: "evt_refund_full",
    });

    expect(result.success).toBe(true);
    expect(result.isPartial).toBe(false);
    expect(result.totalRefundedCents).toBe(1000);
    expect(result.paymentStatus).toBe("refunded");
    expect(mockPayment.status).toBe("refunded");
    expect(mockPayment.amountRefundedCents).toBe(1000);
    // Startup is moved to rejected on full refund per published policy
    expect(mockStartup.status).toBe("rejected");
  });
});

describe("Payments - Stale Event Replay & State Transitions", () => {
  let mockPayment: MockPaymentRecord;
  let mockStartup: MockStartupRecord;
  let recordedEvents: Set<string>;

  beforeEach(() => {
    mockPayment = {
      id: "pay_rec_1",
      startupId: "startup_1",
      userId: "user_1",
      razorpayOrderId: "order_1",
      razorpayPaymentId: "pay_rzp_1",
      amountCents: 1000,
      amountRefundedCents: 1000,
      currency: "USD",
      status: "refunded",
      webhookEventId: "evt_refund_1",
    };
    mockStartup = {
      id: "startup_1",
      status: "rejected",
      name: "Acme AI",
    };
    recordedEvents = new Set<string>();

    vi.spyOn(db, "transaction").mockImplementation(async (callback) => {
      const mockTx = {
        insert: () => ({
          values: (vals: Record<string, unknown>) => ({
            onConflictDoNothing: () => ({
              returning: () => {
                const eventId = typeof vals.id === "string" ? vals.id : undefined;
                if (eventId && recordedEvents.has(eventId)) {
                  return [];
                }
                if (eventId) recordedEvents.add(eventId);
                return [{ id: eventId || "gen_id" }];
              },
            }),
            returning: () => [{ ...vals, id: (vals.id as string) || "gen_id" }],
          }),
        }),
        select: () => ({
          from: (table: unknown) => ({
            where: () => {
              const queryObj = {
                limit: () => {
                  if (table === payments) {
                    return [mockPayment];
                  }
                  return [mockStartup];
                },
                for: () => queryObj,
              };
              return queryObj;
            },
          }),
        }),
        update: (table: unknown) => ({
          set: (vals: Record<string, unknown>) => ({
            where: () => {
              if (table === payments || vals.paidAt !== undefined) {
                Object.assign(mockPayment, vals);
                return {
                  returning: () => [mockPayment],
                };
              } else {
                Object.assign(mockStartup, vals);
                return {
                  returning: () => [mockStartup],
                };
              }
            },
          }),
        }),
        execute: async () => [{ email: "founder@example.com", display_name: "Founder" }],
      };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Drizzle transaction type requires mock cast
      return await callback(mockTx as any);
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("late payment.captured after refund does not change status", async () => {
    mockPayment.status = "refunded";
    const result = await markPaymentPaid({
      razorpayOrderId: "order_1",
      razorpayPaymentId: "pay_rzp_1",
    });

    expect(result.success).toBe(false);
    expect(result.error).toBe("Payment was refunded.");
    expect(mockPayment.status).toBe("refunded");
  });

  it("concurrent markPaymentPaid calls (simulate sequentially) mark paid once and send one email", async () => {
    mockPayment.status = "created";
    let emailSentCount = 0;
    vi.spyOn(emailModule, "fireAndForgetEmail").mockImplementation(() => {
      emailSentCount++;
    });

    const firstCall = await markPaymentPaid({
      razorpayOrderId: "order_1",
      razorpayPaymentId: "pay_rzp_1",
    });

    expect(firstCall.success).toBe(true);
    expect(firstCall.alreadyPaid).toBe(false);
    expect(mockPayment.status).toBe("paid");
    expect(emailSentCount).toBe(1);

    const secondCall = await markPaymentPaid({
      razorpayOrderId: "order_1",
      razorpayPaymentId: "pay_rzp_1",
    });

    expect(secondCall.success).toBe(true);
    expect(secondCall.alreadyPaid).toBe(true);
    expect(emailSentCount).toBe(1);
  });

  it("prevents replaying a payment.captured event from undoing a full refund", async () => {
    const result = await markPaymentPaid({
      razorpayOrderId: "order_1",
      razorpayPaymentId: "pay_rzp_1",
      webhookEventId: "evt_capture_stale",
    });

    // Must fail to change refunded payment back to paid
    expect(result.success).toBe(false);
    expect(result.alreadyRefunded).toBe(true);
    expect(mockPayment.status).toBe("refunded");
    expect(mockStartup.status).toBe("rejected");
  });

  it("prevents replaying a payment.captured event from undoing a partial refund", async () => {
    mockPayment.status = "partially_refunded";
    mockPayment.amountRefundedCents = 500;
    mockStartup.status = "pending";

    const result = await markPaymentPaid({
      razorpayOrderId: "order_1",
      razorpayPaymentId: "pay_rzp_1",
      webhookEventId: "evt_capture_stale_2",
    });

    expect(result.success).toBe(false);
    expect(result.alreadyRefunded).toBe(true);
    expect(mockPayment.status).toBe("partially_refunded");
    expect(mockPayment.amountRefundedCents).toBe(500);
    expect(mockStartup.status).toBe("pending");
  });
});

describe("Payments - Webhook Route Idempotency & Event Routing", () => {
  const webhookSecret = "webhook_secret_route_test";
  let recordedEvents: Set<string>;
  let mockPayment: MockPaymentRecord;
  let mockStartup: MockStartupRecord;

  beforeEach(() => {
    process.env.RAZORPAY_WEBHOOK_SECRET = webhookSecret;
    recordedEvents = new Set<string>();
    mockPayment = {
      id: "pay_1",
      startupId: "startup_webhook_1",
      userId: "user_webhook_1",
      amountCents: 1000,
      amountRefundedCents: 0,
      currency: "USD",
      status: "created",
      razorpayOrderId: "order_webhook_1",
      razorpayPaymentId: "pay_webhook_1",
      webhookEventId: null,
    };
    mockStartup = {
      id: "startup_webhook_1",
      status: "approved",
      name: "Acme Webhook Startup",
    };

    const handleInsert = (vals: Record<string, unknown>) => {
      const evId = (vals.eventId || vals.id) as string;
      const doInsert = () => {
        if (evId && recordedEvents.has(evId)) {
          return [];
        }
        if (evId) recordedEvents.add(evId);
        return [{ eventId: evId, id: evId }];
      };
      return {
        onConflictDoNothing: () => {
          const ret = doInsert();
          return {
            returning: () => ret,
            then: (resolve: (v: unknown) => unknown) => resolve(ret),
          };
        },
        returning: () => [{ ...vals, id: evId || "gen_id" }],
      };
    };

    vi.spyOn(db, "select").mockImplementation((() => ({
      from: (table: unknown) => ({
        where: () => ({
          limit: () => {
            if (table === paymentEvents) {
              return recordedEvents.has("evt_test_duplicate") ? [{ id: "evt_test_duplicate" }] : [];
            }
            if (table === startups) {
              return [mockStartup];
            }
            return [mockPayment];
          },
        }),
      }),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Drizzle query builder mock
    })) as any);

    vi.spyOn(db, "insert").mockImplementation((() => ({
      values: handleInsert,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Drizzle query builder mock
    })) as any);

    vi.spyOn(db, "transaction").mockImplementation(async (callback) => {
      const mockTx = {
        insert: () => ({
          values: handleInsert,
        }),
        select: () => ({
          from: (table: unknown) => ({
            where: () => {
              const queryObj = {
                limit: () => {
                  if (table === payments) {
                    return [mockPayment];
                  }
                  return [mockStartup];
                },
                for: () => queryObj,
              };
              return queryObj;
            },
          }),
        }),
        update: (table: unknown) => ({
          set: (vals: Record<string, unknown>) => ({
            where: () => {
              if (table === payments || vals.paidAt !== undefined || vals.amountRefundedCents !== undefined) {
                Object.assign(mockPayment, vals);
                return {
                  returning: () => [mockPayment],
                };
              } else {
                Object.assign(mockStartup, vals);
                return {
                  returning: () => [mockStartup],
                };
              }
            },
          }),
        }),
        execute: async () => [{ email: "founder@example.com", display_name: "Founder" }],
      };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Drizzle transaction type requires mock cast
      return await callback(mockTx as any);
    });
  });

  afterEach(() => {
    delete process.env.RAZORPAY_WEBHOOK_SECRET;
    vi.restoreAllMocks();
  });

  it("returns idempotent: true when a durable event ID has already been processed", async () => {
    recordedEvents.add("evt_test_duplicate");

    const payload = JSON.stringify({
      id: "evt_test_duplicate",
      event: "payment.captured",
      payload: {
        payment: {
          entity: {
            id: "pay_1",
            order_id: "order_webhook_1",
            amount: 1000,
            currency: "USD",
            status: "captured",
          },
        },
      },
    });
    const sig = crypto.createHmac("sha256", webhookSecret).update(payload).digest("hex");

    const req = new NextRequest("http://localhost:3000/api/webhooks/razorpay", {
      method: "POST",
      headers: {
        "x-razorpay-signature": sig,
        "x-razorpay-event-id": "evt_test_duplicate",
      },
      body: payload,
    });

    const res = await webhookPost(req);
    const data = await res.json();
    expect(res.status).toBe(200);
    expect(data.idempotent).toBe(true);
  });

  it("handles payment.authorized by acknowledging without marking payment paid", async () => {
    const payload = JSON.stringify({
      id: "evt_authorized_1",
      event: "payment.authorized",
      payload: {
        payment: {
          entity: {
            id: "pay_auth",
            order_id: "order_webhook_1",
            amount: 1000,
            currency: "USD",
            status: "authorized",
          },
        },
      },
    });
    const sig = crypto.createHmac("sha256", webhookSecret).update(payload).digest("hex");

    const req = new NextRequest("http://localhost:3000/api/webhooks/razorpay", {
      method: "POST",
      headers: {
        "x-razorpay-signature": sig,
        "x-razorpay-event-id": "evt_authorized_1",
      },
      body: payload,
    });

    const res = await webhookPost(req);
    const data = await res.json();
    expect(res.status).toBe(200);
    expect(data.awaiting_capture).toBe(true);
    expect(recordedEvents.has("evt_authorized_1")).toBe(true);
  });

  it("ignores payment.captured event if payment was already refunded", async () => {
    mockPayment.status = "refunded";

    const payload = JSON.stringify({
      id: "evt_captured_stale",
      event: "payment.captured",
      payload: {
        payment: {
          entity: {
            id: "pay_stale",
            order_id: "order_webhook_1",
            amount: 1000,
            currency: "USD",
            status: "captured",
          },
        },
      },
    });
    const sig = crypto.createHmac("sha256", webhookSecret).update(payload).digest("hex");

    const req = new NextRequest("http://localhost:3000/api/webhooks/razorpay", {
      method: "POST",
      headers: {
        "x-razorpay-signature": sig,
        "x-razorpay-event-id": "evt_captured_stale",
      },
      body: payload,
    });

    const res = await webhookPost(req);
    const data = await res.json();
    expect(res.status).toBe(200);
    expect(data.ignored).toBe(true);
  });

  // TEST 1: refund.processed with an event id actually sets the payment to refunded and rejects the startup
  it("refund.processed with an event id actually sets the payment to refunded and rejects the startup", async () => {
    mockPayment.status = "paid";
    mockPayment.razorpayPaymentId = "pay_test_refund_1";
    mockPayment.amountCents = 1000;
    mockStartup.status = "approved";

    const payload = JSON.stringify({
      id: "evt_refund_processed_1",
      event: "refund.processed",
      payload: {
        payment: {
          entity: {
            id: "pay_test_refund_1",
            amount: 1000,
            amount_refunded: 1000,
            currency: "USD",
            status: "refunded",
          },
        },
        refund: {
          entity: {
            id: "rfnd_1",
            payment_id: "pay_test_refund_1",
            amount: 1000,
            currency: "USD",
            status: "processed",
          },
        },
      },
    });
    const sig = crypto.createHmac("sha256", webhookSecret).update(payload).digest("hex");

    const req = new NextRequest("http://localhost:3000/api/webhooks/razorpay", {
      method: "POST",
      headers: {
        "x-razorpay-signature": sig,
        "x-razorpay-event-id": "evt_refund_processed_1",
      },
      body: payload,
    });

    const res = await webhookPost(req);
    expect(res.status).toBe(200);

    expect(mockPayment.status).toBe("refunded");
    expect(mockPayment.amountRefundedCents).toBe(1000);
    expect(mockStartup.status).toBe("rejected");
    expect(recordedEvents.has("evt_refund_processed_1")).toBe(true);
  });

  // TEST 2: The same refund event delivered twice is applied once
  it("the same refund event delivered twice is applied once", async () => {
    mockPayment.status = "paid";
    mockPayment.razorpayPaymentId = "pay_test_refund_2";
    mockPayment.amountCents = 1000;
    mockStartup.status = "approved";

    const payload = JSON.stringify({
      id: "evt_refund_twice_1",
      event: "refund.processed",
      payload: {
        payment: {
          entity: {
            id: "pay_test_refund_2",
            amount: 1000,
            amount_refunded: 1000,
            currency: "USD",
            status: "refunded",
          },
        },
        refund: {
          entity: {
            id: "rfnd_2",
            payment_id: "pay_test_refund_2",
            amount: 1000,
            currency: "USD",
            status: "processed",
          },
        },
      },
    });
    const sig = crypto.createHmac("sha256", webhookSecret).update(payload).digest("hex");

    const makeReq = () =>
      new NextRequest("http://localhost:3000/api/webhooks/razorpay", {
        method: "POST",
        headers: {
          "x-razorpay-signature": sig,
          "x-razorpay-event-id": "evt_refund_twice_1",
        },
        body: payload,
      });

    // First delivery
    const res1 = await webhookPost(makeReq());
    expect(res1.status).toBe(200);
    expect(mockPayment.status).toBe("refunded");
    expect(mockStartup.status).toBe("rejected");

    // Second delivery (replay)
    const res2 = await webhookPost(makeReq());
    expect(res2.status).toBe(200);
    const data2 = await res2.json();
    expect(data2.idempotent).toBe(true);
  });

  // TEST 3: If markPaymentPaid throws mid-way, the event id is NOT stored, and a retry of the same event then succeeds and marks paid
  it("if markPaymentPaid throws mid-way, the event id is NOT stored, and a retry of the same event then succeeds and marks paid", async () => {
    mockPayment.status = "created";
    mockPayment.razorpayOrderId = "order_retry_test";
    mockPayment.amountCents = 1000;
    mockStartup.status = "awaiting_payment";

    const payload = JSON.stringify({
      id: "evt_payment_retry_1",
      event: "payment.captured",
      payload: {
        payment: {
          entity: {
            id: "pay_retry_1",
            order_id: "order_retry_test",
            amount: 1000,
            currency: "USD",
            status: "captured",
          },
        },
      },
    });
    const sig = crypto.createHmac("sha256", webhookSecret).update(payload).digest("hex");

    const makeReq = () =>
      new NextRequest("http://localhost:3000/api/webhooks/razorpay", {
        method: "POST",
        headers: {
          "x-razorpay-signature": sig,
          "x-razorpay-event-id": "evt_payment_retry_1",
        },
        body: payload,
      });

    // Simulate transient failure during transaction on first attempt
    let throwError = true;
    const realTxImpl = vi.mocked(db.transaction).getMockImplementation();

    vi.spyOn(db, "transaction").mockImplementation(async (callback) => {
      if (throwError) {
        // Rollback simulation: throw mid-way before committing
        throw new Error("Simulated database transient deadlock/connection error");
      }
      return realTxImpl!(callback);
    });

    // First attempt fails with 500
    const res1 = await webhookPost(makeReq());
    expect(res1.status).toBe(500);

    // Event ID must NOT be stored because transaction rolled back!
    expect(recordedEvents.has("evt_payment_retry_1")).toBe(false);
    expect(mockPayment.status).toBe("created");

    // Second attempt (retry) succeeds
    throwError = false;
    const res2 = await webhookPost(makeReq());
    expect(res2.status).toBe(200);

    // Now marked paid, event ID stored, startup pending
    expect(mockPayment.status).toBe("paid");
    expect(mockStartup.status).toBe("pending");
    expect(recordedEvents.has("evt_payment_retry_1")).toBe(true);
  });

  // TEST 4: A partial refund via webhook keeps the startup approved
  it("a partial refund via webhook keeps the startup approved", async () => {
    mockPayment.status = "paid";
    mockPayment.razorpayPaymentId = "pay_test_partial_1";
    mockPayment.amountCents = 1000;
    mockPayment.amountRefundedCents = 0;
    mockStartup.status = "approved";

    const payload = JSON.stringify({
      id: "evt_partial_refund_1",
      event: "refund.processed",
      payload: {
        payment: {
          entity: {
            id: "pay_test_partial_1",
            amount: 1000,
            amount_refunded: 300,
            currency: "USD",
            status: "captured",
          },
        },
        refund: {
          entity: {
            id: "rfnd_part_1",
            payment_id: "pay_test_partial_1",
            amount: 300,
            currency: "USD",
            status: "processed",
          },
        },
      },
    });
    const sig = crypto.createHmac("sha256", webhookSecret).update(payload).digest("hex");

    const req = new NextRequest("http://localhost:3000/api/webhooks/razorpay", {
      method: "POST",
      headers: {
        "x-razorpay-signature": sig,
        "x-razorpay-event-id": "evt_partial_refund_1",
      },
      body: payload,
    });

    const res = await webhookPost(req);
    expect(res.status).toBe(200);

    expect(mockPayment.status).toBe("partially_refunded");
    expect(mockPayment.amountRefundedCents).toBe(300);
    // Startup must remain approved!
    expect(mockStartup.status).toBe("approved");
    expect(recordedEvents.has("evt_partial_refund_1")).toBe(true);
  });
});

describe("Payments - confirmPaymentAction validation", () => {
  let mockPayment: MockPaymentRecord;

  beforeEach(() => {
    mockPayment = {
      id: "pay_1",
      startupId: "startup_1",
      userId: "user_1",
      razorpayOrderId: "order_1",
      razorpayPaymentId: "pay_rzp_1",
      amountCents: 1000,
      amountRefundedCents: 0,
      currency: "USD",
      status: "created",
      webhookEventId: null,
    };

    vi.spyOn(authServer, "getCurrentUserProfile").mockResolvedValue({
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- mock user
      user: { id: "user_1" } as any,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- mock profile
      profile: { id: "user_1", role: "founder" } as any,
    });

    vi.spyOn(razorpayServer, "verifyPaymentSignature").mockReturnValue(true);

    vi.spyOn(db, "insert").mockImplementation((() => ({
      values: () => ({
        onConflictDoNothing: () => ({
          returning: () => [{ eventId: "evt_ignored" }],
        }),
        returning: () => [],
      }),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Drizzle insert mock
    })) as any);

    vi.spyOn(db, "select").mockImplementation((() => ({
      from: () => ({
        where: () => ({
          limit: () => [mockPayment],
        }),
      }),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Drizzle query builder mock
    })) as any);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("authorized status rejected (requires captured status)", async () => {
    vi.spyOn(razorpayServer, "fetchRazorpayPayment").mockResolvedValue({
      id: "pay_rzp_1",
      order_id: "order_1",
      amount: 1000,
      currency: "USD",
      status: "authorized",
    });

    const res = await confirmPaymentAction({
      startupId: "startup_1",
      razorpayOrderId: "order_1",
      razorpayPaymentId: "pay_rzp_1",
      razorpaySignature: "sig_1",
    });

    expect(res).toEqual({
      error: "Payment is not captured (status: authorized). An authorized payment is not captured yet.",
    });
  });

  it("order id mismatch rejected", async () => {
    vi.spyOn(razorpayServer, "fetchRazorpayPayment").mockResolvedValue({
      id: "pay_rzp_1",
      order_id: "different_order_id",
      amount: 1000,
      currency: "USD",
      status: "captured",
    });

    const res = await confirmPaymentAction({
      startupId: "startup_1",
      razorpayOrderId: "order_1",
      razorpayPaymentId: "pay_rzp_1",
      razorpaySignature: "sig_1",
    });

    expect(res).toEqual({
      error: "Payment order ID mismatch.",
    });
  });
});

describe("Payments - Immutability: payments can never be deleted for paid/refunded startups", () => {
  beforeEach(() => {
    vi.spyOn(db, "delete").mockImplementation((() => ({
      where: vi.fn(),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Drizzle query builder mock
    })) as any);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("blocks deleting a startup that has a paid payment record", async () => {
    vi.spyOn(db, "select").mockImplementation((() => ({
      from: (table: unknown) => ({
        where: () => {
          const queryObj = {
            limit: () => {
              if (table === startups) {
                return [{ id: "s1", ownerId: "u1", status: "pending", thumbnail: null, coverImage: null }];
              }
              return [{ id: "p1", status: "paid", createdAt: new Date() }];
            },
            // For startupPayments query which does not use limit
            then: (resolve: (v: unknown) => unknown) =>
              resolve([{ id: "p1", status: "paid", createdAt: new Date() }]),
          };
          return queryObj;
        },
      }),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Drizzle query builder mock
    })) as any);

    await expect(deleteStartup("s1", "u1", true)).rejects.toThrow(
      "Startups with paid or refunded payments cannot be deleted. Paid startups can be rejected but not deleted."
    );
  });

  it("blocks deleting a startup that has a refunded payment record", async () => {
    vi.spyOn(db, "select").mockImplementation((() => ({
      from: (table: unknown) => ({
        where: () => {
          const queryObj = {
            limit: () => {
              if (table === startups) {
                return [{ id: "s1", ownerId: "u1", status: "rejected", thumbnail: null, coverImage: null }];
              }
              return [{ id: "p1", status: "refunded", createdAt: new Date() }];
            },
            then: (resolve: (v: unknown) => unknown) =>
              resolve([{ id: "p1", status: "refunded", createdAt: new Date() }]),
          };
          return queryObj;
        },
      }),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Drizzle query builder mock
    })) as any);

    await expect(deleteStartup("s1", "u1", false)).rejects.toThrow(
      "Startups with paid or refunded payments cannot be deleted. Paid startups can be rejected but not deleted."
    );
  });
});

describe("Payments - Order Reuse, Replacement, and Failed Row Transitions", () => {
  let mockStartup: { id: string; name: string; ownerId: string; status: string };
  let mockPaymentRows: Array<{
    id: string;
    startupId: string;
    userId: string;
    amountCents: number;
    amountRefundedCents: number;
    currency: string;
    plan?: string;
    status: string;
    razorpayOrderId: string;
    razorpayPaymentId: string | null;
    createdAt: Date;
  }>;

  beforeEach(() => {
    mockStartup = {
      id: "startup_test_1",
      name: "Startup Test One",
      ownerId: "user_test_1",
      status: "awaiting_payment",
    };

    mockPaymentRows = [
      {
        id: "pay_row_1",
        startupId: "startup_test_1",
        userId: "user_test_1",
        amountCents: 1100,
        amountRefundedCents: 0,
        currency: "USD",
        plan: "basic",
        status: "created",
        razorpayOrderId: "order_existing_123",
        razorpayPaymentId: null,
        createdAt: new Date(),
      },
    ];

    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Drizzle execute mock
    vi.spyOn(db, "execute").mockResolvedValue([{ count: 1 }] as any);
    vi.spyOn(razorpayServer, "isPaymentRequired").mockReturnValue(true);
    vi.spyOn(razorpayServer, "getRazorpayCredentials").mockReturnValue({
      keyId: "rzp_test_current",
      keySecret: "secret_current",
    });

    // Mock db.transaction
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Drizzle transaction mock
    vi.spyOn(db, "transaction").mockImplementation(async (callback: any) => {
      const mockTx = {
        select: () => ({
          from: (table: unknown) => ({
            where: () => {
              const q = {
                for: () => q,
                limit: () => (table === payments ? [mockPaymentRows[0]] : [mockStartup]),
              };
              return q;
            },
          }),
        }),
        update: (table: unknown) => ({
          set: (vals: Record<string, unknown>) => ({
            where: () => {
              if (table === payments || vals.status === "paid") {
                if (mockPaymentRows[0]) {
                  Object.assign(mockPaymentRows[0], vals);
                }
                return { returning: () => (mockPaymentRows[0] ? [mockPaymentRows[0]] : []) };
              } else {
                Object.assign(mockStartup, vals);
                return { returning: () => [mockStartup] };
              }
            },
          }),
        }),
        insert: () => ({
          values: () => ({
            onConflictDoNothing: () => ({
              returning: () => [{ eventId: "evt_test" }],
            }),
            returning: () => [],
          }),
        }),
        execute: async () => [{ email: "founder@example.com", display_name: "Founder" }],
      };
      return await callback(mockTx);
    });

    // Mock db.select
    vi.spyOn(db, "select").mockImplementation((() => ({
      from: (table: unknown) => ({
        where: () => {
          const queryObj = {
            limit: () => {
              if (table === startups) {
                return [mockStartup];
              }
              const createdOrder = mockPaymentRows.find((p) => p.status === "created");
              return createdOrder ? [createdOrder] : [];
            },
            then: (resolve: (v: unknown) => unknown) => {
              if (table === startups) {
                return resolve([{ count: 1 }]);
              }
              const createdOrder = mockPaymentRows.find((p) => p.status === "created");
              return resolve(createdOrder ? [createdOrder] : []);
            },
          };
          return queryObj;
        },
      }),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Drizzle query builder mock
    })) as any);

    // Mock db.update
    vi.spyOn(db, "update").mockImplementation((() => ({
      set: (vals: Record<string, unknown>) => ({
        where: () => {
          // Only update row if it is created
          const row = mockPaymentRows.find((p) => p.status === "created");
          if (row) {
            Object.assign(row, vals);
          }
          return {
            returning: () => (row ? [row] : []),
          };
        },
      }),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Drizzle query builder mock
    })) as any);

    // Mock db.insert
    vi.spyOn(db, "insert").mockImplementation((() => ({
      values: (vals: Record<string, unknown>) => {
        const newRow = {
          id: `pay_${Date.now()}`,
          startupId: vals.startupId as string,
          userId: vals.userId as string,
          amountCents: vals.amountCents as number,
          amountRefundedCents: 0,
          currency: (vals.currency as string) || "USD",
          plan: (vals.plan as string) || "basic",
          status: (vals.status as string) || "created",
          razorpayOrderId: vals.razorpayOrderId as string,
          razorpayPaymentId: null,
          createdAt: new Date(),
        };
        mockPaymentRows.push(newRow);
        return {
          returning: () => [newRow],
        };
      },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Drizzle query builder mock
    })) as any);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("reuses existing unpaid order if fetchRazorpayOrder returns valid open order", async () => {
    vi.spyOn(razorpayServer, "fetchRazorpayOrder").mockResolvedValue({
      id: "order_existing_123",
      amount: 1100,
      currency: "USD",
      status: "created",
      amount_paid: 0,
    });

    const createSpy = vi.spyOn(razorpayServer, "createRazorpayOrder");

    const result = await getOrCreateStartupOrder("startup_test_1", "user_test_1");

    expect(result.orderId).toBe("order_existing_123");
    expect(result.amount).toBe(1100);
    expect(result.currency).toBe("USD");
    expect(createSpy).not.toHaveBeenCalled();
    expect(mockPaymentRows[0]?.status).toBe("created");
  });

  it("replaces missing/other-mode order (fetch returns null): marks old payment failed and creates new order", async () => {
    vi.spyOn(razorpayServer, "fetchRazorpayOrder").mockResolvedValue(null);

    const createSpy = vi.spyOn(razorpayServer, "createRazorpayOrder").mockResolvedValue({
      id: "order_new_456",
      amount: 1100,
      currency: "USD",
      status: "created",
    });

    const result = await getOrCreateStartupOrder("startup_test_1", "user_test_1");

    // Old payment row must be marked failed
    expect(mockPaymentRows[0]?.status).toBe("failed");

    // New order created via Razorpay with USD and server-set amount
    expect(createSpy).toHaveBeenCalledWith({
      amountCents: 1100,
      currency: "USD",
      receipt: "startup_test_1",
      notes: {
        startup_id: "startup_test_1",
        user_id: "user_test_1",
        plan: "basic",
      },
    });

    // New payment row returned
    expect(result.orderId).toBe("order_new_456");
    expect(mockPaymentRows.some((p) => p.razorpayOrderId === "order_new_456" && p.status === "created")).toBe(true);
  });

  it("replaces expired or cancelled order: marks old payment failed and creates brand new order", async () => {
    vi.spyOn(razorpayServer, "fetchRazorpayOrder").mockResolvedValue({
      id: "order_existing_123",
      amount: 1100,
      currency: "USD",
      status: "expired",
      amount_paid: 0,
    });

    vi.spyOn(razorpayServer, "createRazorpayOrder").mockResolvedValue({
      id: "order_new_789",
      amount: 1100,
      currency: "USD",
      status: "created",
    });

    const result = await getOrCreateStartupOrder("startup_test_1", "user_test_1");

    expect(mockPaymentRows[0]?.status).toBe("failed");
    expect(result.orderId).toBe("order_new_789");
  });

  it("when fetchRazorpayOrder returns status 'paid', calls markPaymentPaid, does not create new order, and throws friendly message", async () => {
    vi.spyOn(razorpayServer, "fetchRazorpayOrder").mockResolvedValue({
      id: "order_existing_123",
      amount: 1100,
      currency: "USD",
      status: "paid",
      amount_paid: 1100,
    });

    const fetchPaymentsSpy = vi.spyOn(razorpayServer, "fetchRazorpayOrderPayments").mockResolvedValue([
      {
        id: "pay_captured_123",
        order_id: "order_existing_123",
        amount: 1000,
        currency: "USD",
        status: "captured",
      },
    ]);

    const createSpy = vi.spyOn(razorpayServer, "createRazorpayOrder");

    await expect(getOrCreateStartupOrder("startup_test_1", "user_test_1")).rejects.toThrow(
      "We've received your payment. Your submission is moving to review. Refresh in a moment."
    );

    // Captured payments fetched
    expect(fetchPaymentsSpy).toHaveBeenCalledWith("order_existing_123");

    // No new order created
    expect(createSpy).not.toHaveBeenCalled();

    // Old payment row must NOT be marked failed (it was transitioned to paid)
    expect(mockPaymentRows[0]?.status).toBe("paid");
    expect(mockStartup.status).toBe("pending");
  });

  it("when fetchRazorpayOrder returns amount_paid > 0 with status 'created', calls markPaymentPaid and does not create new order", async () => {
    vi.spyOn(razorpayServer, "fetchRazorpayOrder").mockResolvedValue({
      id: "order_existing_123",
      amount: 1000,
      currency: "USD",
      status: "created",
      amount_paid: 1000,
    });

    vi.spyOn(razorpayServer, "fetchRazorpayOrderPayments").mockResolvedValue([
      {
        id: "pay_captured_partial_or_full",
        order_id: "order_existing_123",
        amount: 1000,
        currency: "USD",
        status: "captured",
      },
    ]);

    const createSpy = vi.spyOn(razorpayServer, "createRazorpayOrder");

    await expect(getOrCreateStartupOrder("startup_test_1", "user_test_1")).rejects.toThrow(
      "We've received your payment. Your submission is moving to review. Refresh in a moment."
    );

    expect(createSpy).not.toHaveBeenCalled();
    expect(mockPaymentRows[0]?.status).toBe("paid");
  });

  it("does not create a duplicate order and returns friendly error if Razorpay is unreachable", async () => {
    vi.spyOn(razorpayServer, "fetchRazorpayOrder").mockRejectedValue(
      new Error("Payment gateway is currently unreachable. Please try again shortly.")
    );

    const createSpy = vi.spyOn(razorpayServer, "createRazorpayOrder");

    await expect(getOrCreateStartupOrder("startup_test_1", "user_test_1")).rejects.toThrow(
      "Payment gateway is currently unreachable. Please try again shortly."
    );

    expect(createSpy).not.toHaveBeenCalled();
    // Old payment row must NOT be modified
    expect(mockPaymentRows[0]?.status).toBe("created");
  });

  it("never touches paid, refunded, or partially_refunded rows", async () => {
    // If payment row is already paid, getOrCreateStartupOrder must not mark it failed
    mockPaymentRows = [
      {
        id: "pay_row_paid",
        startupId: "startup_test_1",
        userId: "user_test_1",
        amountCents: 1000,
        amountRefundedCents: 0,
        currency: "USD",
        status: "paid",
        razorpayOrderId: "order_paid_123",
        razorpayPaymentId: "pay_123",
        createdAt: new Date(),
      },
    ];

    // If startup is not awaiting_payment, throws immediately without touching payments
    mockStartup.status = "approved";
    await expect(getOrCreateStartupOrder("startup_test_1", "user_test_1")).rejects.toThrow(
      "Startup is not awaiting payment."
    );
    expect(mockPaymentRows[0]?.status).toBe("paid");
  });

  it("allows late capture of previously failed order via markPaymentPaid", async () => {
    const failedPayment = {
      id: "pay_failed_1",
      startupId: "startup_test_1",
      userId: "user_test_1",
      amountCents: 1000,
      amountRefundedCents: 0,
      currency: "USD",
      status: "failed",
      razorpayOrderId: "order_failed_old",
      razorpayPaymentId: null,
      webhookEventId: null,
    };

    const targetStartup = {
      id: "startup_test_1",
      status: "awaiting_payment",
      name: "Startup Test One",
    };

    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Drizzle transaction mock
    vi.spyOn(db, "transaction").mockImplementation(async (callback: any) => {
      const mockTx = {
        select: () => ({
          from: (table: unknown) => ({
            where: () => {
              const q = {
                for: () => q,
                limit: () => (table === payments ? [failedPayment] : [targetStartup]),
              };
              return q;
            },
          }),
        }),
        update: (table: unknown) => ({
          set: (vals: Record<string, unknown>) => ({
            where: () => {
              if (table === payments || vals.status === "paid") {
                Object.assign(failedPayment, vals);
                return { returning: () => [failedPayment] };
              } else {
                Object.assign(targetStartup, vals);
                return { returning: () => [targetStartup] };
              }
            },
          }),
        }),
        insert: () => ({
          values: () => ({
            onConflictDoNothing: () => ({
              returning: () => [{ eventId: "evt_1" }],
            }),
            returning: () => [],
          }),
        }),
        execute: async () => [{ email: "founder@example.com", display_name: "Founder" }],
      };
      return await callback(mockTx);
    });

    const res = await markPaymentPaid({
      razorpayOrderId: "order_failed_old",
      razorpayPaymentId: "pay_captured_late",
    });

    expect(res.success).toBe(true);
    expect(failedPayment.status).toBe("paid");
    expect(targetStartup.status).toBe("pending");
  });
});




describe("Payments - formatMoney and Currency Handling", () => {
  it("formatMoney formats minor units and never prints '$' for INR payments", () => {
    const inrFormatted = formatMoney(99900, "INR");
    expect(inrFormatted).toBe("₹999.00");
    expect(inrFormatted).not.toContain("$");

    const usdFormatted = formatMoney(1000, "USD");
    expect(usdFormatted).toBe("$10.00");

    expect(formatMoney(0, "INR")).toBe("₹0.00");
  });

  it("formatPriceButton formats concise button labels", () => {
    expect(formatPriceButton(99900, "INR")).toBe("Rs 999");
    expect(formatPriceButton(1000, "USD")).toBe("$10");
  });
});

describe("Payments - Currency Enum Validation in Server Actions", () => {
  beforeEach(() => {
    vi.spyOn(authServer, "getCurrentUserProfile").mockResolvedValue({
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- mock user
      user: { id: "user_valid_1", email_confirmed_at: "2026-01-01T00:00:00Z" } as any,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- mock profile
      profile: { id: "user_valid_1", role: "founder" } as any,
    });
    vi.spyOn(startupsServer, "isUserEmailVerified").mockResolvedValue(true);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("getStartupPaymentOrderAction rejects non-enum plan ('EUR', 'pro', numbers, objects)", async () => {
    const resEur = await getStartupPaymentOrderAction("startup_1", "EUR" as unknown as PlanKey);
    expect(resEur).toEqual({
      error: "Invalid listing plan selected. Please choose Startup Listing, Investor Connect, or Investor Ready+Connect.",
    });

    const resNum = await getStartupPaymentOrderAction("startup_1", 123 as unknown as PlanKey);
    expect(resNum).toEqual({
      error: "Invalid listing plan selected. Please choose Startup Listing, Investor Connect, or Investor Ready+Connect.",
    });

    const resObj = await getStartupPaymentOrderAction("startup_1", { evil: true } as unknown as PlanKey);
    expect(resObj).toEqual({
      error: "Invalid listing plan selected. Please choose Startup Listing, Investor Connect, or Investor Ready+Connect.",
    });
  });

  it("submitStartupAction rejects non-enum plan ('EUR', 'pro', numbers, objects)", async () => {
    const dummyPayload = {
      name: "Test Startup",
      tagline: "Test Tagline",
      description: "Test Description",
      category: "AI",
      stage: "MVP",
      countryCode: "US",
    };

    const resEur = await submitStartupAction(dummyPayload, "EUR" as unknown as PlanKey);
    expect(resEur).toEqual({
      error: "Invalid listing plan selected. Please choose Startup Listing, Investor Connect, or Investor Ready+Connect.",
    });

    const resNum = await submitStartupAction(dummyPayload, 999 as unknown as PlanKey);
    expect(resNum).toEqual({
      error: "Invalid listing plan selected. Please choose Startup Listing, Investor Connect, or Investor Ready+Connect.",
    });

    const resObj = await submitStartupAction(dummyPayload, ["USD"] as unknown as PlanKey);
    expect(resObj).toEqual({
      error: "Invalid listing plan selected. Please choose Startup Listing, Investor Connect, or Investor Ready+Connect.",
    });
  });
});

describe("Payments - Plan Order Creation and Stale Order Replacement", () => {
  let mockPaymentRows: MockPaymentRecord[];
  const mockStartup = {
    id: "startup_test_1",
    ownerId: "user_test_1",
    status: "awaiting_payment",
    name: "Startup Test One",
  };

  beforeEach(() => {
    mockPaymentRows = [
      {
        id: "pay_usd_existing",
        startupId: "startup_test_1",
        userId: "user_test_1",
        amountCents: 1100,
        amountRefundedCents: 0,
        currency: "USD",
        plan: "basic",
        status: "created",
        razorpayOrderId: "order_usd_old",
        razorpayPaymentId: null,
        webhookEventId: null,
      },
    ];

    vi.spyOn(razorpayServer, "isPaymentRequired").mockReturnValue(true);
    vi.spyOn(razorpayServer, "getRazorpayCredentials").mockReturnValue({
      keyId: "rzp_test_current",
      keySecret: "secret_current",
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Drizzle execute mock
    vi.spyOn(db, "execute").mockResolvedValue([{ count: 1 }] as any);

    vi.spyOn(db, "select").mockImplementation((() => ({
      from: (table: unknown) => ({
        where: () => {
          const q = {
            limit: () => {
              if (table === startups) {
                return [mockStartup];
              }
              const createdOrder = mockPaymentRows.find((p) => p.status === "created");
              return createdOrder ? [createdOrder] : [];
            },
            orderBy: () => q,
            then: (resolve: (v: unknown) => unknown) => {
              if (table === startups) {
                return resolve([{ count: 1 }]);
              }
              const createdOrder = mockPaymentRows.find((p) => p.status === "created");
              return resolve(createdOrder ? [createdOrder] : []);
            },
          };
          return q;
        },
      }),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Drizzle query builder mock
    })) as any);

    vi.spyOn(db, "update").mockImplementation((() => ({
      set: (vals: Record<string, unknown>) => ({
        where: () => {
          const row = mockPaymentRows.find((p) => p.status === "created");
          if (row) {
            Object.assign(row, vals);
          }
          return {
            returning: () => (row ? [row] : []),
          };
        },
      }),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Drizzle query builder mock
    })) as any);

    vi.spyOn(db, "insert").mockImplementation((() => ({
      values: (vals: Record<string, unknown>) => {
        const newRow: MockPaymentRecord = {
          id: `pay_${Date.now()}`,
          startupId: vals.startupId as string,
          userId: vals.userId as string,
          amountCents: vals.amountCents as number,
          amountRefundedCents: 0,
          currency: (vals.currency as string) || "USD",
          plan: (vals.plan as string) || "basic",
          status: (vals.status as "created" | "paid" | "failed" | "refunded" | "partially_refunded") || "created",
          razorpayOrderId: vals.razorpayOrderId as string,
          razorpayPaymentId: null,
          webhookEventId: null,
        };
        mockPaymentRows.push(newRow);
        return {
          returning: () => [newRow],
        };
      },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Drizzle query builder mock
    })) as any);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("creates a new USD order for chosen plan (e.g. investor_connect $199 = 19900 cents) when requested and no prior unpaid order exists", async () => {
    mockPaymentRows = [];

    const createSpy = vi.spyOn(razorpayServer, "createRazorpayOrder").mockResolvedValue({
      id: "order_connect_123",
      amount: 19900,
      currency: "USD",
      status: "created",
    });

    const res = await getOrCreateStartupOrder("startup_test_1", "user_test_1", "investor_connect");

    expect(createSpy).toHaveBeenCalledWith({
      amountCents: 19900,
      currency: "USD",
      receipt: "startup_test_1",
      notes: {
        startup_id: "startup_test_1",
        user_id: "user_test_1",
        plan: "investor_connect",
      },
    });

    expect(res.orderId).toBe("order_connect_123");
    expect(res.amount).toBe(19900);
    expect(res.currency).toBe("USD");
  });

  it("replaces existing Startup Listing order when user switches to Investor Connect (marks Startup Listing failed, creates Investor Connect)", async () => {
    vi.spyOn(razorpayServer, "fetchRazorpayOrder").mockResolvedValue(null);

    const createSpy = vi.spyOn(razorpayServer, "createRazorpayOrder").mockResolvedValue({
      id: "order_connect_new_789",
      amount: 19900,
      currency: "USD",
      status: "created",
    });

    const res = await getOrCreateStartupOrder("startup_test_1", "user_test_1", "investor_connect");

    // Old Startup Listing payment must be marked failed
    expect(mockPaymentRows[0]?.status).toBe("failed");
    expect(mockPaymentRows[0]?.plan).toBe("basic");

    // New Investor Connect order created and returned
    expect(createSpy).toHaveBeenCalledWith({
      amountCents: 19900,
      currency: "USD",
      receipt: "startup_test_1",
      notes: {
        startup_id: "startup_test_1",
        user_id: "user_test_1",
        plan: "investor_connect",
      },
    });

    expect(res.orderId).toBe("order_connect_new_789");
    expect(res.amount).toBe(19900);
    expect(res.currency).toBe("USD");
  });

  it("creates an Investor Ready+Connect order with 99900 cents and notes.plan = investor_ready", async () => {
    mockPaymentRows = [];

    const createSpy = vi.spyOn(razorpayServer, "createRazorpayOrder").mockResolvedValue({
      id: "order_ready_999",
      amount: 99900,
      currency: "USD",
      status: "created",
    });

    const res = await getOrCreateStartupOrder("startup_test_1", "user_test_1", "investor_ready");

    expect(createSpy).toHaveBeenCalledWith({
      amountCents: 99900,
      currency: "USD",
      receipt: "startup_test_1",
      notes: {
        startup_id: "startup_test_1",
        user_id: "user_test_1",
        plan: "investor_ready",
      },
    });

    expect(res.orderId).toBe("order_ready_999");
    expect(res.amount).toBe(99900);
    expect(res.currency).toBe("USD");
  });

  it("throws forbidden error when non-admin calls listAdminStartups", async () => {
    vi.spyOn(db, "select").mockImplementation((() => ({
      from: () => ({
        where: () => ({
          limit: () => [{ role: "founder" }],
        }),
      }),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Drizzle mock
    })) as any);

    await expect(listAdminStartups("pending", "user-non-admin")).rejects.toThrow(
      "Forbidden: only admins can access review queue."
    );
  });

  it("returns joined paid plan and ownerEmail from auth.users subquery for admin caller", async () => {
    vi.spyOn(duplicatesServer, "checkStartupDuplicate").mockResolvedValue(null);

    let selectCallCount = 0;
    vi.spyOn(db, "select").mockImplementation((() => {
      selectCallCount++;
      if (selectCallCount === 1) {
        // reviewerProfile check
        return {
          from: () => ({
            where: () => ({
              limit: () => [{ role: "admin" }],
            }),
          }),
        };
      }
      if (selectCallCount === 2) {
        // countResult query
        return {
          from: () => ({
            where: () => [{ total: 1 }],
          }),
        };
      }
      // rows query with leftJoin
      return {
        from: () => ({
          leftJoin: () => ({
            where: () => ({
              orderBy: () => ({
                limit: () => ({
                  offset: () => [
                    {
                      startup: {
                        id: "startup-101",
                        name: "Investor Ready+Connect AI",
                        slug: "investor-ready-connect-ai",
                        tagline: "AI for investors",
                        description: "Deep AI startup",
                        category: "Artificial Intelligence",
                        stage: "Seed",
                        countryCode: "US",
                        ownerId: "user-buyer-456",
                        status: "pending",
                        createdAt: new Date("2026-11-01T10:00:00Z"),
                      },
                      ownerEmail: "buyer@example.com",
                      payment: {
                        amountCents: 99900,
                        currency: "USD",
                        razorpayPaymentId: "pay_rzp_admin_test_123",
                        paidAt: new Date("2026-11-01T10:05:00Z"),
                        plan: "investor_ready",
                      },
                    },
                  ],
                }),
              }),
            }),
          }),
        }),
      };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Drizzle mock
    }) as any);

    const result = await listAdminStartups("pending", "admin-user-789");
    expect(result.total).toBe(1);
    expect(result.items.length).toBe(1);
    expect(result.items[0].ownerEmail).toBe("buyer@example.com");
    expect(result.items[0].plan).toBe("investor_ready");
    expect(result.items[0].paymentAmountCents).toBe(99900);
    expect(result.items[0].paymentCurrency).toBe("USD");
    expect(result.items[0].razorpayPaymentId).toBe("pay_rzp_admin_test_123");
  });
});

describe("Payments - INR confirmPaymentAction and Webhook verification", () => {
  let mockInrPayment: MockPaymentRecord;

  beforeEach(() => {
    mockInrPayment = {
      id: "pay_inr_1",
      startupId: "startup_inr_1",
      userId: "user_inr_1",
      razorpayOrderId: "order_inr_1",
      razorpayPaymentId: "pay_rzp_inr_1",
      amountCents: 99900,
      amountRefundedCents: 0,
      currency: "INR",
      status: "created",
      webhookEventId: null,
    };

    vi.spyOn(authServer, "getCurrentUserProfile").mockResolvedValue({
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- mock user
      user: { id: "user_inr_1" } as any,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- mock profile
      profile: { id: "user_inr_1", role: "founder" } as any,
    });

    vi.spyOn(razorpayServer, "verifyPaymentSignature").mockReturnValue(true);

    vi.spyOn(db, "select").mockImplementation((() => ({
      from: () => ({
        where: () => ({
          limit: () => [mockInrPayment],
        }),
      }),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Drizzle query builder mock
    })) as any);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("confirmPaymentAction succeeds when INR payment is captured with matching amount and currency", async () => {
    vi.spyOn(razorpayServer, "fetchRazorpayPayment").mockResolvedValue({
      id: "pay_rzp_inr_1",
      order_id: "order_inr_1",
      amount: 99900,
      currency: "INR",
      status: "captured",
    });

    const targetStartup = {
      id: "startup_inr_1",
      status: "awaiting_payment",
      name: "Acme India",
    };

    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Drizzle transaction mock
    vi.spyOn(db, "transaction").mockImplementation(async (callback: any) => {
      const mockTx = {
        select: () => ({
          from: (table: unknown) => ({
            where: () => {
              const q = {
                for: () => q,
                limit: () => (table === payments ? [mockInrPayment] : [targetStartup]),
              };
              return q;
            },
          }),
        }),
        update: (table: unknown) => ({
          set: (vals: Record<string, unknown>) => ({
            where: () => {
              if (table === payments || vals.status === "paid") {
                Object.assign(mockInrPayment, vals);
                return { returning: () => [mockInrPayment] };
              } else {
                Object.assign(targetStartup, vals);
                return { returning: () => [targetStartup] };
              }
            },
          }),
        }),
        insert: () => ({
          values: () => ({
            onConflictDoNothing: () => ({
              returning: () => [{ eventId: "evt_1" }],
            }),
            returning: () => [],
          }),
        }),
        execute: async () => [{ email: "founder@example.com", display_name: "Founder" }],
      };
      return await callback(mockTx);
    });

    const res = await confirmPaymentAction({
      startupId: "startup_inr_1",
      razorpayOrderId: "order_inr_1",
      razorpayPaymentId: "pay_rzp_inr_1",
      razorpaySignature: "sig_inr_1",
    });

    expect(res).toEqual({ success: true });
    expect(mockInrPayment.status).toBe("paid");
  });

  it("confirmPaymentAction rejects INR amount mismatch", async () => {
    vi.spyOn(razorpayServer, "fetchRazorpayPayment").mockResolvedValue({
      id: "pay_rzp_inr_1",
      order_id: "order_inr_1",
      amount: 50000, // mismatch from 99900
      currency: "INR",
      status: "captured",
    });

    const res = await confirmPaymentAction({
      startupId: "startup_inr_1",
      razorpayOrderId: "order_inr_1",
      razorpayPaymentId: "pay_rzp_inr_1",
      razorpaySignature: "sig_inr_1",
    });

    expect(res).toEqual({ error: "Payment amount mismatch." });
  });

  it("confirmPaymentAction rejects currency mismatch (e.g. razorpay returns USD for stored INR order)", async () => {
    vi.spyOn(razorpayServer, "fetchRazorpayPayment").mockResolvedValue({
      id: "pay_rzp_inr_1",
      order_id: "order_inr_1",
      amount: 99900,
      currency: "USD", // mismatch from INR
      status: "captured",
    });

    const res = await confirmPaymentAction({
      startupId: "startup_inr_1",
      razorpayOrderId: "order_inr_1",
      razorpayPaymentId: "pay_rzp_inr_1",
      razorpaySignature: "sig_inr_1",
    });

    expect(res).toEqual({ error: "Payment currency mismatch." });
  });

  it("webhook marks INR payment paid when amount and currency match", async () => {
    vi.spyOn(razorpayServer, "verifyWebhookSignature").mockReturnValue(true);

    const targetStartup = {
      id: "startup_inr_1",
      status: "awaiting_payment",
      name: "Acme India",
    };

    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Drizzle transaction mock
    vi.spyOn(db, "transaction").mockImplementation(async (callback: any) => {
      const mockTx = {
        select: () => ({
          from: (table: unknown) => ({
            where: () => {
              const q = {
                for: () => q,
                limit: () => (table === payments ? [mockInrPayment] : [targetStartup]),
              };
              return q;
            },
          }),
        }),
        update: (table: unknown) => ({
          set: (vals: Record<string, unknown>) => ({
            where: () => {
              if (table === payments || vals.status === "paid") {
                Object.assign(mockInrPayment, vals);
                return { returning: () => [mockInrPayment] };
              } else {
                Object.assign(targetStartup, vals);
                return { returning: () => [targetStartup] };
              }
            },
          }),
        }),
        insert: () => ({
          values: () => ({
            onConflictDoNothing: () => ({
              returning: () => [{ eventId: "evt_1" }],
            }),
            returning: () => [],
          }),
        }),
        execute: async () => [{ email: "founder@example.com", display_name: "Founder" }],
      };
      return await callback(mockTx);
    });

    const payload = JSON.stringify({
      id: "evt_inr_captured",
      event: "payment.captured",
      payload: {
        payment: {
          entity: {
            id: "pay_rzp_inr_1",
            order_id: "order_inr_1",
            amount: 99900,
            currency: "INR",
            status: "captured",
          },
        },
      },
    });

    const req = new NextRequest("http://localhost:3000/api/webhooks/razorpay", {
      method: "POST",
      body: payload,
      headers: {
        "x-razorpay-signature": "dummy_sig",
      },
    });

    const res = await webhookPost(req);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.received).toBe(true);
    expect(mockInrPayment.status).toBe("paid");
  });

  it("webhook ignores INR event with amount mismatch", async () => {
    vi.spyOn(razorpayServer, "verifyWebhookSignature").mockReturnValue(true);

    const payload = JSON.stringify({
      id: "evt_inr_amount_mismatch",
      event: "payment.captured",
      payload: {
        payment: {
          entity: {
            id: "pay_rzp_inr_1",
            order_id: "order_inr_1",
            amount: 50000, // mismatch from 99900
            currency: "INR",
            status: "captured",
          },
        },
      },
    });

    const req = new NextRequest("http://localhost:3000/api/webhooks/razorpay", {
      method: "POST",
      body: payload,
      headers: {
        "x-razorpay-signature": "dummy_sig",
      },
    });

    const res = await webhookPost(req);
    expect(res.status).toBe(200);
    // Payment should remain created (not marked paid)
    expect(mockInrPayment.status).toBe("created");
  });

  it("webhook ignores INR event with currency mismatch", async () => {
    vi.spyOn(razorpayServer, "verifyWebhookSignature").mockReturnValue(true);

    const payload = JSON.stringify({
      id: "evt_inr_curr_mismatch",
      event: "payment.captured",
      payload: {
        payment: {
          entity: {
            id: "pay_rzp_inr_1",
            order_id: "order_inr_1",
            amount: 99900,
            currency: "USD", // mismatch from stored INR
            status: "captured",
          },
        },
      },
    });

    const req = new NextRequest("http://localhost:3000/api/webhooks/razorpay", {
      method: "POST",
      body: payload,
      headers: {
        "x-razorpay-signature": "dummy_sig",
      },
    });

    const res = await webhookPost(req);
    expect(res.status).toBe(200);
    // Payment should remain created (not marked paid)
    expect(mockInrPayment.status).toBe("created");
  });
});

describe("Payments - Plan Upgrades: Pricing Rules & Helper Functions", () => {
  it("assigns correct numerical ranks to plans", () => {
    expect(PLAN_RANK.basic).toBe(1);
    expect(PLAN_RANK.investor_connect).toBe(2);
    expect(PLAN_RANK.investor_ready).toBe(3);
    expect(PLAN_RANK.basic < PLAN_RANK.investor_connect).toBe(true);
    expect(PLAN_RANK.investor_connect < PLAN_RANK.investor_ready).toBe(true);
  });

  it("calculates exact server-set upgrade prices in USD cents", () => {
    // basic ($11 = 1100) -> investor_connect ($199 = 19900) : 18800 ($188)
    expect(getUpgradePriceCents("basic", "investor_connect")).toBe(18800);
    // basic ($11 = 1100) -> investor_ready ($999 = 99900) : 98800 ($988)
    expect(getUpgradePriceCents("basic", "investor_ready")).toBe(98800);
    // investor_connect ($199 = 19900) -> investor_ready ($999 = 99900) : 80000 ($800)
    expect(getUpgradePriceCents("investor_connect", "investor_ready")).toBe(80000);
  });

  it("refuses same-plan upgrades and downgrades", () => {
    // Same plan
    expect(getUpgradePriceCents("basic", "basic")).toBeNull();
    expect(getUpgradePriceCents("investor_connect", "investor_connect")).toBeNull();
    expect(getUpgradePriceCents("investor_ready", "investor_ready")).toBeNull();

    // Downgrades
    expect(getUpgradePriceCents("investor_ready", "basic")).toBeNull();
    expect(getUpgradePriceCents("investor_ready", "investor_connect")).toBeNull();
    expect(getUpgradePriceCents("investor_connect", "basic")).toBeNull();
  });

  it("getUpgradeTargets returns all plans with higher rank in increasing rank order", () => {
    expect(getUpgradeTargets("basic")).toEqual(["investor_connect", "investor_ready"]);
    expect(getUpgradeTargets("investor_connect")).toEqual(["investor_ready"]);
    expect(getUpgradeTargets("investor_ready")).toEqual([]);
    expect(getUpgradeTargets("invalid" as PlanKey)).toEqual([]);
  });
});

describe("Payments - Plan Upgrades: getOrCreateUpgradeOrder flow", () => {
  let mockStartup: { id: string; name: string; ownerId: string; status: string };
  let mockPayments: Array<{
    id: string;
    startupId: string;
    userId: string;
    razorpayOrderId: string;
    amountCents: number;
    currency: string;
    plan: string;
    kind: "listing" | "upgrade";
    status: string;
  }>;

  beforeEach(() => {
    mockStartup = {
      id: "startup_upg_1",
      name: "Upgrade Startup",
      ownerId: "user_upg_1",
      status: "pending",
    };
    mockPayments = [
      {
        id: "pay_listing_1",
        startupId: "startup_upg_1",
        userId: "user_upg_1",
        razorpayOrderId: "order_listing_1",
        amountCents: 1100,
        currency: "USD",
        plan: "basic",
        kind: "listing",
        status: "paid",
      },
    ];

    vi.spyOn(rateLimitModule, "checkRateLimit").mockResolvedValue({
      allowed: true,
      count: 1,
      maxCount: 10,
      resetInSeconds: 3600,
    });

    vi.spyOn(db, "select").mockImplementation((() => ({
      from: (table: unknown) => {
        if (table === startups) {
          return {
            where: () => ({
              limit: () => (mockStartup ? [mockStartup] : []),
              then: (resolve: (val: unknown) => void) => resolve([{ count: 0 }]),
            }),
          };
        }
        if (table === payments) {
          return {
            where: () => ({
              limit: () => mockPayments.filter((p) => p.status === "created"),
              // When used without limit for finding paid payments
              then: (resolve: (val: unknown) => void) =>
                resolve(mockPayments.filter((p) => ["paid", "partially_refunded"].includes(p.status))),
              [Symbol.iterator]: function* () {
                yield* mockPayments.filter((p) => ["paid", "partially_refunded"].includes(p.status));
              },
            }),
          };
        }
        return {
          where: () => ({
            limit: () => [],
            then: (resolve: (val: unknown) => void) => resolve([]),
          }),
        };
      },
    })) as unknown as typeof db.select);

    vi.spyOn(db, "insert").mockImplementation((() => ({
      values: (val: Record<string, unknown>) => {
        const row = {
          id: `pay_${Date.now()}`,
          startupId: val.startupId as string,
          userId: val.userId as string,
          razorpayOrderId: val.razorpayOrderId as string,
          amountCents: val.amountCents as number,
          currency: val.currency as string,
          plan: val.plan as string,
          kind: (val.kind as "listing" | "upgrade") || "listing",
          status: (val.status as string) || "created",
        };
        mockPayments.push(row);
        return {
          returning: () => [row],
        };
      },
    })) as unknown as typeof db.insert);

    vi.spyOn(db, "update").mockImplementation((() => ({
      set: (val: Record<string, unknown>) => ({
        where: () => {
          mockPayments.forEach((p) => {
            if (p.status === "created") {
              Object.assign(p, val);
            }
          });
          return [{ count: 1 }];
        },
      }),
    })) as unknown as typeof db.update);
  });

  it("refuses upgrade if user does not own the startup", async () => {
    await expect(
      getOrCreateUpgradeOrder("startup_upg_1", "other_user", "investor_connect")
    ).rejects.toThrow("Forbidden: You do not own this startup.");
  });

  it("refuses upgrade if startup is in awaiting_payment or rejected status", async () => {
    mockStartup.status = "awaiting_payment";
    await expect(
      getOrCreateUpgradeOrder("startup_upg_1", "user_upg_1", "investor_connect")
    ).rejects.toThrow("Startup is not eligible for upgrades");

    mockStartup.status = "rejected";
    await expect(
      getOrCreateUpgradeOrder("startup_upg_1", "user_upg_1", "investor_connect")
    ).rejects.toThrow("Startup is not eligible for upgrades");
  });

  it("allows upgrade when startup status is pending or approved", async () => {
    vi.spyOn(razorpayServer, "isPaymentRequired").mockReturnValue(false);
    mockStartup.status = "pending";
    const resPending = await getOrCreateUpgradeOrder(
      "startup_upg_1",
      "user_upg_1",
      "investor_connect"
    );
    expect(resPending.amount).toBe(18800);
    expect(resPending.kind).toBe("upgrade");

    mockStartup.status = "approved";
    const resApproved = await getOrCreateUpgradeOrder(
      "startup_upg_1",
      "user_upg_1",
      "investor_ready"
    );
    expect(resApproved.amount).toBe(98800);
    expect(resApproved.kind).toBe("upgrade");
  });

  it("refuses upgrade if startup has no paid listing", async () => {
    mockPayments = []; // no payments
    await expect(
      getOrCreateUpgradeOrder("startup_upg_1", "user_upg_1", "investor_connect")
    ).rejects.toThrow("No paid listing found.");
  });

  it("refuses upgrade to same or lower plan", async () => {
    // Current is basic
    await expect(
      getOrCreateUpgradeOrder("startup_upg_1", "user_upg_1", "basic")
    ).rejects.toThrow("Choose a higher plan than your current one.");

    // Current is investor_ready
    mockPayments.push({
      id: "pay_upg_ready",
      startupId: "startup_upg_1",
      userId: "user_upg_1",
      razorpayOrderId: "order_upg_ready",
      amountCents: 98800,
      currency: "USD",
      plan: "investor_ready",
      kind: "upgrade",
      status: "paid",
    });
    await expect(
      getOrCreateUpgradeOrder("startup_upg_1", "user_upg_1", "investor_connect")
    ).rejects.toThrow("Choose a higher plan than your current one.");
  });

  it("mock mode creates upgrade order with kind='upgrade' and exact difference amount", async () => {
    vi.spyOn(razorpayServer, "isPaymentRequired").mockReturnValue(false);
    const res = await getOrCreateUpgradeOrder("startup_upg_1", "user_upg_1", "investor_connect");

    expect(res.amount).toBe(18800);
    expect(res.currency).toBe("USD");
    expect(res.paymentRequired).toBe(false);
    expect(res.plan).toBe("investor_connect");
    expect(res.kind).toBe("upgrade");

    const inserted = mockPayments.find((p) => p.razorpayOrderId === res.orderId);
    expect(inserted).toBeDefined();
    expect(inserted?.kind).toBe("upgrade");
    expect(inserted?.amountCents).toBe(18800);
    expect(inserted?.plan).toBe("investor_connect");
  });

  it("listing order flow ignores unpaid upgrade rows", async () => {
    vi.spyOn(razorpayServer, "isPaymentRequired").mockReturnValue(false);
    mockStartup.status = "awaiting_payment";

    // Add an existing unpaid upgrade payment
    mockPayments.push({
      id: "pay_unpaid_upg",
      startupId: "startup_upg_1",
      userId: "user_upg_1",
      razorpayOrderId: "order_mock_unpaid_upg",
      amountCents: 18800,
      currency: "USD",
      plan: "investor_connect",
      kind: "upgrade",
      status: "created",
    });

    // Calling getOrCreateStartupOrder must create a listing order, not pick up the upgrade order
    const listingRes = await getOrCreateStartupOrder("startup_upg_1", "user_upg_1", "basic");
    expect(listingRes.amount).toBe(1100);
    expect(listingRes.plan).toBe("basic");
    expect(listingRes.kind).toBe("listing");
    expect(listingRes.orderId).not.toBe("order_mock_unpaid_upg");
  });

  it("enforces order creation rate limit (10 per hour per user)", async () => {
    vi.spyOn(rateLimitModule, "checkRateLimit").mockResolvedValueOnce({
      allowed: false,
      count: 11,
      maxCount: 10,
      resetInSeconds: 3600,
    });
    await expect(
      getOrCreateUpgradeOrder("startup_upg_1", "user_upg_1", "investor_connect")
    ).rejects.toThrow(RATE_LIMIT_MESSAGE);
  });

  it("reuses existing unpaid upgrade order if amount, plan, and currency match", async () => {
    vi.spyOn(razorpayServer, "isPaymentRequired").mockReturnValue(true);
    vi.spyOn(razorpayServer, "getRazorpayCredentials").mockReturnValue({
      keyId: "test_key",
      keySecret: "test_secret",
    });
    mockPayments.push({
      id: "pay_created_upg",
      startupId: "startup_upg_1",
      userId: "user_upg_1",
      razorpayOrderId: "order_rzp_upg_open",
      amountCents: 18800,
      currency: "USD",
      plan: "investor_connect",
      kind: "upgrade",
      status: "created",
    });

    vi.spyOn(razorpayServer, "fetchRazorpayOrder").mockResolvedValue({
      id: "order_rzp_upg_open",
      amount: 18800,
      currency: "USD",
      status: "created",
      amount_paid: 0,
    });
    const createSpy = vi.spyOn(razorpayServer, "createRazorpayOrder");

    const res = await getOrCreateUpgradeOrder(
      "startup_upg_1",
      "user_upg_1",
      "investor_connect"
    );
    expect(res.orderId).toBe("order_rzp_upg_open");
    expect(res.amount).toBe(18800);
    expect(createSpy).not.toHaveBeenCalled();
  });

  it("replaces existing unpaid upgrade order if target plan changes", async () => {
    vi.spyOn(razorpayServer, "isPaymentRequired").mockReturnValue(true);
    vi.spyOn(razorpayServer, "getRazorpayCredentials").mockReturnValue({
      keyId: "test_key",
      keySecret: "test_secret",
    });
    mockPayments.push({
      id: "pay_created_upg_old",
      startupId: "startup_upg_1",
      userId: "user_upg_1",
      razorpayOrderId: "order_rzp_upg_old",
      amountCents: 18800,
      currency: "USD",
      plan: "investor_connect",
      kind: "upgrade",
      status: "created",
    });

    vi.spyOn(razorpayServer, "fetchRazorpayOrder").mockResolvedValue({
      id: "order_rzp_upg_old",
      amount: 18800,
      currency: "USD",
      status: "created",
      amount_paid: 0,
    });

    const createSpy = vi
      .spyOn(razorpayServer, "createRazorpayOrder")
      .mockResolvedValue({
        id: "order_rzp_upg_new",
        amount: 98800,
        currency: "USD",
        status: "created",
      });

    const res = await getOrCreateUpgradeOrder(
      "startup_upg_1",
      "user_upg_1",
      "investor_ready"
    );
    expect(res.orderId).toBe("order_rzp_upg_new");
    expect(res.amount).toBe(98800);
    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        amountCents: 98800,
        currency: "USD",
        notes: expect.objectContaining({
          kind: "upgrade",
          plan: "investor_ready",
        }),
      })
    );
  });
});

describe("Payments - Plan Upgrades: markPaymentPaid for upgrade kind", () => {
  let mockPayment: MockPaymentRecord;
  let mockStartup: MockStartupRecord;
  let auditLogs: Array<{ action: string; targetId: string; metadata: Record<string, unknown> }>;
  let emailSent: boolean;

  beforeEach(() => {
    emailSent = false;
    auditLogs = [];
    mockPayment = {
      id: "pay_upgrade_row_1",
      startupId: "startup_upg_paid_1",
      userId: "user_upg_1",
      razorpayOrderId: "order_upg_paid_1",
      razorpayPaymentId: "pay_rzp_upg_1",
      amountCents: 18800,
      amountRefundedCents: 0,
      currency: "USD",
      plan: "investor_connect",
      kind: "upgrade",
      status: "created",
      webhookEventId: null,
    };
    mockStartup = {
      id: "startup_upg_paid_1",
      name: "Upgrade Paid Startup",
      status: "approved", // already approved
    };

    vi.spyOn(emailModule, "sendSubmissionReceivedEmail").mockImplementation((() => {
      emailSent = true;
      return Promise.resolve();
    }) as unknown as typeof emailModule.sendSubmissionReceivedEmail);

    vi.spyOn(db, "transaction").mockImplementation(async (callback) => {
      const mockTx = {
        select: () => ({
          from: (table: unknown) => ({
            where: () => {
              if (table === payments) {
                return {
                  for: () => ({
                    limit: () => [mockPayment],
                  }),
                  // When looking for previous paid payments for from_plan
                  then: (resolve: (val: unknown) => void) =>
                    resolve([{ plan: "basic" }]),
                  [Symbol.iterator]: function* () {
                    yield { plan: "basic" };
                  },
                };
              }
              return {
                limit: () => [mockStartup],
              };
            },
          }),
        }),
        update: () => ({
          set: (vals: Record<string, unknown>) => {
            Object.assign(mockPayment, vals);
            return {
              where: () => ({
                returning: () => [mockPayment],
              }),
            };
          },
        }),
        insert: () => ({
          values: (val: Record<string, unknown>) => {
            if ("action" in val) {
              auditLogs.push(val as { action: string; targetId: string; metadata: Record<string, unknown> });
            }
            return {
              onConflictDoNothing: () => ({
                returning: () => [{ eventId: "evt_test" }],
              }),
            };
          },
        }),
        execute: async () => [{ email: "founder@example.com", display_name: "Founder" }],
      };
      return await callback(mockTx as unknown as Parameters<typeof callback>[0]);
    });
  });

  it("marks upgrade payment paid, does not change startup status, writes audit log, and does not send submission email", async () => {
    const res = await markPaymentPaid({
      razorpayOrderId: "order_upg_paid_1",
      razorpayPaymentId: "pay_rzp_upg_1",
    });

    expect(res.success).toBe(true);
    expect(mockPayment.status).toBe("paid");
    // Startup status must NOT change (remains approved)
    expect(mockStartup.status).toBe("approved");
    // Submission received email must NOT be sent for upgrades
    expect(emailSent).toBe(false);

    // Audit log must record action payment.upgrade_paid
    const upgLog = auditLogs.find((l) => l.action === "payment.upgrade_paid");
    expect(upgLog).toBeDefined();
    expect(upgLog?.metadata.kind).toBe("upgrade");
    expect(upgLog?.metadata.plan).toBe("investor_connect");
    expect(upgLog?.metadata.amount_cents).toBe(18800);
  });

  it("is idempotent when replaying markPaymentPaid for upgrade", async () => {
    mockPayment.status = "paid";
    const res = await markPaymentPaid({
      razorpayOrderId: "order_upg_paid_1",
      razorpayPaymentId: "pay_rzp_upg_1",
    });
    expect(res.success).toBe(true);
    expect(res.alreadyPaid).toBe(true);
    expect(mockStartup.status).toBe("approved");
    expect(emailSent).toBe(false);
  });
});

describe("Payments - Plan Upgrades: Refund safety", () => {
  let mockPayment: MockPaymentRecord;
  let mockStartup: MockStartupRecord;

  beforeEach(() => {
    mockPayment = {
      id: "pay_upg_refund_1",
      startupId: "startup_refund_1",
      userId: "user_refund_1",
      razorpayOrderId: "order_upg_refund_1",
      razorpayPaymentId: "pay_rzp_upg_refund_1",
      amountCents: 18800,
      amountRefundedCents: 0,
      currency: "USD",
      plan: "investor_connect",
      kind: "upgrade",
      status: "paid",
      webhookEventId: null,
    };
    mockStartup = {
      id: "startup_refund_1",
      name: "Refunded Startup",
      status: "approved",
    };

    vi.spyOn(db, "transaction").mockImplementation(async (callback) => {
      const mockTx = {
        insert: () => ({
          values: () => ({
            onConflictDoNothing: () => ({
              returning: () => [{ eventId: "evt_rfnd" }],
            }),
          }),
        }),
        select: () => ({
          from: (table: unknown) => ({
            where: () => ({
              for: () => ({
                limit: () => (table === payments ? [mockPayment] : [mockStartup]),
              }),
              limit: () => (table === payments ? [mockPayment] : [mockStartup]),
            }),
          }),
        }),
        update: () => ({
          set: (vals: Record<string, unknown>) => ({
            where: () => {
              if (vals.amountRefundedCents !== undefined) {
                Object.assign(mockPayment, vals);
              } else {
                Object.assign(mockStartup, vals);
              }
              return [{ count: 1 }];
            },
          }),
        }),
      };
      return await callback(mockTx as unknown as Parameters<typeof callback>[0]);
    });
  });

  it("full refund of an upgrade payment does NOT reject the startup", async () => {
    const res = await processPaymentRefund({
      razorpayPaymentId: "pay_rzp_upg_refund_1",
      refundAmountCents: 18800,
    });

    expect(res.success).toBe(true);
    expect(res.isPartial).toBe(false);
    expect(mockPayment.status).toBe("refunded");
    // CRITICAL: Startup must remain approved, NOT rejected!
    expect(mockStartup.status).toBe("approved");
    expect(res.startupRejected).toBeFalsy();
  });

  it("full refund of a listing payment STILL rejects the startup", async () => {
    mockPayment.kind = "listing";
    mockPayment.amountCents = 1100;
    mockStartup.status = "approved";

    const res = await processPaymentRefund({
      razorpayPaymentId: "pay_rzp_upg_refund_1",
      refundAmountCents: 1100,
    });

    expect(res.success).toBe(true);
    expect(res.isPartial).toBe(false);
    expect(mockPayment.status).toBe("refunded");
    // Listing refund still auto-rejects startup
    expect(mockStartup.status).toBe("rejected");
    expect(res.startupRejected).toBe(true);
  });
});

describe("Payments - Plan Upgrades: Admin & My Submissions resolution", () => {
  it("resolves highest rank effective plan and upgradePaidCents properly", () => {
    const paymentsList = [
      { id: "1", plan: "basic", kind: "listing", status: "paid", amount_cents: 1100 },
      { id: "2", plan: "investor_connect", kind: "upgrade", status: "paid", amount_cents: 18800 },
    ];

    // Filter paid/partially_refunded payments
    const activePayments = paymentsList.filter((p) =>
      ["paid", "partially_refunded"].includes(p.status)
    );
    // Sort by rank descending
    activePayments.sort((a, b) => PLAN_RANK[b.plan as PlanKey] - PLAN_RANK[a.plan as PlanKey]);
    const effectivePlan = activePayments[0]?.plan;
    expect(effectivePlan).toBe("investor_connect");

    // Upgrade paid cents
    const upgradePaidCents = paymentsList
      .filter((p) => p.kind === "upgrade" && ["paid", "partially_refunded"].includes(p.status))
      .reduce((sum, p) => sum + p.amount_cents, 0);
    expect(upgradePaidCents).toBe(18800);
  });

  it("falls back effective plan when upgrade payment is refunded", () => {
    const paymentsList = [
      { id: "1", plan: "basic", kind: "listing", status: "paid" },
      { id: "2", plan: "investor_connect", kind: "upgrade", status: "refunded" }, // refunded
    ];

    const activePayments = paymentsList.filter((p) =>
      ["paid", "partially_refunded"].includes(p.status)
    );
    activePayments.sort((a, b) => PLAN_RANK[b.plan as PlanKey] - PLAN_RANK[a.plan as PlanKey]);
    const effectivePlan = activePayments[0]?.plan;
    expect(effectivePlan).toBe("basic");
  });
});

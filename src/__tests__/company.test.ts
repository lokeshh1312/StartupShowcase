import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { website, getContactEmail } from "@/lib/company";
import { PLANS } from "@/lib/plans";

describe("Company Details and Pricing Consistency", () => {
  const originalEmail = process.env.NEXT_PUBLIC_CONTACT_EMAIL;

  beforeEach(() => {
    delete process.env.NEXT_PUBLIC_CONTACT_EMAIL;
  });

  afterEach(() => {
    if (originalEmail !== undefined) {
      process.env.NEXT_PUBLIC_CONTACT_EMAIL = originalEmail;
    } else {
      delete process.env.NEXT_PUBLIC_CONTACT_EMAIL;
    }
  });

  it("exports official website URL", () => {
    expect(website).toBe("https://startupshowcaseglobal.com/");
  });

  it("falls back to contact@startupshowcaseglobal.com when NEXT_PUBLIC_CONTACT_EMAIL is unset", () => {
    expect(getContactEmail()).toBe("contact@startupshowcaseglobal.com");
  });

  it("respects NEXT_PUBLIC_CONTACT_EMAIL environment setting", () => {
    process.env.NEXT_PUBLIC_CONTACT_EMAIL = "custom@example.com";
    expect(getContactEmail()).toBe("custom@example.com");
  });

  it("ensures fixed USD plans match legal text ($11, $199, $999)", () => {
    expect(PLANS.basic.priceCents).toBe(1100);
    expect(PLANS.investor_connect.priceCents).toBe(19900);
    expect(PLANS.investor_ready.priceCents).toBe(99900);
  });

  it("investor_connect features match the current plan text", () => {
    expect(PLANS.investor_connect.features).toEqual([
      "Everything in Startup Listing",
      "Investor networking support",
      "3 guaranteed investor meetings",
    ]);
  });

  it("investor_ready features match the current plan text", () => {
    expect(PLANS.investor_ready.features).toEqual([
      "Everything in Startup Listing",
      "Pitch deck, Market Research & Financial Model",
      "3 mock pitch sessions",
      "5 guaranteed investor meetings",
      "Investor readiness support for 6 months",
    ]);
  });
});


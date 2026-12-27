/**
 * @vitest-environment jsdom
 */

import React from "react";
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import PricingPage from "@/app/pricing/page";
import TermsPage from "@/app/terms/page";

describe("PricingPage", () => {
  it("does not render the removed Listing Services & Fulfilment section", () => {
    render(<PricingPage />);

    expect(screen.queryByText(/Listing Services & Fulfilment/i)).toBeNull();
    expect(
      screen.queryByText(
        /Startup Showcase offers paid startup submission and investor enablement services/i
      )
    ).toBeNull();

    const howItWorksHeading = screen.getByRole("heading", {
      name: "How It Works",
    });
    const howItWorksSection = howItWorksHeading.closest("section");
    expect(howItWorksSection?.className).not.toContain("border-t");
    expect(howItWorksSection?.className).not.toContain("pt-6");
  });
});

describe("TermsPage", () => {
  it("states California governing law and does not mention laws of India", () => {
    render(<TermsPage />);

    expect(screen.getByText(/State of California, United States/i)).toBeDefined();
    expect(
      screen.getByText(
        /competent courts located in California, United States\./i
      )
    ).toBeDefined();
    expect(screen.queryByText(/laws of India/i)).toBeNull();
  });
});

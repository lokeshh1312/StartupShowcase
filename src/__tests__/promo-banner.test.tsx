/**
 * @vitest-environment jsdom
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import React from "react";
import { render, screen, act, fireEvent } from "@testing-library/react";
import { PromoBanner } from "@/components/common/promo-banner";
import * as promoConfig from "@/lib/promo-banner";

let currentPathname = "/";

vi.mock("next/navigation", () => ({
  usePathname: () => currentPathname,
  useSearchParams: () => new URLSearchParams(),
}));

describe("promo-banner helpers", () => {
  it("isPromoBannerActive returns true during December 2026 and through 10 Jan 2027 EST", () => {
    expect(
      promoConfig.isPromoBannerActive(new Date("2026-12-05T12:00:00Z"))
    ).toBe(true);
    expect(
      promoConfig.isPromoBannerActive(new Date("2027-01-10T23:00:00-05:00"))
    ).toBe(true);
    expect(
      promoConfig.isPromoBannerActive(new Date("2027-01-10T23:59:59-05:00"))
    ).toBe(true);
  });

  it("isPromoBannerActive returns false after 2027-01-10T23:59:59-05:00", () => {
    expect(
      promoConfig.isPromoBannerActive(new Date("2027-01-11T00:00:00-05:00"))
    ).toBe(false);
  });

  it("isGrantDeadlinePassed returns false before/at deadline and true after", () => {
    expect(
      promoConfig.isGrantDeadlinePassed(new Date("2026-12-31T23:59:58-05:00"))
    ).toBe(false);
    expect(
      promoConfig.isGrantDeadlinePassed(new Date("2027-01-01T00:00:00-05:00"))
    ).toBe(true);
  });
});

describe("PromoBanner Component", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-05T12:00:00Z"));
    currentPathname = "/";
    document.body.style.overflow = "";
    sessionStorage.clear();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
  });

  it("renders after the ~1.2s delay using fake timers", () => {
    render(<PromoBanner />);

    // Initially not open
    expect(screen.queryByRole("dialog")).toBeNull();

    // Advance by 1100ms - still not open
    act(() => {
      vi.advanceTimersByTime(1100);
    });
    expect(screen.queryByRole("dialog")).toBeNull();

    // Advance past 1200ms
    act(() => {
      vi.advanceTimersByTime(150);
    });

    const dialog = screen.getByRole("dialog");
    expect(dialog).toBeDefined();
    expect(dialog.getAttribute("aria-label")).toBe(
      "Startup Showcase monthly Top 10 announcement"
    );
    expect(dialog.getAttribute("aria-modal")).toBe("true");

    // Page scroll should be locked
    expect(document.body.style.overflow).toBe("hidden");
  });

  it("closes with the visible cross (X) button top-right and restores scroll", () => {
    render(<PromoBanner />);

    act(() => {
      vi.advanceTimersByTime(1250);
    });

    expect(screen.getByRole("dialog")).toBeDefined();
    expect(document.body.style.overflow).toBe("hidden");

    const closeBtn = screen.getByRole("button", { name: /close announcement/i });
    act(() => {
      fireEvent.click(closeBtn);
    });

    expect(screen.queryByRole("dialog")).toBeNull();
    // Scroll restored
    expect(document.body.style.overflow).toBe("");
  });

  it("closes with the Escape key and restores scroll", () => {
    render(<PromoBanner />);

    act(() => {
      vi.advanceTimersByTime(1250);
    });

    expect(screen.getByRole("dialog")).toBeDefined();

    act(() => {
      fireEvent.keyDown(window, { key: "Escape" });
    });

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.body.style.overflow).toBe("");
  });

  it("traps focus inside the dialog when pressing Tab and Shift+Tab", () => {
    render(<PromoBanner />);

    act(() => {
      vi.advanceTimersByTime(1250);
    });
    act(() => {
      vi.advanceTimersByTime(60);
    });

    const closeBtn = screen.getByRole("button", { name: /close announcement/i });
    expect(document.activeElement).toBe(closeBtn);

    act(() => {
      fireEvent.keyDown(window, { key: "Tab" });
    });
    expect(document.activeElement).toBe(closeBtn);

    act(() => {
      fireEvent.keyDown(window, { key: "Tab", shiftKey: true });
    });
    expect(document.activeElement).toBe(closeBtn);
  });

  it("closes by clicking the dark backdrop and restores scroll", () => {
    render(<PromoBanner />);

    act(() => {
      vi.advanceTimersByTime(1250);
    });

    expect(screen.getByRole("dialog")).toBeDefined();

    const backdrop = screen.getByTestId("promo-banner-backdrop");
    act(() => {
      fireEvent.click(backdrop);
    });

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.body.style.overflow).toBe("");
  });

  it("does not re-render open after close while browsing", () => {
    const { rerender } = render(<PromoBanner />);

    act(() => {
      vi.advanceTimersByTime(1250);
    });

    expect(screen.getByRole("dialog")).toBeDefined();

    // Close via X button
    const closeBtn = screen.getByRole("button", { name: /close announcement/i });
    act(() => {
      fireEvent.click(closeBtn);
    });

    expect(screen.queryByRole("dialog")).toBeNull();

    // Simulate navigation by advancing timers further or re-rendering
    act(() => {
      vi.advanceTimersByTime(5000);
    });

    rerender(<PromoBanner />);

    act(() => {
      vi.advanceTimersByTime(5000);
    });

    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("is not rendered when PROMO_BANNER_ENABLED is false", () => {
    const activeSpy = vi
      .spyOn(promoConfig, "isPromoBannerActive")
      .mockReturnValue(false);

    render(<PromoBanner />);

    act(() => {
      vi.advanceTimersByTime(2000);
    });

    expect(screen.queryByRole("dialog")).toBeNull();
    activeSpy.mockRestore();
  });

  it("is not rendered when current time is after the end date", () => {
    // End date is 2027-01-10T23:59:59-05:00 (2027-01-11T04:59:59Z)
    vi.setSystemTime(new Date("2027-01-11T05:00:00Z"));

    render(<PromoBanner />);

    act(() => {
      vi.advanceTimersByTime(2000);
    });

    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("renders closed deadline state between 1 Jan and 10 Jan 2027", () => {
    vi.setSystemTime(new Date("2027-01-02T12:00:00Z"));

    render(<PromoBanner />);

    act(() => {
      vi.advanceTimersByTime(1250);
    });

    const dialog = screen.getByRole("dialog");
    expect(dialog).toBeDefined();
    expect(screen.getByText("Deadline ended: 31 December 2026")).toBeDefined();
    expect(
      screen.getByText(
        "Listing submissions are closed. Results will be announced on 10 Jan 2027."
      )
    ).toBeDefined();
  });

  it("switches DeadlineChips and closed notice on 1s tick when crossing deadline without reopening popup", () => {
    const deadlineMs = new Date(promoConfig.GRANT_DEADLINE).getTime();
    vi.setSystemTime(new Date(deadlineMs - 2000));

    render(<PromoBanner />);

    act(() => {
      vi.advanceTimersByTime(1250);
    });

    expect(screen.getByText("Deadline: 31 December 2026")).toBeDefined();
    expect(screen.queryByText(/Listing submissions are closed/)).toBeNull();

    // Advance 1s past the deadline
    act(() => {
      vi.advanceTimersByTime(1000);
    });

    expect(screen.getByText("Deadline ended: 31 December 2026")).toBeDefined();
    expect(
      screen.getByText(
        "Listing submissions are closed. Results will be announced on 10 Jan 2027."
      )
    ).toBeDefined();
  });

  it("renders both chips in the same single-row container", () => {
    render(<PromoBanner />);

    act(() => {
      vi.advanceTimersByTime(1250);
    });

    const chipsContainer = screen.getByTestId("deadline-chips");
    expect(chipsContainer.className).toContain("min-[340px]:flex-row");
    expect(chipsContainer.className).not.toContain("sm:flex-row");
    expect(chipsContainer.textContent).toContain("Deadline: 31 December 2026");
    expect(chipsContainer.textContent).toContain("Results: 10 Jan 2027");
    expect(chipsContainer.textContent).toContain(
      "Result Announcement: 10 Jan 2027"
    );
  });

  it("is not rendered on /admin routes", () => {
    currentPathname = "/admin";

    render(<PromoBanner />);

    act(() => {
      vi.advanceTimersByTime(2000);
    });

    expect(screen.queryByRole("dialog")).toBeNull();

    currentPathname = "/admin/moderation";
    render(<PromoBanner />);

    act(() => {
      vi.advanceTimersByTime(2000);
    });

    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("renders December 2026 content before deadline without closed notice", () => {
    render(<PromoBanner />);

    act(() => {
      vi.advanceTimersByTime(1250);
    });

    const dialog = screen.getByRole("dialog");
    expect(dialog).toBeDefined();

    // Top pill
    expect(screen.getByText("December 2026")).toBeDefined();

    // Heading
    expect(
      screen.getByText("Top 10 Startups of the month to be Shortlisted")
    ).toBeDefined();

    // Removed grant bar and prize rows
    expect(
      screen.queryByText(/Top 5 Startups Will Get \$10,000 Grant/)
    ).toBeNull();
    expect(screen.queryByText("(Per Startup)")).toBeNull();
    ["1st Place", "2nd Place", "3rd Place", "4th Place", "5th Place"].forEach(
      (placeText) => {
        expect(
          screen.queryByText(
            (_, el) =>
              el?.tagName.toLowerCase() === "span" &&
              el?.textContent?.replace(/\s+/g, " ").trim() === placeText
          )
        ).toBeNull();
      }
    );
    expect(screen.queryByText("$10K")).toBeNull();

    // Two chips (both desktop and phone results text exist in DOM)
    expect(screen.getByText("Deadline: 31 December 2026")).toBeDefined();
    expect(
      screen.getByText("Result Announcement: 10 Jan 2027")
    ).toBeDefined();
    expect(screen.getByText("Results: 10 Jan 2027")).toBeDefined();

    // Closed notice is NOT present before deadline
    expect(screen.queryByText(/Listing submissions are closed/)).toBeNull();
  });

  it("clips decorative circles inside an overflow-hidden pointer-events-none wrapper", () => {
    render(<PromoBanner />);

    act(() => {
      vi.advanceTimersByTime(1250);
    });

    const dialog = screen.getByRole("dialog");
    expect(dialog.scrollTop).toBe(0);

    const wrapper = dialog.querySelector(
      'div[aria-hidden="true"].overflow-hidden.pointer-events-none'
    );
    expect(wrapper).not.toBeNull();
    expect(wrapper?.className).toContain("rounded-[inherit]");
    expect(wrapper?.children).toHaveLength(4);

    // Heading and both chips still render
    expect(
      screen.getByText("Top 10 Startups of the month to be Shortlisted")
    ).toBeDefined();
    expect(screen.getByText("Deadline: 31 December 2026")).toBeDefined();
    expect(
      screen.getByText("Result Announcement: 10 Jan 2027")
    ).toBeDefined();
  });

  it("makes zero calls to localStorage", () => {
    const localGetSpy = vi.spyOn(Storage.prototype, "getItem");
    const localSetSpy = vi.spyOn(Storage.prototype, "setItem");

    render(<PromoBanner />);

    act(() => {
      vi.advanceTimersByTime(1250);
    });

    const closeBtn = screen.getByRole("button", { name: /close announcement/i });
    act(() => {
      fireEvent.click(closeBtn);
    });

    const localCalls = [...localGetSpy.mock.calls, ...localSetSpy.mock.calls].filter(
      (call) => call[0] !== "promo-banner-session-shown"
    );
    expect(localCalls).toHaveLength(0);

    localGetSpy.mockRestore();
    localSetSpy.mockRestore();
  });

  describe("session-based show rules", () => {
    beforeEach(() => {
      sessionStorage.clear();
    });

    it("first load on /about with empty sessionStorage -> opens and sets the flag", () => {
      currentPathname = "/about";

      render(<PromoBanner />);

      act(() => {
        vi.advanceTimersByTime(1250);
      });

      expect(screen.getByRole("dialog")).toBeDefined();
      expect(sessionStorage.getItem("promo-banner-session-shown")).toBe("1");
    });

    it("reload on /about with flag set -> does NOT open", () => {
      currentPathname = "/about";
      sessionStorage.setItem("promo-banner-session-shown", "1");

      render(<PromoBanner />);

      act(() => {
        vi.advanceTimersByTime(2000);
      });

      expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("reload on '/' with flag set -> opens", () => {
      currentPathname = "/";
      sessionStorage.setItem("promo-banner-session-shown", "1");

      render(<PromoBanner />);

      act(() => {
        vi.advanceTimersByTime(1250);
      });

      expect(screen.getByRole("dialog")).toBeDefined();
    });

    it("/admin never opens even with empty sessionStorage", () => {
      currentPathname = "/admin";

      render(<PromoBanner />);

      act(() => {
        vi.advanceTimersByTime(2000);
      });

      expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("sessionStorage throwing -> no crash and banner still opens once", () => {
      currentPathname = "/pricing";

      vi.spyOn(sessionStorage, "getItem").mockImplementation(() => {
        throw new Error("SecurityError: storage is disabled");
      });
      vi.spyOn(sessionStorage, "setItem").mockImplementation(() => {
        throw new Error("SecurityError: storage is disabled");
      });

      render(<PromoBanner />);

      act(() => {
        vi.advanceTimersByTime(1250);
      });

      // Banner should still open despite storage errors
      expect(screen.getByRole("dialog")).toBeDefined();

      vi.restoreAllMocks();
      vi.useFakeTimers();
    });
  });
});

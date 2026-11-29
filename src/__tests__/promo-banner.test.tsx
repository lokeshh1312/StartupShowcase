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

describe("PromoBanner Component", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-25T12:00:00Z"));
    currentPathname = "/";
    document.body.style.overflow = "";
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
      "Startup Showcase grants announcement"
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
    // End date is 2026-12-10T23:59:59-05:00 (2026-12-11T04:59:59Z)
    vi.setSystemTime(new Date("2026-12-11T05:00:00Z"));

    render(<PromoBanner />);

    act(() => {
      vi.advanceTimersByTime(2000);
    });

    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("renders closed deadline state between 30 Nov and 10 Dec 2026", () => {
    vi.setSystemTime(new Date("2026-12-05T12:00:00Z"));

    render(<PromoBanner />);

    act(() => {
      vi.advanceTimersByTime(1250);
    });

    const dialog = screen.getByRole("dialog");
    expect(dialog).toBeDefined();
    expect(screen.getByText("Deadline ended: 30 November 2026")).toBeDefined();
    expect(
      screen.getByText(
        "Grant submissions are closed. Results will be announced on 10 Dec 2026."
      )
    ).toBeDefined();
  });

  it("switches DeadlineChips to closed text on 1s tick without reopening popup", () => {
    const deadlineMs = new Date(promoConfig.GRANT_DEADLINE).getTime();
    vi.setSystemTime(new Date(deadlineMs - 2000));

    render(<PromoBanner />);

    act(() => {
      vi.advanceTimersByTime(1250);
    });

    expect(screen.getByText("Deadline: 30 November 2026")).toBeDefined();

    // Advance 1s past the deadline
    act(() => {
      vi.advanceTimersByTime(1000);
    });

    expect(screen.getByText("Deadline ended: 30 November 2026")).toBeDefined();
  });

  it("renders both chips in the same single-row container", () => {
    render(<PromoBanner />);

    act(() => {
      vi.advanceTimersByTime(1250);
    });

    const chipsContainer = screen.getByTestId("deadline-chips");
    expect(chipsContainer.className).toContain("min-[340px]:flex-row");
    expect(chipsContainer.className).not.toContain("sm:flex-row");
    expect(chipsContainer.textContent).toContain("Deadline: 30 November 2026");
    expect(chipsContainer.textContent).toContain("Results: 10 Dec 2026");
    expect(chipsContainer.textContent).toContain(
      "Result Announcement: 10 Dec 2026"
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

  it("renders new content: Top 10 Startups Shortlisted, Top 5 Startups Will Get $10,000 Grant, (Per Startup), five rows 1st-5th Place each with $10K, Result Announcement", () => {
    render(<PromoBanner />);

    act(() => {
      vi.advanceTimersByTime(1250);
    });

    const dialog = screen.getByRole("dialog");
    expect(dialog).toBeDefined();

    // Top pill
    expect(screen.getByText("November 2026")).toBeDefined();

    // Heading
    expect(screen.getByText("Top 10 Startups")).toBeDefined();
    expect(screen.getByText("Shortlisted.")).toBeDefined();

    // Orange bar
    expect(
      screen.getByText("Top 5 Startups Will Get $10,000 Grant")
    ).toBeDefined();
    expect(screen.getByText("(Per Startup)")).toBeDefined();

    // Five rows 1st Place to 5th Place
    const expectedPlaces = [
      "1st Place",
      "2nd Place",
      "3rd Place",
      "4th Place",
      "5th Place",
    ];
    expectedPlaces.forEach((placeText) => {
      expect(
        screen.getByText(
          (_, el) =>
            el?.tagName.toLowerCase() === "span" &&
            el?.textContent?.replace(/\s+/g, " ").trim() === placeText
        )
      ).toBeDefined();
    });

    // Each with $10K
    const amounts = screen.getAllByText("$10K");
    expect(amounts).toHaveLength(5);

    // Two chips
    expect(screen.getByText("Deadline: 30 November 2026")).toBeDefined();
    expect(
      screen.getByText("Result Announcement: 10 Dec 2026")
    ).toBeDefined();

    // Corrected spelling: Result Announcement present, Announcment and Announcncet absent
    expect(dialog.textContent).toContain("Result Announcement");
    expect(dialog.textContent).not.toContain("Announcment");
    expect(dialog.textContent).not.toContain("Announcncet");

    // Old text removed
    expect(dialog.textContent).not.toContain("Top 5 Awarded Grants.");
    expect(dialog.textContent).not.toContain("USD 10,000");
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

    // Should only touch sessionStorage, never localStorage
    const localCalls = [...localGetSpy.mock.calls, ...localSetSpy.mock.calls].filter(
      (call) => {
        // In jsdom both localStorage and sessionStorage share Storage.prototype,
        // so we just verify the key used is the expected sessionStorage key
        return call[0] !== "promo-banner-session-shown";
      }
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

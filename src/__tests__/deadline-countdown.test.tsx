/**
 * @vitest-environment jsdom
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import React from "react";
import { render, screen, act } from "@testing-library/react";
import * as promoConfig from "@/lib/promo-banner";
import {
  GRANT_DEADLINE,
  PROMO_BANNER_END,
  getTimeLeft,
  isGrantDeadlinePassed,
  isPromoBannerActive,
  formatDeadlineLocal,
} from "@/lib/promo-banner";
import { DeadlineCountdown } from "@/components/common/deadline-countdown";
import { DeadlineStrip } from "@/components/common/deadline-strip";

describe("promo-banner deadline helpers", () => {
  it("exports expected US Eastern ISO constants", () => {
    expect(GRANT_DEADLINE).toBe("2026-11-30T23:59:59-05:00");
    expect(PROMO_BANNER_END).toBe("2026-12-10T23:59:59-05:00");
  });

  describe("getTimeLeft", () => {
    const deadline = new Date(GRANT_DEADLINE);

    it("computes days, hours, minutes, seconds when more than 1 day is left", () => {
      // 2 days, 3 hours, 4 minutes, 5 seconds before deadline
      const now = new Date(
        deadline.getTime() - ((2 * 86400 + 3 * 3600 + 4 * 60 + 5) * 1000)
      );
      const res = getTimeLeft(now, deadline);
      expect(res).toEqual({
        totalMs: (2 * 86400 + 3 * 3600 + 4 * 60 + 5) * 1000,
        days: 2,
        hours: 3,
        minutes: 4,
        seconds: 5,
        expired: false,
      });
    });

    it("computes exactly 1 second left", () => {
      const now = new Date(deadline.getTime() - 1000);
      const res = getTimeLeft(now, deadline);
      expect(res).toEqual({
        totalMs: 1000,
        days: 0,
        hours: 0,
        minutes: 0,
        seconds: 1,
        expired: false,
      });
    });

    it("returns expired and all zeros exactly at the deadline", () => {
      const res = getTimeLeft(new Date(deadline.getTime()), deadline);
      expect(res).toEqual({
        totalMs: 0,
        days: 0,
        hours: 0,
        minutes: 0,
        seconds: 0,
        expired: true,
      });
    });

    it("returns expired and all zeros after the deadline", () => {
      const now = new Date(deadline.getTime() + 60_000);
      const res = getTimeLeft(now, deadline);
      expect(res).toEqual({
        totalMs: 0,
        days: 0,
        hours: 0,
        minutes: 0,
        seconds: 0,
        expired: true,
      });
    });
  });

  describe("isGrantDeadlinePassed", () => {
    const deadlineMs = new Date(GRANT_DEADLINE).getTime();

    it("returns false before and at the deadline, true after", () => {
      expect(isGrantDeadlinePassed(new Date(deadlineMs - 1000))).toBe(false);
      expect(isGrantDeadlinePassed(new Date(deadlineMs))).toBe(false);
      expect(isGrantDeadlinePassed(new Date(deadlineMs + 1))).toBe(true);
    });
  });

  describe("isPromoBannerActive", () => {
    it("stays active through 10 Dec 2026 Eastern and hides after", () => {
      expect(isPromoBannerActive(new Date("2026-12-05T12:00:00Z"))).toBe(true);
      expect(isPromoBannerActive(new Date("2026-12-10T23:00:00-05:00"))).toBe(
        true
      );
      expect(isPromoBannerActive(new Date("2026-12-11T00:00:00-05:00"))).toBe(
        false
      );
    });
  });

  describe("formatDeadlineLocal", () => {
    it("formats local and eastern times for Asia/Kolkata", () => {
      const res = formatDeadlineLocal(undefined, "en-US", "Asia/Kolkata");
      expect(res.local).toBe("Dec 1, 2026, 10:29 AM GMT+5:30");
      expect(res.eastern).toBe("Nov 30, 2026, 11:59 PM EST");
    });

    it("formats local and eastern times for America/Los_Angeles", () => {
      const res = formatDeadlineLocal(
        undefined,
        "en-US",
        "America/Los_Angeles"
      );
      expect(res.local).toBe("Nov 30, 2026, 8:59 PM PST");
      expect(res.eastern).toBe("Nov 30, 2026, 11:59 PM EST");
    });

    it("returns identical local and eastern strings for America/New_York", () => {
      const res = formatDeadlineLocal(undefined, "en-US", "America/New_York");
      expect(res.local).toBe("Nov 30, 2026, 11:59 PM EST");
      expect(res.eastern).toBe("Nov 30, 2026, 11:59 PM EST");
      expect(res.local).toBe(res.eastern);
    });

    it("formats local and eastern times for Europe/London", () => {
      const res = formatDeadlineLocal(undefined, "en-US", "Europe/London");
      expect(res.local).toBe("Dec 1, 2026, 4:59 AM GMT");
      expect(res.eastern).toBe("Nov 30, 2026, 11:59 PM EST");
    });
  });
});

describe("DeadlineCountdown component", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
  });

  it("renders popup variant digits, ticks after 1s, and switches to closed at deadline", () => {
    const deadlineMs = new Date(GRANT_DEADLINE).getTime();
    vi.setSystemTime(new Date(deadlineMs - 2000));

    render(<DeadlineCountdown variant="popup" />);

    const container = screen.getByTestId("deadline-countdown-active");
    expect(container.textContent).toContain("02");
    expect(container.textContent).toContain("SEC");

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(container.textContent).toContain("01");

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByTestId("deadline-countdown-closed")).toBeDefined();
    expect(
      screen.getByText(
        "Grant submissions are closed. Results will be announced on 10 Dec 2026."
      )
    ).toBeDefined();
  });

  it("renders strip variant digits and closed message", () => {
    const deadlineMs = new Date(GRANT_DEADLINE).getTime();
    vi.setSystemTime(new Date(deadlineMs - 5000));

    render(<DeadlineCountdown variant="strip" />);

    const container = screen.getByTestId("deadline-countdown-active");
    expect(container.textContent).toContain("05");
    expect(container.textContent).toContain("DAYS");

    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(
      screen.getByText(
        "Grant submissions are closed. Results will be announced on 10 Dec 2026."
      )
    ).toBeDefined();
  });
});

describe("DeadlineStrip component", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("shows countdown and Submit your startup link before deadline", () => {
    vi.setSystemTime(new Date("2026-11-25T12:00:00Z"));

    render(<DeadlineStrip />);

    expect(screen.getByTestId("deadline-strip")).toBeDefined();
    expect(
      screen.getByText("$10,000 Grant: submissions close in")
    ).toBeDefined();
    const link = screen.getByRole("link", { name: /submit your startup/i });
    expect(link.getAttribute("href")).toBe("/submit");
  });

  it("shows closed message without Submit link after deadline", () => {
    vi.setSystemTime(new Date("2026-12-05T12:00:00Z"));

    render(<DeadlineStrip />);

    expect(screen.getByTestId("deadline-strip")).toBeDefined();
    expect(
      screen.getByText(
        "Grant submissions are closed. Results will be announced on 10 Dec 2026."
      )
    ).toBeDefined();
    expect(
      screen.queryByRole("link", { name: /submit your startup/i })
    ).toBeNull();
  });

  it("is not rendered after 10 Dec 2026 Eastern", () => {
    vi.setSystemTime(new Date("2026-12-11T05:00:00Z"));

    render(<DeadlineStrip />);

    expect(screen.queryByTestId("deadline-strip")).toBeNull();
  });

  it("is not rendered when isPromoBannerActive returns false", () => {
    vi.setSystemTime(new Date("2026-11-25T12:00:00Z"));
    vi.spyOn(promoConfig, "isPromoBannerActive").mockReturnValue(false);

    render(<DeadlineStrip />);

    expect(screen.queryByTestId("deadline-strip")).toBeNull();
  });
});

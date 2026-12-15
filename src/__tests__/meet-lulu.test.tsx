/**
 * @vitest-environment jsdom
 */

import React from "react";
import fs from "fs";
import path from "path";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children: React.ReactNode;
    [key: string]: unknown;
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { EvaluationProcess } from "@/components/discovery/evaluation-process";
import MeetLuluPage from "@/app/meet-lulu/page";

describe("EvaluationProcess Home Graphic", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders all 4 steps with exact pill labels and captions, and links only step 1 to /meet-lulu", () => {
    render(<EvaluationProcess />);

    const heading = screen.getByRole("heading", {
      level: 2,
      name: "How top 10 selection is done",
    });
    expect(heading).toBeTruthy();
    expect(heading.closest("a")).toBeNull();

    expect(screen.getByText("Lulu")).toBeTruthy();
    expect(screen.getByText("AI Screening")).toBeTruthy();
    expect(screen.getByText("Industry Expert")).toBeTruthy();
    expect(screen.getByText("Screening Round")).toBeTruthy();
    expect(screen.getByText("Due Diligence")).toBeTruthy();
    expect(screen.getByText("Verify & Validate")).toBeTruthy();
    expect(screen.getByText("Final Result")).toBeTruthy();
    expect(screen.getByText("Featured on Platform")).toBeTruthy();

    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(1);
    expect(links[0].getAttribute("href")).toBe("/meet-lulu");
    expect(links[0].getAttribute("aria-label")).toBe(
      "Lulu AI Screening: meet Lulu"
    );

    const tooltip = screen.getByText("Lulu AI Screening");
    expect(tooltip.className).toContain("group-hover:opacity-100");
    expect(tooltip.className).toContain("group-focus-visible:opacity-100");

    // Steps 2-4 are not inside links
    expect(screen.getByText("Industry Expert").closest("a")).toBeNull();
    expect(screen.getByText("Due Diligence").closest("a")).toBeNull();
    expect(screen.getByText("Final Result").closest("a")).toBeNull();

    // Tap to meet Lulu chip is present in the DOM for touch devices
    expect(screen.getByText("Tap to meet Lulu")).toBeTruthy();
  });

  it("renders 3 aria-hidden LED arrows with at least 10 beads each, and step 1 uses the lulu-avatar photo without lucide Bot", () => {
    const { container } = render(<EvaluationProcess />);

    const arrows = container.querySelectorAll('[data-led-arrow="true"]');
    expect(arrows).toHaveLength(3);
    for (const arrow of Array.from(arrows)) {
      expect(arrow.getAttribute("aria-hidden")).toBe("true");
      const beads = arrow.querySelectorAll('[data-led-bead="true"]');
      expect(beads.length).toBeGreaterThanOrEqual(10);
    }

    const step1Link = screen.getByRole("link", {
      name: "Lulu AI Screening: meet Lulu",
    });
    const step1Img = step1Link.querySelector("img");
    expect(step1Img).toBeTruthy();
    expect(step1Img?.getAttribute("src")).toContain("lulu-avatar");
    expect(step1Img?.getAttribute("alt")).toBe("");

    // No ring, glow, or sparks elements or classes in the DOM
    expect(container.querySelector(".lulu-ring")).toBeNull();
    expect(container.querySelector(".lulu-glow")).toBeNull();
    expect(container.querySelector(".lulu-sparks-orbit")).toBeNull();
    expect(step1Link.querySelector('[data-lulu-effect="glow"]')).toBeNull();
    expect(step1Link.querySelector('[data-lulu-effect="ring"]')).toBeNull();
    expect(step1Link.querySelector('[data-lulu-effect="sparks"]')).toBeNull();

    // Scan and flicker layers are aria-hidden
    for (const effect of ["scan", "flicker"]) {
      const layer = step1Link.querySelector(`[data-lulu-effect="${effect}"]`);
      expect(layer).toBeTruthy();
      expect(layer?.getAttribute("aria-hidden")).toBe("true");
    }

    // Waving hand SVG exists inside step 1 link, is aria-hidden, and not a separate link or button
    const waveWrap = step1Link.querySelector('[data-lulu-effect="wave-hand"]');
    expect(waveWrap).toBeTruthy();
    expect(waveWrap?.getAttribute("aria-hidden")).toBe("true");
    const waveSvg = waveWrap?.querySelector("svg");
    expect(waveSvg).toBeTruthy();
    expect(waveSvg?.getAttribute("aria-hidden")).toBe("true");
    expect(screen.queryAllByRole("button")).toHaveLength(0);
    expect(screen.getAllByRole("link")).toHaveLength(1);

    const source = fs.readFileSync(
      path.join(process.cwd(), "src/components/discovery/evaluation-process.tsx"),
      "utf8"
    );
    expect(source).not.toContain("lucide-react");
    expect(source).not.toContain("Bot");
  });
});

describe("MeetLuluPage (/meet-lulu)", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders H1, 8 skill cards, 5 steps, sample report with 82/100 and 5 progressbars, Illustrative badge, 5 disclaimer bullets, and clean GitHub link", () => {
    render(<MeetLuluPage />);

    expect(screen.getByRole("heading", { level: 1, name: "Meet Lulu" })).toBeTruthy();

    // 8 skill cards
    const skillTitles = [
      "Founder Board",
      "Market Research",
      "Competitor Analysis",
      "CFO Analysis",
      "Marketing Strategy",
      "Branding & Positioning",
      "Operations Analysis",
      "Launch & Growth",
    ];
    for (const title of skillTitles) {
      expect(screen.getByText(title)).toBeTruthy();
    }

    // 5 evaluation steps
    const stepTitles = [
      "Data Collection",
      "AI-Powered Analysis",
      "Multi-Dimensional Assessment",
      "Scoring & Insights",
      "Initial Shortlisting",
    ];
    for (const title of stepTitles) {
      expect(screen.getByText(title)).toBeTruthy();
    }

    // Sample report
    expect(screen.getByText("Illustrative")).toBeTruthy();
    expect(screen.getAllByText("82/100").length).toBeGreaterThanOrEqual(2);
    const bars = screen.getAllByRole("progressbar");
    expect(bars).toHaveLength(5);
    expect(bars.map((b) => b.getAttribute("aria-valuenow"))).toEqual([
      "90",
      "85",
      "80",
      "75",
      "82",
    ]);

    // 5 disclaimer bullets
    expect(
      screen.getByText("Lulu provides AI-assisted initial evaluation, not investment advice.")
    ).toBeTruthy();
    expect(
      screen.getByText("AI scores are preliminary assessments, not guarantees of success.")
    ).toBeTruthy();
    expect(
      screen.getByText("Human experts conduct subsequent evaluation.")
    ).toBeTruthy();
    expect(
      screen.getByText("Final selection decisions are made by the authorized selection committee.")
    ).toBeTruthy();
    expect(
      screen.getByText(
        "Founder Skill is an external framework created by Jake Schincariol. Startup Showcase Global acknowledges its creator and source."
      )
    ).toBeTruthy();

    // Clean GitHub link with no utm_
    const githubLink = screen.getByRole("link", {
      name: /Founder Skill - Jake Schincariol on GitHub/i,
    });
    const href = githubLink.getAttribute("href") || "";
    expect(href).toBe("https://github.com/Jakeschincariol/founder-skill");
    expect(href).not.toContain("utm_");
  });

  it("is not linked from navbar, footer, or sitemap", () => {
    const files = [
      path.join(process.cwd(), "src/components/navbar.tsx"),
      path.join(process.cwd(), "src/components/footer.tsx"),
      path.join(process.cwd(), "src/app/sitemap.ts"),
    ];

    for (const file of files) {
      const content = fs.readFileSync(file, "utf-8");
      expect(content).not.toContain("/meet-lulu");
    }
  });
});

/**
 * @vitest-environment jsdom
 */

import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";

const {
  mockGetCurrentUserProfile,
  mockStorageList,
  mockCreateSignedUrl,
  mockDbSelectQueue,
  mockDbInsertReturning,
  mockDbUpdateReturning,
} = vi.hoisted(() => ({
  mockGetCurrentUserProfile: vi.fn(),
  mockStorageList: vi.fn(),
  mockCreateSignedUrl: vi.fn(),
  mockDbSelectQueue: [] as unknown[][],
  mockDbInsertReturning: vi.fn(),
  mockDbUpdateReturning: vi.fn(),
}));

vi.mock("server-only", () => ({}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/submit",
  useSearchParams: () => new URLSearchParams(),
}));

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

vi.mock("@/lib/supabase/server", () => ({
  getCurrentUserProfile: mockGetCurrentUserProfile,
  getCurrentUser: vi.fn(),
  createClient: vi.fn(),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    storage: {
      from: () => ({
        list: mockStorageList,
        createSignedUrl: mockCreateSignedUrl,
        upload: vi.fn().mockResolvedValue({ error: null }),
        remove: vi.fn().mockResolvedValue({ error: null }),
      }),
    },
  }),
}));

vi.mock("@/db", () => {
  const makeSelectChain = (queue: unknown[][]) => {
    const getResult = () => (queue.length > 0 ? queue.shift() : []);
    const chain: Record<string, unknown> = {
      from: () => chain,
      where: () => chain,
      limit: () => Promise.resolve(getResult()),
      then: (
        onFulfilled: (value: unknown) => unknown,
        onRejected?: (reason: unknown) => unknown
      ) => Promise.resolve(getResult()).then(onFulfilled, onRejected),
    };
    return chain;
  };

  return {
    db: {
      select: () => makeSelectChain(mockDbSelectQueue),
      execute: vi.fn().mockResolvedValue([{ email_confirmed_at: "2026-01-01" }]),
      insert: () => ({
        values: () => ({
          returning: mockDbInsertReturning,
        }),
      }),
      update: () => ({
        set: () => ({
          where: () => ({
            returning: mockDbUpdateReturning,
          }),
        }),
      }),
    },
  };
});

import {
  normalizeLinkedInUrl,
  createStartupSchema,
} from "@/lib/validation";
import {
  MAX_DOCUMENT_SIZE_BYTES,
  validateDocumentBuffer,
} from "@/lib/documents";
import { isValidDocumentPathForUser } from "@/server/storage";
import {
  createStartup,
  updateStartup,
  formatStartupRow,
} from "@/server/startups";
import { getStartupDocumentLinksAction } from "@/server/actions";
import { SubmitStartupForm } from "@/components/startup/submit-form";

describe("LinkedIn URL Validation", () => {
  it("accepts valid linkedin.com URLs, normalizes missing scheme, and allows empty", () => {
    expect(normalizeLinkedInUrl("")).toEqual({ valid: true, value: "" });
    expect(normalizeLinkedInUrl(undefined)).toEqual({ valid: true, value: "" });
    expect(normalizeLinkedInUrl("https://www.linkedin.com/company/acme")).toEqual({
      valid: true,
      value: "https://www.linkedin.com/company/acme",
    });
    expect(normalizeLinkedInUrl("linkedin.com/in/founder")).toEqual({
      valid: true,
      value: "https://linkedin.com/in/founder",
    });
  });

  it("rejects non-linkedin hosts, non-https schemes, and >300 char URLs", () => {
    expect(normalizeLinkedInUrl("https://evil-linkedin.com/company/acme").valid).toBe(false);
    expect(normalizeLinkedInUrl("http://www.linkedin.com/in/founder").valid).toBe(false);
    expect(
      normalizeLinkedInUrl(`https://www.linkedin.com/company/${"a".repeat(280)}`).valid
    ).toBe(false);

    const parsed = createStartupSchema.safeParse({
      name: "Acme",
      description: "A valid startup description.",
      category: "FinTech",
      stage: "MVP",
      countryCode: "US",
      linkedinUrl: "https://notlinkedin.com/in/test",
    });
    expect(parsed.success).toBe(false);
  });
});

describe("Document File Validation (Size, Extension, Magic Bytes)", () => {
  const pdfBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]); // %PDF-1.4
  const zipBytes = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]); // PK\x03\x04
  const ole2Bytes = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
  const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const jpgBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);

  it("validates allowed formats and magic bytes per kind", () => {
    expect(validateDocumentBuffer("pitch_deck", "deck.pdf", pdfBytes).valid).toBe(true);
    expect(validateDocumentBuffer("pitch_deck", "deck.pptx", zipBytes).valid).toBe(true);
    expect(validateDocumentBuffer("pitch_deck", "deck.ppt", ole2Bytes).valid).toBe(true);
    expect(validateDocumentBuffer("financial_projection", "model.xlsx", zipBytes).valid).toBe(true);
    expect(validateDocumentBuffer("financial_projection", "model.xls", ole2Bytes).valid).toBe(true);
    expect(validateDocumentBuffer("supporting", "proof.png", pngBytes).valid).toBe(true);
    expect(validateDocumentBuffer("supporting", "photo.jpg", jpgBytes).valid).toBe(true);
  });

  it("rejects empty files, >5 MB files, macro formats, SVG/HTML, and mismatched signatures", () => {
    expect(validateDocumentBuffer("pitch_deck", "deck.pdf", new Uint8Array([])).valid).toBe(false);

    const oversized = new Uint8Array(MAX_DOCUMENT_SIZE_BYTES + 1);
    oversized.set(pdfBytes);
    expect(validateDocumentBuffer("pitch_deck", "big.pdf", oversized).valid).toBe(false);

    // Macro-enabled formats rejected
    expect(validateDocumentBuffer("supporting", "bad.docm", zipBytes).valid).toBe(false);
    expect(validateDocumentBuffer("financial_projection", "bad.xlsm", zipBytes).valid).toBe(false);
    expect(validateDocumentBuffer("pitch_deck", "bad.pptm", zipBytes).valid).toBe(false);

    // SVG / HTML / ZIP rejected
    expect(
      validateDocumentBuffer("supporting", "xss.svg", new TextEncoder().encode("<svg></svg>")).valid
    ).toBe(false);
    expect(validateDocumentBuffer("supporting", "archive.zip", zipBytes).valid).toBe(false);

    // Wrong signature (zip bytes inside .pdf)
    expect(validateDocumentBuffer("pitch_deck", "fake.pdf", zipBytes).valid).toBe(false);

    // Wrong kind (xlsx in pitch_deck)
    expect(validateDocumentBuffer("pitch_deck", "sheet.xlsx", zipBytes).valid).toBe(false);
  });
});

describe("Server Document Path Ownership, Create/Update Rules & Confidentiality", () => {
  const userId = "11111111-1111-4111-8111-111111111111";
  const otherUserId = "22222222-2222-4222-8222-222222222222";
  const docFileUuid = "33333333-3333-4333-8333-333333333333";
  const startupId = "44444444-4444-4444-8444-444444444444";

  beforeEach(() => {
    vi.clearAllMocks();
    mockDbSelectQueue.length = 0;
  });

  it("rejects document paths that do not belong to the user or contain traversal", () => {
    expect(isValidDocumentPathForUser(`${userId}/${docFileUuid}.pdf`, userId)).toBe(true);
    expect(isValidDocumentPathForUser(`${otherUserId}/${docFileUuid}.pdf`, userId)).toBe(false);
    expect(isValidDocumentPathForUser(`../${userId}/${docFileUuid}.pdf`, userId)).toBe(false);
  });

  it("allows createStartup without pitchDeckPath, but still rejects invalid or unowned pitchDeckPath", async () => {
    mockDbSelectQueue.push([{ count: 0 }], [{ count: 0 }]);
    mockDbInsertReturning.mockResolvedValue([
      {
        id: startupId,
        slug: "new-co",
        name: "New Co",
        status: "awaiting_payment",
        pitchDeckPath: "",
      },
    ]);

    const created = await createStartup(
      {
        name: "New Co",
        description: "Valid startup description here.",
        category: "FinTech",
        stage: "MVP",
        countryCode: "US",
        pitchDeckPath: "",
      },
      userId
    );
    expect(created).toMatchObject({ id: startupId, pitchDeckPath: "" });

    // Reject path belonging to another user on createStartup
    await expect(
      createStartup(
        {
          name: "New Co",
          description: "Valid startup description here.",
          category: "FinTech",
          stage: "MVP",
          countryCode: "US",
          pitchDeckPath: `${otherUserId}/${docFileUuid}.pdf`,
        },
        userId
      )
    ).rejects.toThrow(/Invalid or missing pitch deck/i);

    // Reject non-existent file in user's folder on createStartup
    mockStorageList.mockResolvedValueOnce({ data: [], error: null });
    await expect(
      createStartup(
        {
          name: "New Co",
          description: "Valid startup description here.",
          category: "FinTech",
          stage: "MVP",
          countryCode: "US",
          pitchDeckPath: `${userId}/${docFileUuid}.pdf`,
        },
        userId
      )
    ).rejects.toThrow(/Invalid or missing pitch deck/i);

    // Legacy update without pitchDeckPath succeeds
    mockDbSelectQueue.push([
      {
        id: startupId,
        ownerId: userId,
        status: "pending",
        thumbnail: "",
        coverImage: "",
        pitchDeckPath: "",
        financialProjectionPath: "",
        supportingDocsJson: [],
      },
    ]);
    mockDbUpdateReturning.mockResolvedValue([
      {
        id: startupId,
        slug: "legacy-co",
        name: "Legacy Co",
        status: "pending",
      },
    ]);

    const updated = await updateStartup(
      startupId,
      { tagline: "Updated tagline for legacy listing" },
      userId,
      false
    );
    expect(updated.slug).toBe("legacy-co");
  });

  it("getStartupDocumentLinksAction allows owner and admin, and refuses others", async () => {
    // Unauthenticated
    mockGetCurrentUserProfile.mockResolvedValue(null);
    expect(await getStartupDocumentLinksAction(startupId)).toEqual({
      error: "unauthenticated",
    });

    // Another founder (forbidden)
    mockGetCurrentUserProfile.mockResolvedValue({
      user: { id: otherUserId },
      profile: { role: "founder" },
    });
    mockDbSelectQueue.push([
      {
        id: startupId,
        ownerId: userId,
        name: "Acme",
        pitchDeckPath: `${userId}/${docFileUuid}.pdf`,
        financialProjectionPath: "",
        supportingDocsJson: [],
      },
    ]);
    const forbiddenRes = await getStartupDocumentLinksAction(startupId);
    expect("error" in forbiddenRes && forbiddenRes.error).toMatch(/forbidden/i);

    // Owner (allowed)
    mockGetCurrentUserProfile.mockResolvedValue({
      user: { id: userId },
      profile: { role: "founder" },
    });
    mockDbSelectQueue.push([
      {
        id: startupId,
        ownerId: userId,
        name: "Acme",
        pitchDeckPath: `${userId}/${docFileUuid}.pdf`,
        financialProjectionPath: "",
        supportingDocsJson: [],
      },
    ]);
    mockCreateSignedUrl.mockResolvedValue({
      data: { signedUrl: "https://signed.example.com/deck.pdf?token=abc" },
      error: null,
    });
    const ownerRes = await getStartupDocumentLinksAction(startupId);
    expect("success" in ownerRes && ownerRes.success).toBe(true);
    if ("success" in ownerRes) {
      expect(ownerRes.pitchDeckUrl).toBe("https://signed.example.com/deck.pdf?token=abc");
    }

    // Admin (allowed)
    mockGetCurrentUserProfile.mockResolvedValue({
      user: { id: otherUserId },
      profile: { role: "admin" },
    });
    mockDbSelectQueue.push([
      {
        id: startupId,
        ownerId: userId,
        name: "Acme",
        pitchDeckPath: `${userId}/${docFileUuid}.pdf`,
        financialProjectionPath: "",
        supportingDocsJson: [],
      },
    ]);
    const adminRes = await getStartupDocumentLinksAction(startupId);
    expect("success" in adminRes && adminRes.success).toBe(true);
  });

  it("formatStartupRow strips all confidential document paths from public startup output", () => {
    const publicRow = formatStartupRow({
      id: startupId,
      slug: "acme",
      name: "Acme",
      linkedinUrl: "https://www.linkedin.com/company/acme",
      pitchDeckPath: `${userId}/${docFileUuid}.pdf`,
      financialProjectionPath: `${userId}/${docFileUuid}.xlsx`,
      supportingDocsJson: [{ path: `${userId}/${docFileUuid}.docx`, name: "proof.docx", size: 100 }],
      sortPriority: 10,
    }) as unknown as Record<string, unknown>;

    expect(publicRow.linkedinUrl).toBe("https://www.linkedin.com/company/acme");
    expect(publicRow.pitchDeckPath).toBeUndefined();
    expect(publicRow.financialProjectionPath).toBeUndefined();
    expect(publicRow.supportingDocsJson).toBeUndefined();
    expect(publicRow.sortPriority).toBeUndefined();
  });
});

describe("SubmitStartupForm - Document Fields & Info Popover", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders LinkedIn URL, Pitch Deck, Financial Projection, Supporting Documents, privacy note, and toggles info popover", () => {
    render(<SubmitStartupForm countries={[{ code: "US", name: "United States" }]} />);

    expect(screen.getByLabelText("LinkedIn URL (optional)")).toBeTruthy();
    const pitchDeckLabel = screen.getByText("Pitch Deck (optional)");
    expect(pitchDeckLabel).toBeTruthy();
    expect(pitchDeckLabel.querySelector(".text-red-500")).toBeNull();
    expect(screen.getByText(/Financial Projection \(optional\)/i)).toBeTruthy();
    expect(screen.getByText(/Supporting Documents \(optional\)/i)).toBeTruthy();
    expect(
      screen.getByText(
        "Documents are private. Only you and the Startup Showcase Global review team can see them."
      )
    ).toBeTruthy();

    const infoBtn = screen.getByRole("button", { name: "More information" });
    expect(infoBtn.getAttribute("aria-expanded")).toBe("false");

    fireEvent.click(infoBtn);
    expect(infoBtn.getAttribute("aria-expanded")).toBe("true");
    expect(
      screen.getByText(
        /Add proof that supports your startup, for example evidence, testing reports, market research, customer letters or pilot results\./i
      )
    ).toBeTruthy();

    // Closes on Escape
    fireEvent.keyDown(document, { key: "Escape" });
    expect(infoBtn.getAttribute("aria-expanded")).toBe("false");

    // Re-opens on click and closes on second click
    fireEvent.click(infoBtn);
    expect(infoBtn.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(infoBtn);
    expect(infoBtn.getAttribute("aria-expanded")).toBe("false");
  });

  it("opens the plan picker without a pitch deck uploaded", () => {
    const reportValiditySpy = vi
      .spyOn(HTMLFormElement.prototype, "reportValidity")
      .mockReturnValue(true);

    render(<SubmitStartupForm countries={[{ code: "US", name: "United States" }]} />);

    fireEvent.click(screen.getByRole("button", { name: /Pay & Choose Plan/i }));
    expect(screen.queryByText(/Please upload your pitch deck/i)).toBeNull();
    expect(screen.getByRole("heading", { name: /Choose Your Listing Plan/i })).toBeTruthy();

    reportValiditySpy.mockRestore();
  });
});

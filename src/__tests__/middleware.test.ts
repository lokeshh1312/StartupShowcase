import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";

const { mockGetUser, mockCreateServerClient } = vi.hoisted(() => {
  const getUser = vi.fn().mockResolvedValue({ data: { user: null }, error: null });
  const createServerClient = vi.fn(() => ({
    auth: { getUser },
  }));
  return {
    mockGetUser: getUser,
    mockCreateServerClient: createServerClient,
  };
});

vi.mock("@supabase/ssr", () => ({
  createServerClient: mockCreateServerClient,
}));

import { middleware } from "@/middleware";

describe("Middleware - Auth Refresh Optimization", () => {
  const originalUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const originalKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon-key";
  });

  afterEach(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = originalUrl;
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = originalKey;
  });

  it("returns early without calling Supabase for Next.js prefetch requests even when sb- cookie is present", async () => {
    const req = new NextRequest("https://startupshowcaseglobal.com/browse", {
      headers: {
        "next-router-prefetch": "1",
        cookie: "sb-proj-auth-token=abc123",
      },
    });

    const res = await middleware(req);
    expect(res.status).toBe(200);
    expect(mockCreateServerClient).not.toHaveBeenCalled();
    expect(mockGetUser).not.toHaveBeenCalled();
  });

  it("returns early without calling Supabase when no sb- cookie is present", async () => {
    const req = new NextRequest("https://startupshowcaseglobal.com/", {
      headers: {
        cookie: "theme=dark; other=1",
      },
    });

    const res = await middleware(req);
    expect(res.status).toBe(200);
    expect(mockCreateServerClient).not.toHaveBeenCalled();
    expect(mockGetUser).not.toHaveBeenCalled();
  });

  it("calls Supabase getUser when an sb- cookie is present and request is not a prefetch", async () => {
    const req = new NextRequest("https://startupshowcaseglobal.com/admin", {
      headers: {
        cookie: "sb-proj-auth-token=abc123",
      },
    });

    const res = await middleware(req);
    expect(res.status).toBe(200);
    expect(mockCreateServerClient).toHaveBeenCalledTimes(1);
    expect(mockGetUser).toHaveBeenCalledTimes(1);
  });
});

/**
 * @vitest-environment jsdom
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { render, screen, waitFor } from "@testing-library/react";

const mockResetPasswordForEmail = vi.fn();
const mockUpdateUser = vi.fn();
const mockGetSession = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  getCurrentUser: vi.fn(),
  getCurrentUserProfile: vi.fn(),
  createClient: vi.fn(async () => ({
    auth: {
      resetPasswordForEmail: mockResetPasswordForEmail,
      updateUser: mockUpdateUser,
    },
  })),
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: vi.fn(() => ({
    auth: {
      getSession: mockGetSession,
    },
  })),
}));

vi.mock("@/server/captcha", () => ({
  extractCaptchaToken: vi.fn(() => "valid-token"),
  verifyTurnstileToken: vi.fn(async () => ({ success: true })),
}));

vi.mock("@/server/rate-limit", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/rate-limit")>();
  return {
    ...actual,
    checkRateLimit: vi.fn(async () => ({ allowed: true })),
    getRequestIp: vi.fn(async () => "127.0.0.1"),
  };
});

vi.mock("next/cache", () => ({
  unstable_cache: <T extends (...args: never[]) => unknown>(fn: T) => fn,
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  redirect: vi.fn(),
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/components/common/turnstile", () => ({
  TurnstileWidget: () => <div data-testid="turnstile-mock" />,
}));

import { forgotPasswordAction, resetPasswordAction } from "@/server/actions";
import { RATE_LIMIT_MESSAGE } from "@/server/rate-limit";
import ResetPasswordPage from "@/app/reset-password/page";
import ForgotPasswordPage from "@/app/forgot-password/page";

describe("Password Reset Flow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_SITE_URL = "https://startupshowcaseglobal.com";
  });

  describe("forgotPasswordAction", () => {
    it("sends reset link through /auth/callback?redirect=%2Freset-password", async () => {
      mockResetPasswordForEmail.mockResolvedValue({ data: {}, error: null });

      const fd = new FormData();
      fd.append("email", "founder@example.com");
      fd.append("captchaToken", "valid-token");

      const res = await forgotPasswordAction(fd);

      expect(res).toEqual({
        success: true,
        message: "If an account exists, we sent an email.",
      });
      expect(mockResetPasswordForEmail).toHaveBeenCalledWith(
        "founder@example.com",
        {
          redirectTo:
            "https://startupshowcaseglobal.com/auth/callback?redirect=%2Freset-password",
        }
      );
    });

    it("returns RATE_LIMIT_MESSAGE when Supabase returns a rate-limit error", async () => {
      mockResetPasswordForEmail.mockResolvedValue({
        data: null,
        error: {
          message: "For security purposes, you can only request this once every 60 seconds",
          status: 429,
          code: "over_email_send_rate_limit",
        },
      });

      const fd = new FormData();
      fd.append("email", "founder@example.com");
      fd.append("captchaToken", "valid-token");

      const res = await forgotPasswordAction(fd);

      expect(res).toEqual({ error: RATE_LIMIT_MESSAGE });
    });

    it("returns generic success message and does not throw on non-rate-limit Supabase error", async () => {
      mockResetPasswordForEmail.mockResolvedValue({
        data: null,
        error: {
          message: "SMTP service temporarily unavailable",
          status: 500,
        },
      });

      const fd = new FormData();
      fd.append("email", "founder@example.com");
      fd.append("captchaToken", "valid-token");

      const res = await forgotPasswordAction(fd);

      expect(res).toEqual({
        success: true,
        message: "If an account exists, we sent an email.",
      });
    });
  });

  describe("resetPasswordAction", () => {
    it("maps 'Auth session missing!' to friendly expired/cross-browser message", async () => {
      mockUpdateUser.mockResolvedValue({
        data: { user: null },
        error: { message: "Auth session missing!" },
      });

      const fd = new FormData();
      fd.append("password", "StrongPass123!");
      fd.append("captchaToken", "valid-token");

      const res = await resetPasswordAction(fd);

      expect(res).toEqual({
        error:
          "Your reset link has expired or was opened in a different browser. Please request a new link.",
      });
    });

    it("passes through safe password-policy errors unchanged", async () => {
      mockUpdateUser.mockResolvedValue({
        data: { user: null },
        error: {
          message: "New password should be different from the old password.",
        },
      });

      const fd = new FormData();
      fd.append("password", "StrongPass123!");
      fd.append("captchaToken", "valid-token");

      const res = await resetPasswordAction(fd);

      expect(res).toEqual({
        error: "New password should be different from the old password.",
      });
    });

    it("masks unknown errors to generic fallback message", async () => {
      const consoleErrorSpy = vi
        .spyOn(console, "error")
        .mockImplementation(() => {});

      mockUpdateUser.mockResolvedValue({
        data: { user: null },
        error: { message: "Internal database connection pool exhausted" },
      });

      const fd = new FormData();
      fd.append("password", "StrongPass123!");
      fd.append("captchaToken", "valid-token");

      const res = await resetPasswordAction(fd);

      expect(res).toEqual({
        error: "Something went wrong. Please try again.",
      });

      consoleErrorSpy.mockRestore();
    });
  });

  describe("ResetPasswordPage", () => {
    it("shows expired-link notice and no password input when there is no session", async () => {
      mockGetSession.mockResolvedValue({ data: { session: null } });

      render(<ResetPasswordPage />);

      await waitFor(() => {
        expect(
          screen.getByText(
            /This password reset link has expired or was opened in a different browser/i
          )
        ).toBeDefined();
      });

      const requestLink = screen.getByRole("link", {
        name: /request a new link/i,
      });
      expect(requestLink.getAttribute("href")).toBe("/forgot-password");
      expect(screen.queryByPlaceholderText("At least 10 characters")).toBeNull();
    });

    it("shows the password form when a recovery session exists", async () => {
      mockGetSession.mockResolvedValue({
        data: { session: { access_token: "token", user: { id: "u1" } } },
      });

      render(<ResetPasswordPage />);

      await waitFor(() => {
        expect(
          screen.getByPlaceholderText("At least 10 characters")
        ).toBeDefined();
      });

      expect(screen.getByPlaceholderText("Repeat password")).toBeDefined();
      expect(
        screen.getByRole("button", { name: /update password/i })
      ).toBeDefined();
    });
  });

  describe("ForgotPasswordPage", () => {
    it("displays the same-browser hint under the form", () => {
      render(<ForgotPasswordPage />);
      expect(
        screen.getByText(
          "Open the reset link in the same browser where you requested it."
        )
      ).toBeDefined();
    });
  });
});


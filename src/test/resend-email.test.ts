import { describe, expect, it, vi } from "vitest";
import { createModerationEmail, sendResendEmail } from "@/lib/resend-email";

describe("Resend moderation email", () => {
  it("escapes listing names before adding them to the HTML email", () => {
    const message = createModerationEmail({
      decision: "approved",
      listingName: `<img src=x onerror="alert(1)">`,
      listingType: "business",
    });

    expect(message.subject).toBe("Update on your business listing");
    expect(message.html).toContain("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
    expect(message.html).not.toContain("<img");
  });

  it("sends a single recipient through the Resend API using server credentials", async () => {
    const fetcher = vi.fn(
      async (_input: string, _init: RequestInit) => new Response(null, { status: 202 }),
    );

    await sendResendEmail(
      {
        to: "owner@example.com",
        subject: "Listing update",
        text: "Approved",
        html: "<p>Approved</p>",
      },
      { apiKey: "test-key", from: "Abaji Connect <no-reply@example.com>", fetcher },
    );

    const [, options] = fetcher.mock.calls[0] ?? [];
    expect(options?.headers).toMatchObject({ Authorization: "Bearer test-key" });
    expect(JSON.parse(String(options?.body))).toMatchObject({
      to: ["owner@example.com"],
      from: "Abaji Connect <no-reply@example.com>",
    });
  });

  it("surfaces Resend delivery failures", async () => {
    const fetcher = vi.fn(async () => new Response(null, { status: 422 }));

    await expect(
      sendResendEmail(
        { to: "owner@example.com", subject: "Test", text: "Test", html: "<p>Test</p>" },
        { apiKey: "test-key", from: "no-reply@example.com", fetcher },
      ),
    ).rejects.toThrow("Resend could not deliver this email (HTTP 422).");
  });

  it("does not make a request without a configured key", async () => {
    const fetcher = vi.fn(async () => new Response(null, { status: 202 }));

    await expect(
      sendResendEmail(
        { to: "owner@example.com", subject: "Test", text: "Test", html: "<p>Test</p>" },
        { apiKey: "", from: "no-reply@example.com", fetcher },
      ),
    ).rejects.toThrow("RESEND_API_KEY is not configured.");
    expect(fetcher).not.toHaveBeenCalled();
  });
});

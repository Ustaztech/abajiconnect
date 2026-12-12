import { describe, expect, it, vi } from "vitest";
import {
  createAdminEmail,
  createEmailTest,
  createModerationEmail,
  createWelcomeEmail,
  getPublicAppOrigin,
  getResendConfig,
  sendResendEmail,
} from "@/lib/resend-email";

describe("Resend emails", () => {
  it("creates a branded email-delivery test with an escaped app link", () => {
    const message = createEmailTest("https://abaji-connect.onrender.com/?source=admin&test=true");

    expect(message.subject).toBe("Abaji Connect email test");
    expect(message.text).toContain("test of Resend email delivery");
    expect(message.html).toContain("Email delivery is working");
    expect(message.html).toContain(
      'href="https://abaji-connect.onrender.com/?source=admin&amp;test=true"',
    );
  });

  it("keeps admin-composed email content as escaped plain text", () => {
    const message = createAdminEmail({
      subject: "  Community update  ",
      text: "Hello <script>alert(1)</script>\nWelcome.",
    });

    expect(message.subject).toBe("Community update");
    expect(message.text).toBe("Hello <script>alert(1)</script>\nWelcome.");
    expect(message.html).toContain("Hello &lt;script&gt;alert(1)&lt;/script&gt;");
    expect(message.html).not.toContain("<script>");
  });

  it("creates a branded welcome email with an escaped app link", () => {
    const message = createWelcomeEmail(
      "https://abaji-connect.onrender.com/?source=welcome&campaign=signup",
    );

    expect(message.subject).toBe("Welcome to Abaji Connect");
    expect(message.text).toContain("Your community is closer.");
    expect(message.html).toContain("Abaji Connect");
    expect(message.html).toContain(
      'href="https://abaji-connect.onrender.com/?source=welcome&amp;campaign=signup"',
    );
  });

  it("reports all missing server email settings without exposing credential values", () => {
    expect(() => getResendConfig({ RESEND_API_KEY: " ", RESEND_FROM_EMAIL: "" })).toThrow(
      "Email delivery is not configured. Set RESEND_API_KEY and RESEND_FROM_EMAIL on the server.",
    );
    expect(
      getResendConfig({ RESEND_API_KEY: " test-key ", RESEND_FROM_EMAIL: " sender@example.com " }),
    ).toEqual({
      apiKey: "test-key",
      from: "sender@example.com",
    });
  });

  it("requires secure public app URLs outside localhost", () => {
    expect(getPublicAppOrigin({ PUBLIC_APP_URL: "http://localhost:8080/path" })).toBe(
      "http://localhost:8080",
    );
    expect(() => getPublicAppOrigin({ PUBLIC_APP_URL: "http://example.com" })).toThrow(
      "PUBLIC_APP_URL must use HTTPS except for localhost.",
    );
  });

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
      {
        apiKey: "test-key",
        from: "Abaji Connect <no-reply@example.com>",
        idempotencyKey: "welcome-user/user-1",
        fetcher,
      },
    );

    const [, options] = fetcher.mock.calls[0] ?? [];
    expect(options?.headers).toMatchObject({ Authorization: "Bearer test-key" });
    expect(options?.headers).toMatchObject({ "Idempotency-Key": "welcome-user/user-1" });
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

  it("includes the Resend diagnostic when the provider rejects a message", async () => {
    const fetcher = vi.fn(
      async () =>
        new Response(JSON.stringify({ message: "Verify your sender domain" }), {
          status: 422,
          headers: { "Content-Type": "application/json" },
        }),
    );
    await expect(
      sendResendEmail(
        { to: "owner@example.com", subject: "Test", text: "Test", html: "<p>Test</p>" },
        { apiKey: "test-key", from: "no-reply@example.com", fetcher },
      ),
    ).rejects.toThrow("Resend could not deliver this email (HTTP 422): Verify your sender domain");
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

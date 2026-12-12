export type ModerationDecision = "approved" | "rejected";
export type ModeratedListing = "business" | "artisan";

type ModerationEmailInput = {
  decision: ModerationDecision;
  listingName: string;
  listingType: ModeratedListing;
};

type ResendMessage = {
  to: string;
  subject: string;
  text: string;
  html: string;
};

type ResendOptions = {
  apiKey: string;
  from: string;
  idempotencyKey?: string;
  fetcher?: (input: string, init: RequestInit) => Promise<Response>;
};

type EmailEnvironment = Record<string, string | undefined>;

export function getResendConfig(env: EmailEnvironment = process.env) {
  const apiKey = env["RESEND_API_KEY"]?.trim();
  const from = env["RESEND_FROM_EMAIL"]?.trim();
  const missing = [...(!apiKey ? ["RESEND_API_KEY"] : []), ...(!from ? ["RESEND_FROM_EMAIL"] : [])];
  if (!apiKey || !from) {
    throw new Error(
      `Email delivery is not configured. Set ${missing.join(" and ")} on the server.`,
    );
  }
  return { apiKey, from };
}

export function getPublicAppOrigin(env: EmailEnvironment = process.env) {
  const configuredUrl = env["PUBLIC_APP_URL"]?.trim();
  if (!configuredUrl) {
    throw new Error("Email links are not configured. Set PUBLIC_APP_URL on the server.");
  }

  let appUrl: URL;
  try {
    appUrl = new URL(configuredUrl);
  } catch {
    throw new Error("PUBLIC_APP_URL must be an absolute URL.");
  }
  const isLoopback = ["localhost", "127.0.0.1", "[::1]"].includes(appUrl.hostname);
  if (appUrl.protocol !== "https:" && !isLoopback) {
    throw new Error("PUBLIC_APP_URL must use HTTPS except for localhost.");
  }
  if (appUrl.username || appUrl.password) {
    throw new Error("PUBLIC_APP_URL must not contain credentials.");
  }
  return appUrl.origin;
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => {
    switch (character) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case '"':
        return "&quot;";
      default:
        return "&#39;";
    }
  });
}

export function createModerationEmail(input: ModerationEmailInput) {
  const listingType = input.listingType === "business" ? "business" : "artisan";
  const decisionCopy =
    input.decision === "approved"
      ? "has been approved and can now appear on Abaji Connect."
      : "was not approved. You can update the listing and submit it again.";
  const safeName = escapeHtml(input.listingName);
  return {
    subject: `Update on your ${listingType} listing`,
    text: `Your ${listingType} listing "${input.listingName}" ${decisionCopy}\n\nAbaji Connect`,
    html: `<p>Your ${listingType} listing <strong>${safeName}</strong> ${decisionCopy}</p><p>Abaji Connect</p>`,
  };
}

export function createWelcomeEmail(appUrl: string) {
  const safeAppUrl = escapeHtml(appUrl);
  return {
    subject: "Welcome to Abaji Connect",
    text: `Welcome to Abaji Connect!\n\nYour community is closer. Chat with neighbours, discover local businesses, find skilled professionals, and keep up with what's happening around Abaji.\n\nOpen Abaji Connect: ${appUrl}\n\nYou're receiving this because an account was created with this email address.`,
    html: `<!doctype html>
<html lang="en">
  <body style="margin:0;background:#f3f7fc;color:#17233b;font-family:Arial,Helvetica,sans-serif">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 12px;background:#f3f7fc">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border:1px solid #dfe7f2;border-radius:20px;overflow:hidden">
            <tr>
              <td style="padding:24px 32px;background:#18376a;color:#ffffff">
                <table role="presentation" cellspacing="0" cellpadding="0">
                  <tr>
                    <td style="width:42px;height:42px;border-radius:14px;background:#ffffff;color:#244a86;text-align:center;vertical-align:middle;font-size:23px;font-weight:bold">A</td>
                    <td style="padding-left:12px">
                      <strong style="font-size:17px">Abaji Connect</strong><br>
                      <span style="font-size:12px;color:#d6e2f5">Your neighbourhood, together</span>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding:36px 32px">
                <p style="margin:0 0 10px;color:#9a6b00;font-size:12px;font-weight:bold;letter-spacing:1.5px;text-transform:uppercase">Made for Abaji, FCT</p>
                <h1 style="margin:0 0 16px;color:#17233b;font-size:30px;line-height:1.2">Welcome to your community.</h1>
                <p style="margin:0 0 24px;color:#526078;font-size:16px;line-height:1.7">Chat with neighbours, discover local businesses and skilled professionals, and keep up with what's happening around Abaji.</p>
                <a href="${safeAppUrl}" style="display:inline-block;padding:14px 22px;border-radius:999px;background:#244a86;color:#ffffff;font-size:15px;font-weight:bold;text-decoration:none">Open Abaji Connect</a>
                <p style="margin:28px 0 0;color:#526078;font-size:14px;line-height:1.6">Your account uses email, not a phone number. We’re glad you’re here.</p>
              </td>
            </tr>
            <tr>
              <td style="padding:18px 32px;border-top:1px solid #e8edf5;color:#78849a;font-size:12px;line-height:1.6">You received this because an Abaji Connect account was created with this email address.</td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`,
  };
}

export function createEmailTest(appUrl: string) {
  const safeAppUrl = escapeHtml(appUrl);
  return {
    subject: "Abaji Connect email test",
    text: `This is a test of Resend email delivery from your Abaji Connect admin panel.\n\nOpen Abaji Connect: ${appUrl}`,
    html: `<div style="margin:0;padding:32px 12px;background:#f3f7fc;color:#17233b;font-family:Arial,Helvetica,sans-serif">
  <div style="max-width:520px;margin:0 auto;padding:32px;border:1px solid #dfe7f2;border-radius:20px;background:#ffffff">
    <p style="margin:0 0 8px;color:#244a86;font-size:13px;font-weight:bold;letter-spacing:1px">ABAJI CONNECT</p>
    <h1 style="margin:0 0 16px;font-size:26px">Email delivery is working</h1>
    <p style="margin:0 0 24px;color:#526078;line-height:1.6">This test confirms that Resend can deliver messages from your Abaji Connect server.</p>
    <a href="${safeAppUrl}" style="display:inline-block;padding:13px 20px;border-radius:999px;background:#244a86;color:#ffffff;font-weight:bold;text-decoration:none">Open Abaji Connect</a>
  </div>
</div>`,
  };
}

export function createAdminEmail(input: { subject: string; text: string }) {
  const text = input.text.trim();
  const safeText = escapeHtml(text);
  return {
    subject: input.subject.trim(),
    text,
    html: `<div style="max-width:600px;margin:0 auto;padding:24px;color:#17233b;font-family:Arial,Helvetica,sans-serif;line-height:1.6;white-space:pre-wrap">${safeText}</div>`,
  };
}

export async function sendResendEmail(message: ResendMessage, options: ResendOptions) {
  if (!options.apiKey.trim()) throw new Error("RESEND_API_KEY is not configured.");
  if (!options.from.trim()) throw new Error("RESEND_FROM_EMAIL is not configured.");
  if (options.idempotencyKey && options.idempotencyKey.length > 256) {
    throw new Error("Resend idempotency keys must not exceed 256 characters.");
  }
  const headers: Record<string, string> = {
    Authorization: `Bearer ${options.apiKey}`,
    "Content-Type": "application/json",
  };
  if (options.idempotencyKey) headers["Idempotency-Key"] = options.idempotencyKey;
  const fetcher = options.fetcher ?? fetch;
  const response = await fetcher("https://api.resend.com/emails", {
    method: "POST",
    headers,
    body: JSON.stringify({ from: options.from, ...message, to: [message.to] }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null);
    const providerMessage =
      typeof body === "object" &&
      body !== null &&
      "message" in body &&
      typeof body.message === "string"
        ? body.message.slice(0, 300)
        : "";
    throw new Error(
      `Resend could not deliver this email (HTTP ${response.status})${
        providerMessage ? `: ${providerMessage}` : "."
      }`,
    );
  }
}

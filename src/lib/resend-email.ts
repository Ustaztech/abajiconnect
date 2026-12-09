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
  fetcher?: (input: string, init: RequestInit) => Promise<Response>;
};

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

export async function sendResendEmail(message: ResendMessage, options: ResendOptions) {
  if (!options.apiKey.trim()) throw new Error("RESEND_API_KEY is not configured.");
  if (!options.from.trim()) throw new Error("RESEND_FROM_EMAIL is not configured.");
  const fetcher = options.fetcher ?? fetch;
  const response = await fetcher("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${options.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from: options.from, ...message, to: [message.to] }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    throw new Error(`Resend could not deliver this email (HTTP ${response.status}).`);
  }
}

import { describe, expect, it } from "vitest";
import { buildWhatsappLink, normalizeWhatsappNumber } from "@/lib/contact-links";

describe("WhatsApp contact links", () => {
  it("normalizes Nigerian local and international numbers", () => {
    expect(normalizeWhatsappNumber("0803 123 4567")).toBe("2348031234567");
    expect(normalizeWhatsappNumber("+234 803 123 4567")).toBe("2348031234567");
  });

  it("keeps explicitly international numbers and rejects incomplete values", () => {
    expect(normalizeWhatsappNumber("+1 (415) 555-0132")).toBe("14155550132");
    expect(normalizeWhatsappNumber("123")).toBeNull();
  });

  it("encodes an optional enquiry message", () => {
    expect(buildWhatsappLink("08031234567", "Interested in rice")).toBe(
      "https://wa.me/2348031234567?text=Interested+in+rice",
    );
  });
});

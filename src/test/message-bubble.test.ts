import { describe, expect, it } from "vitest";
import { shouldReplyToSwipe } from "@/components/abaji/MessageBubble";

describe("message reply swipe", () => {
  it("recognizes a deliberate right swipe without treating scrolling as reply", () => {
    expect(shouldReplyToSwipe(72, 0)).toBe(true);
    expect(shouldReplyToSwipe(120, 45)).toBe(true);
    expect(shouldReplyToSwipe(71, 0)).toBe(false);
    expect(shouldReplyToSwipe(100, 60)).toBe(false);
    expect(shouldReplyToSwipe(-100, 0)).toBe(false);
  });
});

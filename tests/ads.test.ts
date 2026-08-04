import { describe, expect, it } from "vitest";
import { outcomeForBreakStatus } from "@/lib/adPlacement";

describe("outcomeForBreakStatus", () => {
  it("pays out only for a viewed placement", () => {
    expect(outcomeForBreakStatus("viewed")).toBe("viewed");
    expect(outcomeForBreakStatus("dismissed")).toBe("dismissed");
  });

  it("treats every non-view status as no ad shown", () => {
    for (const status of [
      "noAdPreloaded",
      "frequencyCapped",
      "ignored",
      "error",
      "other",
      undefined,
    ]) {
      expect(outcomeForBreakStatus(status)).toBe("unavailable");
    }
  });
});

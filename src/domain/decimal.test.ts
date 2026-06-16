// @vitest-environment node

import { describe, expect, it } from "vitest";
import { canonical } from "./decimal";

describe("canonical", () => {
  it("removes trailing zeros from decimal strings", () => {
    expect(canonical("234.20000000")).toBe("234.2");
    expect(canonical("10.50000000")).toBe("10.5");
  });

  it("normalizes zero and negative zero", () => {
    expect(canonical("0.00000000")).toBe("0");
    expect(canonical("-0")).toBe("0");
  });

  it("rounds half up and carries into the integer part", () => {
    expect(canonical("9.999999995")).toBe("10");
  });
});

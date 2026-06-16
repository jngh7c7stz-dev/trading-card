// @vitest-environment node

import { describe, expect, it } from "vitest";
import { calculatePosition } from "./accounting";

describe("calculatePosition", () => {
  it("uses moving weighted average cost and sell fees reduce realized proceeds", () => {
    expect(
      calculatePosition([
        { side: "BUY", quantity: "100", price: "10", fee: "5" },
        { side: "BUY", quantity: "50", price: "13", fee: "2" },
        { side: "SELL", quantity: "60", price: "15", fee: "3" },
      ]),
    ).toEqual({
      quantity: "90",
      averageCost: "11.04666667",
      realizedPnl: "234.2",
      totalCostBasis: "994.2",
    });
  });

  it("rejects selling more shares than the current long position", () => {
    expect(() =>
      calculatePosition([
        { side: "BUY", quantity: "10", price: "8", fee: "1" },
        { side: "SELL", quantity: "11", price: "9", fee: "0" },
      ]),
    ).toThrow(/cannot sell more shares than the current long position/i);
  });

  it("rejects zero quantity as not positive", () => {
    expect(() =>
      calculatePosition([{ side: "BUY", quantity: "0", price: "10", fee: "0" }]),
    ).toThrow(/quantity must be positive/i);
  });

  it("rejects zero price as not positive", () => {
    expect(() =>
      calculatePosition([{ side: "BUY", quantity: "1", price: "0", fee: "0" }]),
    ).toThrow(/price must be positive/i);
  });

  it("rejects negative fee", () => {
    expect(() =>
      calculatePosition([
        { side: "BUY", quantity: "1", price: "10", fee: "-0.01" },
      ]),
    ).toThrow(/fee must be a plain decimal string/i);
  });

  it.each([
    ["exponent notation", "1e2"],
    ["hex notation", "0x10"],
    ["leading plus", "+1"],
    ["blank", ""],
    ["whitespace", " 1 "],
    ["malformed", "1.2.3"],
    ["nan", "NaN"],
    ["infinity", "Infinity"],
    ["negative zero", "-0"],
    ["leading zero", "01"],
  ])("rejects non-plain decimal quantity: %s", (_label, quantity) => {
    expect(() =>
      calculatePosition([{ side: "BUY", quantity, price: "10", fee: "0" }]),
    ).toThrow(/quantity must be a plain decimal string/i);
  });

  it("rejects non-plain decimal price and fee inputs", () => {
    expect(() =>
      calculatePosition([{ side: "BUY", quantity: "1", price: "1e2", fee: "0" }]),
    ).toThrow(/price must be a plain decimal string/i);

    expect(() =>
      calculatePosition([
        { side: "BUY", quantity: "1", price: "-10", fee: "0" },
      ]),
    ).toThrow(/price must be a plain decimal string/i);

    expect(() =>
      calculatePosition([{ side: "BUY", quantity: "1", price: "10", fee: "+1" }]),
    ).toThrow(/fee must be a plain decimal string/i);
  });

  it("keeps average cost unchanged after a partial sale", () => {
    const position = calculatePosition([
      { side: "BUY", quantity: "100", price: "10", fee: "5" },
      { side: "SELL", quantity: "25", price: "12", fee: "1" },
    ]);

    expect(position.quantity).toBe("75");
    expect(position.averageCost).toBe("10.05");
    expect(position.totalCostBasis).toBe("753.75");
    expect(position.realizedPnl).toBe("47.75");
  });

  it("uses zero average cost as the neutral value after a full sale", () => {
    expect(
      calculatePosition([
        { side: "BUY", quantity: "10", price: "20", fee: "5" },
        { side: "SELL", quantity: "10", price: "22", fee: "2" },
      ]),
    ).toEqual({
      quantity: "0",
      averageCost: "0",
      realizedPnl: "13",
      totalCostBasis: "0",
    });
  });

  it("returns a zero position for an empty trade list", () => {
    expect(calculatePosition([])).toEqual({
      quantity: "0",
      averageCost: "0",
      realizedPnl: "0",
      totalCostBasis: "0",
    });
  });
});

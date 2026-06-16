// @vitest-environment node

import { describe, expect, it } from "vitest";
import { beijingDateTime, exchangeTradeDate } from "./trading-date";

describe("exchangeTradeDate", () => {
  it("uses the exchange-local date for New York timestamps", () => {
    expect(
      exchangeTradeDate("2026-06-15T01:00:00Z", "America/New_York"),
    ).toBe("2026-06-14");
  });

  it("uses Hong Kong exchange-local dates", () => {
    expect(
      exchangeTradeDate("2026-06-15T01:00:00Z", "Asia/Hong_Kong"),
    ).toBe("2026-06-15");
  });

  it("uses Shanghai exchange-local dates", () => {
    expect(
      exchangeTradeDate("2026-06-14T16:30:00Z", "Asia/Shanghai"),
    ).toBe("2026-06-15");
  });

  it("rejects invalid dates and invalid time zones clearly", () => {
    expect(() =>
      exchangeTradeDate("not-a-date", "Asia/Shanghai"),
    ).toThrow(/invalid utc iso date/i);

    expect(() =>
      exchangeTradeDate("2026-06-15T01:00:00", "Asia/Shanghai"),
    ).toThrow(/invalid utc iso date/i);

    expect(() =>
      exchangeTradeDate("2026-02-29T00:00:00Z", "Asia/Shanghai"),
    ).toThrow(/invalid utc iso date/i);

    expect(() =>
      exchangeTradeDate("2026-02-30T00:00:00Z", "Asia/Shanghai"),
    ).toThrow(/invalid utc iso date/i);

    expect(() =>
      exchangeTradeDate("2026-04-31T00:00:00Z", "Asia/Shanghai"),
    ).toThrow(/invalid utc iso date/i);

    expect(() =>
      exchangeTradeDate("2026-06-15T24:00:00Z", "Asia/Shanghai"),
    ).toThrow(/invalid utc iso date/i);

    expect(() =>
      exchangeTradeDate("2026-06-15T23:60:00Z", "Asia/Shanghai"),
    ).toThrow(/invalid utc iso date/i);

    expect(() =>
      exchangeTradeDate("2026-06-15T23:59:60Z", "Asia/Shanghai"),
    ).toThrow(/invalid utc iso date/i);

    expect(() =>
      exchangeTradeDate("2026-06-15T01:00:00Z", "Mars/Olympus_Mons"),
    ).toThrow(/invalid iana time zone/i);
  });

  it("accepts valid leap-year and millisecond UTC timestamps", () => {
    expect(
      exchangeTradeDate("2028-02-29T23:59:59.123Z", "Asia/Shanghai"),
    ).toBe("2028-03-01");
  });
});

describe("beijingDateTime", () => {
  it("formats a stable Beijing timestamp", () => {
    expect(beijingDateTime("2026-06-15T01:00:00Z")).toBe(
      "2026-06-15 09:00:00",
    );
  });

  it("rejects invalid dates clearly", () => {
    expect(() => beijingDateTime("not-a-date")).toThrow(/invalid utc iso date/i);
  });
});

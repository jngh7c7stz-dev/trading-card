import Decimal from "decimal.js";

Decimal.set({ precision: 40, rounding: Decimal.ROUND_HALF_UP });

export type DecimalInput = Decimal.Value;

export function decimal(value: DecimalInput): Decimal {
  return new Decimal(value);
}

export function canonical(value: DecimalInput, places = 8): string {
  const fixed = decimal(value).toDecimalPlaces(places).toFixed(places);
  const trimmed = fixed.replace(/(?:\.0+|(\.\d*?)0+)$/, "$1");

  return trimmed === "" || trimmed === "-0" ? "0" : trimmed;
}

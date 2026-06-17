const TRADE_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export function parseTradeDate(value: string, label: string): string {
  const match = TRADE_DATE_PATTERN.exec(value);
  if (!match) {
    throw new Error(`${label} must use YYYY-MM-DD`);
  }

  const [, rawYear, rawMonth, rawDay] = match;
  const year = Number(rawYear);
  const month = Number(rawMonth);
  const day = Number(rawDay);
  const date = new Date(Date.UTC(year, month - 1, day));

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() + 1 !== month ||
    date.getUTCDate() !== day
  ) {
    throw new Error(`${label} must be a valid calendar date`);
  }

  return value;
}

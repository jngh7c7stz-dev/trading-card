const BEIJING_TIME_ZONE = "Asia/Shanghai";

export function exchangeTradeDate(
  utcIso: string,
  exchangeTimeZone: string,
): string {
  const date = parseUtcIso(utcIso);
  const parts = formatParts(date, exchangeTimeZone, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function beijingDateTime(utcIso: string): string {
  const date = parseUtcIso(utcIso);
  const parts = formatParts(date, BEIJING_TIME_ZONE, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });

  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}:${parts.second}`;
}

type DateTimeParts = {
  year: string;
  month: string;
  day: string;
  hour?: string;
  minute?: string;
  second?: string;
};

function parseUtcIso(utcIso: string): Date {
  if (!utcIso.endsWith("Z")) {
    throw new Error("invalid UTC ISO date");
  }

  const date = new Date(utcIso);

  if (Number.isNaN(date.getTime())) {
    throw new Error("invalid UTC ISO date");
  }

  return date;
}

function formatParts(
  date: Date,
  timeZone: string,
  options: Intl.DateTimeFormatOptions,
): DateTimeParts {
  let formatter: Intl.DateTimeFormat;

  try {
    formatter = new Intl.DateTimeFormat("en-US", {
      calendar: "gregory",
      numberingSystem: "latn",
      timeZone,
      ...options,
    });
  } catch {
    throw new Error("invalid IANA time zone");
  }

  const parts = Object.fromEntries(
    formatter
      .formatToParts(date)
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, part.value]),
  );

  return {
    year: requirePart(parts, "year"),
    month: requirePart(parts, "month"),
    day: requirePart(parts, "day"),
    hour: parts.hour,
    minute: parts.minute,
    second: parts.second,
  };
}

function requirePart(
  parts: Record<string, string>,
  key: keyof DateTimeParts,
): string {
  const value = parts[key];

  if (value === undefined) {
    throw new Error(`missing formatted ${key}`);
  }

  return value;
}

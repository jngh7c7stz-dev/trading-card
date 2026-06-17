export type ActionResult<T extends Record<string, unknown> = Record<string, never>> =
  | ({ ok: true; fieldErrors?: never; formError?: never } & T)
  | {
      ok: false;
      fieldErrors?: Record<string, string[]>;
      formError?: string;
    };

export function formDataValue(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export function zodFieldErrors(error: {
  flatten(): { fieldErrors: Record<string, string[] | undefined> };
}): Record<string, string[]> {
  return Object.fromEntries(
    Object.entries(error.flatten().fieldErrors).filter(
      (entry): entry is [string, string[]] => Array.isArray(entry[1]),
    ),
  );
}

export function revalidateQuietly(path: string): void {
  void path;
  // Server Action tests run without a Next request store. Page refresh hints are
  // intentionally best-effort; the database write is the authoritative result.
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { revalidatePath } = require("next/cache") as {
      revalidatePath(candidate: string): void;
    };
    revalidatePath(path);
  } catch {
    // no-op outside Next's server action runtime
  }
}

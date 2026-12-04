/** Drizzle membungkus error mysql2 di properti `cause`. */
export function isDuplicateError(error: unknown): boolean {
  const code = (e: unknown) => (e as { code?: string } | null)?.code;
  return code(error) === "ER_DUP_ENTRY" || code((error as { cause?: unknown })?.cause) === "ER_DUP_ENTRY";
}

/** Supabase errors are plain objects rather than `Error`s. */
export function errorMessage(error: unknown): string {
  const message = (error as { message?: unknown } | null)?.message;
  return typeof message === "string" && message
    ? message
    : "Please try again.";
}

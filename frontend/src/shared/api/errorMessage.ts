/** The message the server sent, whichever of its two error shapes it used. */
export function apiErrorMessage(error: unknown, fallback: string): string {
  const detail = (error as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
  if (typeof detail === 'string') return detail;
  const message = (detail as { error?: { message?: unknown } } | undefined)?.error?.message;
  return typeof message === 'string' ? message : fallback;
}

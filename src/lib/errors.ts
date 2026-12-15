/** Turn raw network and database errors into short messages a facility user can act on. */
export function friendlyError(raw: string): string {
  const m = raw.toLowerCase();
  if (/failed to fetch|networkerror|load failed|network request failed|timed? ?out|abort/.test(m))
    return "Cannot reach the helpdesk server. Check your internet connection and try again.";
  if (/invalid input syntax|violates foreign key/.test(m)) return "That record was not found.";
  if (/jwt expired|invalid jwt|refresh token/.test(m)) return "Your session has ended. Please sign in again.";
  if (/hd_facilities_nhfr_code_key/.test(m)) return "That NHFR code is already used by another facility.";
  if (/duplicate key value/.test(m)) return "This was already recorded.";
  if (/row-level security|permission denied/.test(m)) return "You do not have access to do that.";
  return raw;
}

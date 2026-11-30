// Page addresses in one place. Pages take their ids from the query string
// (/member?id=...) rather than the path (/member/<id>), so each page is one
// static file the service worker can keep for offline use.

const qs = (params: Record<string, string | number | null | undefined>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== null && v !== undefined && v !== "") p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
};

export const memberUrl = (id: string, extra: Record<string, string | number | null | undefined> = {}) => `/member${qs({ id, ...extra })}`;
export const householdUrl = (id: string) => `/household${qs({ id })}`;
export const alertUrl = (id: string, extra: Record<string, string | number | null | undefined> = {}) => `/alert${qs({ id, ...extra })}`;
export const formUrl = (code: string, opts: { member?: string | null; household?: string | null; visit?: string | null } = {}) =>
  `/form${qs({ code, member: opts.member, household: opts.household, visit: opts.visit })}`;

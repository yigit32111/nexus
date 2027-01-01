export const defaults = {
  verified: false,
  semantic: false,
  fresh: false,
  details: true,
  contribute: false,
};
type QuickOptions = typeof defaults;
export type QuickOption = keyof QuickOptions;
export const preferenceKey = (account: string) => "quick-v1/" + account;

export function parseQuickOptions(raw: string | null): QuickOptions {
  try {
    const data = JSON.parse(raw ?? "null");
    // Older clients could save both. Preserve their existing fresh-only behavior.
    const fresh = data?.fresh === true;
    const verified = !fresh && data?.verified === true;
    return {
      verified,
      semantic: verified && data?.semantic === true,
      fresh,
      details: data?.details !== false,
      contribute: data?.contribute === true,
    };
  } catch {
    return { ...defaults };
  }
}

export function quickOptions(account: string): QuickOptions {
  try {
    return parseQuickOptions(localStorage.getItem(preferenceKey(account)));
  } catch {
    return { ...defaults };
  }
}

export function updateQuickOption(current: QuickOptions, key: QuickOption, checked: boolean) {
  const next = { ...current, [key]: checked };
  if (key === "fresh" && checked) next.verified = false;
  if (key === "verified" && checked) next.fresh = false;
  if (!next.verified) next.semantic = false;
  return next;
}

// This marks a normal composer turn for an owner-written reply. The server
// decides who may receive it, independently of wallet and catalog settings.
export function quickTurnOptions(options: QuickOptions) {
  if (options.fresh) return { skipResponseCache: true };
  return {
    ownerQuickReply: true,
    quickDetails: options.details,
    ...(options.verified ? { quickAnswer: true, quickSemantic: options.semantic } : {}),
  };
}

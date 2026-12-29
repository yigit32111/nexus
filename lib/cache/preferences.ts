export const defaults = {
  verified: false,
  semantic: false,
  fresh: false,
  details: true,
  contribute: false,
};
export function quickOptions(account: string) {
  try {
    const data = JSON.parse(
      localStorage.getItem("quick-v1/" + account) ?? "null",
    );
    return {
      verified: data?.verified === true,
      semantic: data?.semantic === true,
      fresh: data?.fresh === true,
      details: data?.details !== false,
      contribute: data?.contribute === true,
    };
  } catch {
    return defaults;
  }
}

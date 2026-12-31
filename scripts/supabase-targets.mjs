// Public project references, not credentials. Only the dashboard can change
// which Supabase GitHub App installation receives repository events.
export const virginiaRef = "dwefcxezgdhbuvuvxjjj";
export const productionUrl = "https://" + virginiaRef + ".supabase.co";
const formerProductionRef = "wjipudmyijqjpfmqztty";

export function isProductionProject(ref) {
  return ref === virginiaRef || ref === formerProductionRef;
}

export function assertProductionTarget(env) {
  if (env.RENDER_SERVICE_ID !== "srv-dc1gufajnfac738oco00" &&
      env.RENDER_EXTERNAL_URL !== "https://nexus-ifn5.onrender.com" &&
      env.RENDER_EXTERNAL_HOSTNAME !== "nexus-ifn5.onrender.com") return;
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  if (url !== productionUrl && url !== productionUrl + "/") {
    throw Error("Production NEXT_PUBLIC_SUPABASE_URL must point to NEXUS Virginia.");
  }
}

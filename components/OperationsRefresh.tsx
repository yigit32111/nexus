"use client";
import { useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";

export function OperationsRefresh() {
  const router = useRouter();
  const [pending, start] = useTransition();
  useEffect(() => {
    const refresh = () => start(() => router.refresh());
    window.addEventListener("nexus-admin-updated", refresh);
    return () => window.removeEventListener("nexus-admin-updated", refresh);
  }, [router]);
  return <button type="button" className="n51-refresh" disabled={pending}
    onClick={() => start(() => router.refresh())}>
    {pending ? "Yenileniyor…" : "Raporu yenile"}
  </button>;
}

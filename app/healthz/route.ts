// Process liveness only. No auth, database, inference or deployment metadata.
export const dynamic = "force-dynamic";
export function GET() {
  return new Response("ok", {
    headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
  });
}

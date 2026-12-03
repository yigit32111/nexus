import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function updateSession(request: NextRequest) {
  // These exact public routes and assets do not need a Supabase session.
  if(["/robots.txt","/sitemap.xml","/api/mcp","/api/developer-mcp","/.well-known/oauth-protected-resource/api/developer-mcp","/.well-known/oauth-authorization-server","/nexus-code-worker.js"].includes(request.nextUrl.pathname))return NextResponse.next({request});
  let response = NextResponse.next({ request });
  const pathname = request.nextUrl.pathname;
  function welcome() {
    const url = request.nextUrl.clone();
    url.pathname = "/welcome";
    const rewritten = NextResponse.rewrite(url,{request});
    response.cookies.getAll().forEach(cookie=>rewritten.cookies.set(cookie));
    rewritten.headers.set("Cache-Control","private, no-store");
    return rewritten;
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseKey) {
    return pathname === "/" ? welcome() : response;
  }

  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user && pathname === "/") return welcome();
  if (pathname === "/") response.headers.set("Cache-Control","private, no-store");
  if (!["/welcome","/plans","/help"].includes(pathname)) response.headers.set("X-Robots-Tag","noindex, nofollow");
  const isPublicPage =
    pathname === "/login" ||
    pathname === "/welcome" ||
    pathname === "/plans" ||
    pathname === "/help" ||
    pathname === "/reset-password" ||
    pathname.startsWith("/auth/callback") ||
    pathname.startsWith("/share") ||
    pathname.startsWith("/_next") ||
    pathname === "/favicon.ico";
  const isApiRoute = pathname.startsWith("/api/");

  if (!user && !isPublicPage && !isApiRoute) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", pathname);
    const redirect = NextResponse.redirect(url);
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    return redirect;
  }

  if (user && pathname === "/login") {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    url.search = "";
    const redirect = NextResponse.redirect(url);
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    return redirect;
  }

  return response;
}

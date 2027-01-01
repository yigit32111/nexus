import {allowedBrowserWrite} from "../../lib/core/browser-write";
import { NextResponse, type NextRequest } from "next/server";
import {landingSecurityHeaders,isPrivateNonceDocument,isSharedNonceDocument,nonceDocumentPrivacy} from "../../lib/core/content-security-policy";

export async function updateSession(request: NextRequest) {
  if(!allowedBrowserWrite(request,request.nextUrl.pathname,{
    NEXT_PUBLIC_APP_URL:process.env.NEXT_PUBLIC_APP_URL,RENDER_EXTERNAL_URL:process.env.RENDER_EXTERNAL_URL,
  }))return NextResponse.json({error:"Siteler arası istek reddedildi."},{status:403,headers:{"Cache-Control":"private, no-store"}});
  // These exact public routes and assets do not need a Supabase session.
  if(["/robots.txt","/sitemap.xml","/api/mcp","/api/developer-mcp","/.well-known/oauth-protected-resource/api/developer-mcp","/.well-known/oauth-authorization-server","/nexus-code-worker.js","/api/python-sandbox","/nexus-intro.mp4","/nexus-offline.js","/healthz"].includes(request.nextUrl.pathname))return NextResponse.next({request});
  let response = NextResponse.next({ request });
  const pathname = request.nextUrl.pathname;
  const authDocument=pathname==="/login"||pathname==="/reset-password";
  const publicInfoDocument=pathname==="/plans"||pathname==="/help";
  const privateDocument=isPrivateNonceDocument(pathname);
  const sharedDocument=isSharedNonceDocument(pathname);
  function nonceDocument(target:string) {
    const url = request.nextUrl.clone();
    url.pathname = target;
    // Both rendering and the browser receive the same fresh nonce policy.
    const {headers,policy}=landingSecurityHeaders(request.headers,process.env.NODE_ENV==="development",target==="/plans"&&["sandbox","production"].includes(process.env.NEXT_PUBLIC_PADDLE_ENVIRONMENT??""),authDocument);
    const landing=pathname===target?NextResponse.next({request:{headers}}):NextResponse.rewrite(url,{request:{headers}});
    response.cookies.getAll().forEach(cookie=>landing.cookies.set(cookie));
    landing.headers.set("Content-Security-Policy",policy);
    landing.headers.set("Cache-Control","private, no-store");
    const privacy=nonceDocumentPrivacy(target);
    if(privacy.noIndex)landing.headers.set("X-Robots-Tag","noindex, nofollow");
    if(privacy.noReferrer)landing.headers.set("Referrer-Policy","no-referrer");
    return landing;
  }

  // A first visit with no cookies cannot carry a Supabase browser session.
  // Keep the normal nonce/headers and all authenticated, callback and API checks.
  if ((request.method === "GET" || request.method === "HEAD") &&
      !request.headers.has("cookie") && !request.headers.has("authorization")) {
    if (pathname === "/" || pathname === "/welcome") return nonceDocument("/welcome");
    if (authDocument || publicInfoDocument) return nonceDocument(pathname);
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseKey) {
    return pathname === "/" || pathname === "/welcome" ? nonceDocument("/welcome") : (authDocument||publicInfoDocument||sharedDocument) ? nonceDocument(pathname) : response;
  }

  const {createServerClient} = await import("@supabase/ssr");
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

  if ((!user && pathname === "/") || pathname === "/welcome") return nonceDocument("/welcome");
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

  return (authDocument||publicInfoDocument||sharedDocument||(Boolean(user)&&privateDocument))?nonceDocument(pathname):response;
}

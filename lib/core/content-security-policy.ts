import {randomBytes} from "node:crypto";
/** Shared baseline for existing routes and nonce-protected landing responses. */
export function contentSecurityPolicy(development:boolean,nonce?:string,paddle=false,passwordCheck=false){
 if(nonce!==undefined&&!/^[A-Za-z0-9+/]{22}==$/.test(nonce))throw Error("INVALID_CSP_NONCE");
 return [
  "default-src 'self'",
  "script-src 'self' "+(nonce?"'nonce-"+nonce+"'":"'unsafe-inline'")+(development?" 'unsafe-eval'":""),
  "object-src 'none'",
  "media-src 'self' data: blob:",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob: https:",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://openrouter.ai https://api.groq.com https://api.openai.com https://generativelanguage.googleapis.com"+(passwordCheck?" https://api.pwnedpasswords.com/range/":"")+(paddle?" https://*.paddle.com":""),
  ...(paddle?["frame-src 'self' https://*.paddle.com"]:[]),
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
 ].join("; ");
}
export function landingSecurityHeaders(original:Headers,development:boolean,paddle=false,passwordCheck=false){
 const nonce=randomBytes(16).toString("base64");
 const policy=contentSecurityPolicy(development,nonce,paddle,passwordCheck);
 const headers=new Headers(original);
 // Replace, never trust a caller-provided policy or nonce.
 headers.set("Content-Security-Policy",policy);
 headers.set("X-Nonce",nonce);
 return {headers,policy};
}

// Session middleware rewrites the anonymous root to the public landing first.
export function isPrivateNonceDocument(pathname:string){
 return ["/","/admin","/admin/support","/admin/floorplan","/dashboard","/studio/images"].includes(pathname);
}

/** The shared document renderer handles one path segment, including its not-found state. */
export function isSharedNonceDocument(pathname:string){
 return /^\/share\/[^/]+$/.test(pathname);
}

/** Classify the rendered document, not the original request path. The anonymous
 * root is rewritten to /welcome; authenticated root remains private. */
export function nonceDocumentPrivacy(target:string){
 const shared=isSharedNonceDocument(target);
 return {noIndex:target==="/login"||target==="/reset-password"||isPrivateNonceDocument(target)||shared,noReferrer:shared};
}

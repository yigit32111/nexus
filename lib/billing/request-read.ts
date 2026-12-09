/** Deduplicate one immutable configuration read within a single request only.
 * The caller must create a fresh closure per request. A rejection is shared and
 * never converted into a successful permission decision.
 */
export function oncePerRequest<T>(read:()=>Promise<T>):()=>Promise<T>{
 let result:Promise<T>|undefined;
 return ()=>result??=Promise.resolve().then(read);
}

/** Account-specific status and catalog responses must never be shared or cached. */
export function accountJson(body:unknown,status=200){
 return Response.json(body,{status,headers:{"Cache-Control":"private, no-store","Cross-Origin-Resource-Policy":"same-origin"}});
}

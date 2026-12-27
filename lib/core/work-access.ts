export function workAllowed(id:string,plan:{accountId:string;plan:string}|null){
 return Boolean(id&&plan?.accountId===id&&plan.plan==="pro");
}
export function needsWork(value:unknown){
 if(!value||typeof value!=="object")return false;
 const body=value as Record<string,unknown>;
 const prefs=body.preferences as Record<string,unknown>|undefined;
 return prefs?.workspaceArea==="work"||prefs?.codeExecution===true||prefs?.webSearch===true||
   prefs?.webAccess===true||body.comparison===true||Boolean(body.projectId)||
   (Array.isArray(body.attachments)&&body.attachments.length>0);
}

import {notFound} from "next/navigation";
import {getCoreAdmin,isCoreOwnerId} from "../../lib/core/permissions";
import {hasOwnerChatAccess} from "../../lib/core/budget";
import {previewConfig} from "../../lib/providers/nexus-4b-preview";
import Preview from "./preview";
export const dynamic="force-dynamic";
export default async function Nexus4bPage(){
 const user=await getCoreAdmin().catch(()=>null);
 if(!user||!isCoreOwnerId(user.id)||!await hasOwnerChatAccess(user.id).catch(()=>false))notFound();
 const config=previewConfig(process.env);
 return <Preview enabled={!!config} local={config?.kind==="local"}/>;
}

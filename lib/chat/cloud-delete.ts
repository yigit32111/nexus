import type {SupabaseClient} from "@supabase/supabase-js";
type DeleteScope={kind:"single";id:string}|{kind:"all"};

/** A rejected transport or malformed scope is never acknowledged as a successful deletion. */
export async function deleteCloudChats(client:SupabaseClient,accountId:string,scope:DeleteScope):Promise<boolean>{
 if(!accountId||!scope||(scope.kind!=="all"&&scope.kind!=="single")||(scope.kind==="single"&&!scope.id))return false;
 try{
  let query=client.from("nexus_chats").delete().eq("user_id",accountId);
  if(scope.kind==="single")query=query.eq("id",scope.id);
  const result=await query;
  return Boolean(result&&result.error===null);
 }catch{return false;}
}

/** Independent metadata requests can overlap. Mandatory account cooldowns
 * must settle before routing; advisory telemetry cannot override a cooldown.
 * No inference or reservation occurs here. */
export async function prepareRoutingCatalog<T>(args:{
 automatic:boolean;
 blocked:()=>boolean;
 refreshCooldowns:()=>Promise<unknown>;
 loadCatalog:()=>Promise<T>;
 refreshAdvisory:()=>Promise<unknown>;
}):Promise<T>{
 if(!args.automatic)return args.loadCatalog();
 // Known local holds are monotonic; do not start unnecessary catalog work.
 if(args.blocked())throw Error("CORE_COOLDOWN");
 // Attach handlers immediately so a failed catalog lookup cannot become an
 // unhandled rejection while the required cooldown refresh is pending.
 const catalog=Promise.resolve().then(args.loadCatalog).then(value=>({ok:true as const,value}),error=>({ok:false as const,error}));
 const advisory=Promise.resolve().then(args.refreshAdvisory).catch(()=>{});
 await args.refreshCooldowns();
 if(args.blocked())throw Error("CORE_COOLDOWN");
 const [result]=await Promise.all([catalog,advisory]);
 // A concurrent request can publish a new account hold during metadata I/O.
 if(args.blocked())throw Error("CORE_COOLDOWN");
 if(!result.ok)throw result.error;
 return result.value;
}

// Only these fixed operations are allowed on the routing namespace. Use Redis
// time so independent application clocks cannot shorten another node's block.
export const readAutoHealth=`
local t=redis.call('TIME')
local now=t[1]*1000+math.floor(t[2]/1000)
redis.call('ZREMRANGEBYSCORE',KEYS[1],'-inf',now)
if redis.call('ZCARD',KEYS[1])>256 then return '[["account",1000]]' end
local rows=redis.call('ZRANGE',KEYS[1],0,-1,'WITHSCORES')
local out={}
for i=1,#rows,2 do out[#out+1]={rows[i],tonumber(rows[i+1])-now} end
return cjson.encode(out)`;
export const writeAutoHealth=`
local t=redis.call('TIME')
local now=t[1]*1000+math.floor(t[2]/1000)
local delay=tonumber(ARGV[2])
if ARGV[3]=='failure' then
 local n=redis.call('INCR',KEYS[2])
 redis.call('PEXPIRE',KEYS[2],3600000)
 delay=math.max(delay,15000*2^math.min(n-1,6))
end
local untilMs=math.max(now+delay,tonumber(redis.call('ZSCORE',KEYS[1],ARGV[1])) or 0)
redis.call('ZADD',KEYS[1],untilMs,ARGV[1])
redis.call('PEXPIRE',KEYS[1],3600000)
return tostring(untilMs-now)`;
export function validHealthMember(member:unknown):member is string{
 return typeof member==="string"&&(member==="account"||member.length<=190&&/^(?:model|planner|cost):[a-z0-9._-]+\/[a-z0-9._:-]+$/i.test(member));
}
export function allowedAutoHealthCommand(args:string[]){
 const key=args[3];
 if(args[0]!=="EVAL"||!/^nexus:auto-health:v1:\{[a-f0-9]{64}\}$/.test(key??""))return false;
 if(args[1]===readAutoHealth)return args.length===4&&args[2]==="1";
 const member=args[5],ms=Number(args[6]);
 return args[1]===writeAutoHealth&&args.length===8&&args[2]==="2"&&validHealthMember(member)&&args[4]===key+":"+member&&Number.isSafeInteger(ms)&&ms>=1&&ms<=3600000&&(args[7]==="failure"||args[7]==="hold");
}

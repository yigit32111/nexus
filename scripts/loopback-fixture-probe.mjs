import {connect} from "node:net";
import {request} from "node:http";

const hostname="127.0.0.1";
const port=3001;
const timeoutMs=1000;

// Fail closed: only an explicit refusal proves the port is unoccupied.
export function fixturePortOccupied(){
 return new Promise(resolve=>{
  const socket=connect({host:hostname,port});
  let settled=false;
  const finish=occupied=>{
   if(settled)return;
   settled=true;clearTimeout(timer);socket.destroy();resolve(occupied);
  };
  const timer=setTimeout(()=>finish(true),timeoutMs);
  socket.once("connect",()=>finish(true));
  socket.once("error",error=>finish(error.code!=="ECONNREFUSED"));
 });
}

// No credentials, redirects, external destinations or response body buffering.
export function fixtureReady(){
 return new Promise(resolve=>{
  let settled=false;
  const finish=ready=>{if(settled)return;settled=true;clearTimeout(timer);resolve(ready);};
  const req=request({hostname,port,path:"/login",method:"GET",agent:false},res=>{
   const ready=(res.statusCode??0)>=200&&(res.statusCode??0)<300;
   res.destroy();finish(ready);
  });
  const timer=setTimeout(()=>{finish(false);req.destroy();},timeoutMs);
  req.once("error",()=>finish(false));
  req.end();
 });
}

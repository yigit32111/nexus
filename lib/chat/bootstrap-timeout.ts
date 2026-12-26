// getUser may be waiting for an auth lock and does not accept an AbortSignal.
export function boundedRead<T>(read:PromiseLike<T>,signal:AbortSignal):Promise<T>{
  return new Promise((resolve,reject)=>{
    const stop=()=>reject(signal.reason);
    if(signal.aborted){stop();return;}
    signal.addEventListener("abort",stop,{once:true});
    Promise.resolve(read).then(resolve,reject).finally(()=>signal.removeEventListener("abort",stop));
  });
}

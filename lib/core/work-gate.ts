/** Reject excess work before allocating parser state. Never queue unbounded file buffers. */
export class WorkCapacityError extends Error{
 constructor(){super("Document processing capacity reached");this.name="WorkCapacityError";}
}
export class WorkGate{
 private active=0;
 private readonly capacity:number;
 constructor(capacity:number){
  if(!Number.isSafeInteger(capacity)||capacity<1)throw new RangeError("Invalid capacity");
  this.capacity=capacity;
 }
 async run<T>(work:()=>PromiseLike<T>|T):Promise<T>{
  if(this.active>=this.capacity)throw new WorkCapacityError();
  this.active++;
  try{return await work();}
  finally{this.active--;}
 }
}

function bounded(n:number,min:number,max:number){if(!Number.isFinite(n)||n<min||n>max)throw Error("range");return n}
export function waveModel(amplitude:number,frequency:number,speed:number,time:number){
 bounded(amplitude,0.1,3);bounded(frequency,0.25,3);bounded(speed,1,6);bounded(time,0,10);
 const wavelength=speed/frequency,period=1/frequency;
 const points=Array.from({length:241},(_,i)=>{const x=i/24;return {x,y:amplitude*Math.sin(2*Math.PI*(x/wavelength-frequency*time))}});
 return {wavelength,period,points};
}
export type Genotype="AA"|"Aa"|"aa";
export function inheritanceModel(first:Genotype,second:Genotype){
 const valid=["AA","Aa","aa"];
 if(!valid.includes(first)||!valid.includes(second))throw Error("genotype");
 const cells=Array.from(first).flatMap(a=>Array.from(second).map(b=>[a,b].sort().join("") as Genotype));
 const counts={AA:0,Aa:0,aa:0};for(const cell of cells)counts[cell]++;
 return {cells,counts,dominant:(counts.AA+counts.Aa)/4,recessive:counts.aa/4};
}
export function diffusionModel(initial:number,rate:number,steps:number){
 bounded(initial,0,100);bounded(rate,0,0.5);bounded(steps,0,40);
 if(!Number.isInteger(steps))throw Error("steps");
 let left=initial,right=100-initial;
 const points=[{step:0,left,right}];
 for(let i=1;i<=steps;i++){const transfer=(left-right)*rate;left-=transfer;right+=transfer;points.push({step:i,left,right})}
 return {left,right,points};
}

/** Ideal, virtual series circuit for classroom calculations only. */
export function circuitModel(voltage:number,r1:number,r2:number){
 bounded(voltage,0,9);bounded(r1,100,1000);bounded(r2,100,1000);
 const resistance=r1+r2,current=voltage/resistance;
 return {resistance,current,drop1:current*r1,drop2:current*r2};
}
/** Snell's law with total internal reflection when the transmitted ray is impossible. */
export function refractionModel(n1:number,n2:number,angle:number){
 bounded(n1,1,2);bounded(n2,1,2);bounded(angle,0,89);
 const ratio=n1/n2*Math.sin(angle*Math.PI/180);
 const critical=n1>n2?Math.asin(n2/n1)*180/Math.PI:null;
 if(ratio>1+1e-12)return {transmitted:null,critical,totalInternalReflection:true};
 return {transmitted:Math.asin(Math.min(1,ratio))*180/Math.PI,critical,totalInternalReflection:false};
}

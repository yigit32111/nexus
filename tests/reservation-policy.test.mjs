import test from "node:test";
import assert from "node:assert/strict";
import {reservationMode,reserveCompletion} from "../lib/chat/reservation-policy.ts";
const base={ownerChat:false,giftChoice:false,paidChoice:false,complimentary:false,freeSearchReserved:false,retry:false};
test("reservation policy selects one authorized path",()=>{
 assert.equal(reservationMode(base),"free");
 assert.equal(reservationMode({...base,paidChoice:true}),"wallet");
 assert.equal(reservationMode({...base,paidChoice:true,complimentary:true}),"complimentary");
 assert.equal(reservationMode({...base,paidChoice:true,giftChoice:true}),"gift");
 assert.equal(reservationMode({...base,paidChoice:true,giftChoice:true,ownerChat:true}),"owner");
 assert.equal(reservationMode({...base,ownerChat:true}),"owner");
});
test("pre-reserved free searches do not skip paid or retry reservations",()=>{
 assert.equal(reservationMode({...base,freeSearchReserved:true}),"pre_reserved");
 assert.equal(reservationMode({...base,freeSearchReserved:true,retry:true}),"free");
 assert.equal(reservationMode({...base,freeSearchReserved:true,paidChoice:true}),"wallet");
});
test("reservation denial never falls through to another billing path",async()=>{
 const calls=[];
 const callback=mode=>async()=>{calls.push(mode);return false;};
 const callbacks=Object.fromEntries(["owner","gift","wallet","complimentary","free"].map(m=>[m,callback(m)]));
 assert.equal(await reserveCompletion({...base,paidChoice:true},callbacks),false);
 assert.deepEqual(calls,["wallet"]);
 assert.equal(await reserveCompletion({...base,freeSearchReserved:true},callbacks),true);
 assert.deepEqual(calls,["wallet"]);
});
test("reservation errors propagate without attempting a different account",async()=>{
 const forbidden=async()=>{throw Error("unexpected fallback");};
 await assert.rejects(reserveCompletion({...base,paidChoice:true},{owner:forbidden,gift:forbidden,wallet:async()=>{throw Error("quota unavailable");},complimentary:forbidden,free:forbidden}),/quota unavailable/);
});

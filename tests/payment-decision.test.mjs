import test from "node:test";
import assert from "node:assert/strict";
import {paymentDecision} from "../lib/billing/payment-decision.ts";
const paid={currency:"TRY",total:24900,status:"paid",refunded:false,refunded_amount:0};
test("payment decisions grant only verified eligible paid amounts",()=>{
 assert.deepEqual(paymentDecision("pro","subscription_payment_success",paid),{action:"grant",allowance:2000000,fullRefund:false});
 assert.equal(paymentDecision("pro","subscription_payment_success",{...paid,total:24899}).action,"ignore");
 assert.equal(paymentDecision("pro","subscription_payment_success",{...paid,currency:"USD"}).action,"ignore");
 assert.equal(paymentDecision("pro","subscription_payment_success",{...paid,status:"pending"}).action,"ignore");
});
test("cumulative partial and full refunds reduce allowance using integer arithmetic",()=>{
 assert.deepEqual(paymentDecision("pro","subscription_payment_refunded",{...paid,status:"partial_refund",refunded_amount:12450}),{action:"grant",allowance:1000000,fullRefund:false});
 assert.deepEqual(paymentDecision("pro","subscription_payment_refunded",{...paid,status:"refunded",refunded:true,refunded_amount:24900}),{action:"grant",allowance:0,fullRefund:true});
 assert.deepEqual(paymentDecision("pro","subscription_payment_refunded",{...paid,refunded:true}),{action:"grant",allowance:0,fullRefund:true});
 assert.deepEqual(paymentDecision("pro","subscription_payment_success",{...paid,refunded_amount:1}),{action:"grant",allowance:1999919,fullRefund:false});
 assert.equal(paymentDecision("extra","order_refunded",{...paid,total:14900,status:"partial_refund",refunded_amount:7450}).allowance,750000);
});
test("malformed or ambiguous refund notifications never create new credit",()=>{
 for(const amount of [-1,24901,0.5,"10",NaN,Infinity])assert.equal(paymentDecision("pro","subscription_payment_refunded",{...paid,refunded_amount:amount}).action,"retry");
 assert.equal(paymentDecision("pro","subscription_payment_refunded",paid).action,"retry");
 assert.equal(paymentDecision("pro","subscription_payment_success",null).action,"retry");
});

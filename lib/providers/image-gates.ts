import {FixedWindowRateGate} from "../core/fixed-window-rate-gate";
import {WorkGate} from "../core/work-gate";
const runtime=globalThis as typeof globalThis&{__nexusImageGatesV1?:{rate:FixedWindowRateGate;work:WorkGate}};
export const imageGates=runtime.__nexusImageGatesV1??={rate:new FixedWindowRateGate(2,60000,100),work:new WorkGate(1)};

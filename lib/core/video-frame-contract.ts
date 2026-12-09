export const VIDEO_MAX_BYTES=32*1024*1024;
export const VIDEO_MAX_DURATION_MS=60000;
export const VIDEO_FRAME_COUNT=6;
export type VideoFrames={durationMs:number;timesMs:number[]};
export function videoSampleTimes(durationMs:number):number[]{
 if(!Number.isSafeInteger(durationMs)||durationMs<1000||durationMs>VIDEO_MAX_DURATION_MS)return [];
 return Array.from({length:VIDEO_FRAME_COUNT},(_,i)=>Math.floor(durationMs*(i+.5)/VIDEO_FRAME_COUNT));
}
export function parseVideoFrames(value:unknown):VideoFrames|null{
 if(!value||typeof value!=="object"||Array.isArray(value))return null;
 const v=value as Partial<VideoFrames>;
 if(Object.keys(v).length!==2||typeof v.durationMs!=="number"||!Array.isArray(v.timesMs))return null;
 const expected=videoSampleTimes(v.durationMs);
 if(!expected.length||v.timesMs.length!==expected.length||!expected.every((t,i)=>t===v.timesMs![i]))return null;
 return {durationMs:v.durationMs,timesMs:expected};
}

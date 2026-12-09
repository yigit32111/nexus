/** Normal chat may accept images as input, but must produce text only.
 * Reject dedicated generation/transcription models even if a catalog advertises text transcripts.
 */
export function supportsTextChat(id:unknown,architecture:unknown):boolean{
 if(typeof id!=="string"||!architecture||typeof architecture!=="object")return false;
 const a=architecture as {input_modalities?:unknown;output_modalities?:unknown};
 if(!Array.isArray(a.input_modalities)||!a.input_modalities.includes("text")||!Array.isArray(a.output_modalities)||a.output_modalities.length!==1||a.output_modalities[0]!=="text")return false;
 return !/(?:^|[\/._-])(?:lyria|whisper|tts|stt|musicgen|suno|udio|imagen|veo|sora|embedding|embeddings|rerank|reranker|transcribe|transcription)(?:$|[\/._:-])/i.test(id);
}

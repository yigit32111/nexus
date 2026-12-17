/** Helpers for already alphabet-validated Base64 (standard alphabet, optional
 * trailing padding). Do not use these as a replacement for input validation. */
const alphabet="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
export function decodedBase64Length(encoded:string):number{
 const padding=encoded.endsWith("==")?2:encoded.endsWith("=")?1:0;
 return Math.floor((encoded.length-padding)*3/4);
}
/** The decoded byte length and unused padding bits determine whether re-encoding
 * would reproduce the exact input. Noncanonical data keeps the previous
 * Buffer.toString("base64") normalization path. */
export function isCanonicalBase64(encoded:string,decodedBytes:number):boolean{
 if(decodedBytes<=0||encoded.length!==Math.ceil(decodedBytes/3)*4)return false;
 const remainder=decodedBytes%3;
 if(remainder===0)return !encoded.endsWith("=");
 if(remainder===1)return encoded.endsWith("==")&&(alphabet.indexOf(encoded[encoded.length-3])&15)===0;
 return encoded.endsWith("=")&&!encoded.endsWith("==")&&(alphabet.indexOf(encoded[encoded.length-2])&3)===0;
}

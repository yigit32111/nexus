type ClipboardWriter={writeText:(text:string)=>Promise<void>};
/** Report actual completion; do not pretend a denied clipboard write succeeded. */
export async function copyMessageText(text:string,clipboard:ClipboardWriter|undefined):Promise<boolean>{
 if(typeof text!=="string"||!text.trim()||!clipboard||typeof clipboard.writeText!=="function")return false;
 try{await clipboard.writeText(text);return true;}catch{return false;}
}

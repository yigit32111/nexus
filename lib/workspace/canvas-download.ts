const extensions:Readonly<Record<string,string>>=Object.freeze({
 javascript:"js",typescript:"ts",js:"js",ts:"ts",jsx:"jsx",tsx:"tsx",python:"py",py:"py",markdown:"md",md:"md",
 html:"html",css:"css",json:"json",sql:"sql",svg:"svg",xml:"xml",text:"txt",txt:"txt",csv:"csv",yaml:"yaml",yml:"yml",
 java:"java",rust:"rs",go:"go",cpp:"cpp",c:"c",csharp:"cs",shell:"sh",bash:"sh"
});
const supported=new Set(Object.values(extensions));
export function canvasDownloadName(title:string,language:string){
 const lang=language.trim().toLowerCase();
 const fallback=Object.hasOwn(extensions,lang)?extensions[lang]:"txt";
 // Keep human-readable titles; strip path separators, controls, directional overrides,
 // and filesystem-reserved characters without changing document content.
 let clean=title.normalize("NFC").replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069<>:"/\\|?*]/gu,"_").trim().replace(/^[. ]+|[. ]+$/gu,"");
 const match=clean.match(/\.([a-z0-9]{1,8})$/i);
 const ext=match&&supported.has(match[1].toLowerCase())?match[1].toLowerCase():fallback;
 if(match&&supported.has(match[1].toLowerCase()))clean=clean.slice(0,-match[0].length);
 let stem=Array.from(clean).slice(0,80).join("").replace(/[. ]+$/gu,"")||"nexus-canvas";
 if(/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(stem))stem="_"+stem;
 return stem+"."+ext;
}

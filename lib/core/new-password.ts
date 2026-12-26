// HIBP range protocol, not a password storage algorithm. Never query while typing.
// The server sees only a five-character prefix. Compare the suffix locally.
export async function checkNewPassword(password:string,read:typeof fetch=fetch){
 if(password.length<8)throw Error("Yeni şifre en az 8 karakter olmalı.");
 let exposed=false;
 try{
  const bytes=await crypto.subtle.digest("SHA-1",new TextEncoder().encode(password));
  const hash=Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,"0")).join("").toUpperCase();
  const response=await read("https://api.pwnedpasswords.com/range/"+hash.slice(0,5),{
   headers:{"Add-Padding":"true"},credentials:"omit",referrerPolicy:"no-referrer",
   redirect:"error",cache:"no-store",signal:AbortSignal.timeout(8000),
  });
  if(response.status!==200)throw Error();
  const rows=(await response.text()).trim().split(/\r?\n/);
  if(rows.length<800||!rows.every(row=>/^[A-F0-9]{35}:\d+$/i.test(row)))throw Error();
  exposed=rows.some(row=>row.slice(0,35).toUpperCase()===hash.slice(5)&&Number(row.slice(36))>0);
 }catch{
  throw Error("Şifre güvenliği doğrulanamadı. Lütfen tekrar dene.");
 }
 if(exposed)throw Error("Bu şifre daha önce bir veri sızıntısında görüldü. Farklı bir şifre seç.");
}

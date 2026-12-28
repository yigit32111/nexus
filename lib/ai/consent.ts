export type Consent="history"|"latest"|"new"|"cancel";
export function chooseContext(recipient:string,en:boolean):Promise<Consent>{
 return new Promise(resolve=>{
  const dialog=document.createElement("dialog");
  dialog.className="personal-consent";
  dialog.setAttribute("aria-label",recipient);
  const title=document.createElement("h2");
  title.textContent=en?"Share with "+recipient:recipient+" ile paylaş";
  const note=document.createElement("p");
  note.textContent=en?"Only visible conversation text will be sent. No attachments or private memory. Personal models are billed by your provider.":"Yalnızca görünür sohbet metni gönderilir. Ekler ve özel hafıza aktarılmaz. Kişisel modelleri sağlayıcın ücretlendirir.";
  dialog.append(title,note);
  const options:Record<Consent,string>=en?
   {latest:"Only this message",history:"Include conversation text",new:"Start a new chat",cancel:"Cancel"}:
   {latest:"Geçmiş bağlamı göndermeden devam et",history:"Uygun sohbet bağlamıyla devam et",new:"Yeni sohbet başlat",cancel:"İptal et"};
  for(const choice of Object.keys(options) as Consent[]){
   const button=document.createElement("button");
   button.type="button";button.textContent=options[choice];
   button.onclick=()=>dialog.close(choice);
   dialog.append(button);
  }
  dialog.onclose=()=>{dialog.remove();resolve((dialog.returnValue||"cancel") as Consent);};
  document.body.append(dialog);
  dialog.showModal();
 });
}

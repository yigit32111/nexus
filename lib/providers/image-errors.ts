/** Public error codes; never expose upstream bodies, prompts or keys. */
export function imageProviderError(status:number){
 if(status===402)return "provider_credit";
 if(status===429)return "provider_rate_limited";
 if(status===400)return "provider_rejected";
 if(status===504)return "provider_timeout";
 return "provider_unavailable";
}
export function imageErrorMessage(code:unknown,status:number){
 switch(code){
  case "openai_quota":return "OpenAI API kullanım kotası veya kredisi yetersiz.";
  case "openai_key_invalid":return "OpenAI sunucu anahtarı doğrulanamadı.";
  case "openai_access_denied":return "OpenAI proje veya araç erişimine izin vermedi.";
  case "openai_model_access":return "OpenAI görsel modeline erişilemiyor.";
  case "openai_rate_limit":return "OpenAI istek sınırına ulaşıldı.";
  case "budget_unavailable":return "NEXUS günlük görsel kotası veya bütçesi yetersiz.";
  case "provider_credit":return "Görsel sağlayıcısının bakiyesi veya kullanım bütçesi yetersiz.";
  case "rate_limited":return "NEXUS görsel istek sınırı doldu. Bir dakika sonra tekrar deneyebilirsin.";
  case "provider_rate_limited":return "Görsel sağlayıcısının kullanım sınırına ulaşıldı. Daha sonra tekrar dene.";
  case "provider_rejected":return "Görsel isteği sağlayıcı tarafından reddedildi.";
  case "provider_timeout":return "Görsel sağlayıcısı zamanında yanıt vermedi.";
  case "provider_unavailable":return "Görsel sağlayıcısı geçerli bir sonuç döndürmedi.";
  case "invalid_response":return "Sağlayıcıdan gelen görsel biçimi doğrulanamadı.";
  case "busy":return "Başka bir görsel işlemi devam ediyor.";
  case "disabled":return "Görsel üretimi şu anda etkin değil.";
  case "account_changed":return "Etkin hesap değişti. Sohbeti yeniden aç; bu istek işlenmedi.";
  case "invalid_request":return "Görsel isteği geçersiz.";
  case "unauthorized":case "invalid_origin":return "Görsel üretimine erişim iznin yok.";
  case "cancelled":return "Görsel isteği iptal edildi.";
 }
 if(status===429)return "Görsel istek sınırına ulaşıldı.";
 if(status===401||status===403)return "Görsel üretimine erişim iznin yok.";
 return "Görsel oluşturulamadı. Tekrar deneyebilirsin.";
}
export function imageException(error:unknown,aborted:boolean):{code:string;status:number}{
 if(aborted)return {code:"cancelled",status:499};
 if(error instanceof Error&&error.name==="TimeoutError")return {code:"provider_timeout",status:504};
 if(error instanceof SyntaxError||error instanceof Error&&["empty_response","response_limit"].includes(error.message))return {code:"invalid_response",status:502};
 return {code:"provider_unavailable",status:503};
}

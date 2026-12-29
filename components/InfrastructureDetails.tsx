import { useInterfaceLanguage } from "./InterfaceLanguage";

export function InfrastructureDetails() {
  const { t } = useInterfaceLanguage();
  return (
    <details className="preference-fold">
      <summary>{t("Altyapı durumları")}</summary>
      <p className="settings-description">{t("Sistem bu bileşenleri isteğe göre yönetir. Durum göstergeleri yapılandırmayı anlatır; canlı sağlayıcı sağlık testi değildir.")}</p>
      <div role="group" aria-label={t("Altyapı durumları")} style={{display:"grid",gap:10}}>
        {[
          ["Karar motoru","Niyet ve karmaşıklık analizi"],
          ["Model yönlendirme","Yetenek, bağlam, fiyat ve ölçülen performans"],
          ["Hata toleransı","Ücretsiz alternatif ve geçici bekleme"],
          ["Web araştırması","Kaynak çeşitliliği ve en fazla iki arama"],
          ["Bağlam optimizasyonu","İlgili kaynakları ve sohbet bağlamını seçer"],
          ["Arama önbelleği","Hesaba özel, kısa süreli"],
          ["Yanıt önbelleği","Yalnızca uygun, hafızasız ücretsiz istekler"],
          ["Bilgi bankası","İlgili belge parçalarının sıralanması"],
          ["Kredi koruması","Ücretli modele otomatik geçiş yok"],
          ["Yanıt analitiği","Token, maliyet, süre ve araştırma göstergeleri"],
        ].map(([name,detail])=><div key={name} style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:12,padding:"10px 0",borderBottom:"1px solid var(--border, #333)"}}><div style={{minWidth:0}}><b style={{fontSize:14}}>{t(name)}</b><div className="settings-description" style={{margin:0,fontSize:12}}>{t(detail)}</div></div><span style={{fontSize:12,whiteSpace:"nowrap",color:"inherit",opacity:.8}}>{t("Otomatik")}</span></div>)}
      </div>
    </details>
  );
}

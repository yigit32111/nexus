import {ASSISTANT_NAME} from "../lib/core/app-version";
import {releaseConfiguration,RELEASE_ACCEPTANCE} from "../lib/core/release-configuration";
const labels={disabled:"Kapalı",limited:"Sınırlı yapılandırma",enabled:"Etkin yapılandırma",incomplete:"Eksik yapılandırma"};
/** Server-rendered only on the verified owner admin page; no raw environment values. */
export function ReleaseReadiness(){
 const rows=releaseConfiguration(process.env);
 return <section id="release-readiness" className="n51-section"><div className="n51-card" style={{display:"grid",gap:12}}>
  <h2>{ASSISTANT_NAME} · Yayın hazırlığı</h2>
  <p>Bu panel yalnızca yapılandırma durumunu gösterir. Bağlantı, gerçek oturum kabulü veya Stable onayı değildir.</p>
  <div className="n51-grid">{rows.map(row=><div key={row.id}><strong>{row.label}</strong><p>{labels[row.state]}</p></div>)}</div>
  <h3>Stable öncesi doğrulama listesi</h3>
  <ul>{RELEASE_ACCEPTANCE.map(item=><li key={item}>{item}</li>)}</ul>
  <p>Bu liste otomatik olarak tamamlanmış sayılmaz. Gerçek test kanıtlarını yayın raporunda kaydet; mevcut kullanıcı kayıtlarını test için değiştirme.</p>
 </div></section>;
}

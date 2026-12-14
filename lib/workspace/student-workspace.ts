import { educationStarterCopy } from "./education-starters.ts";

export type WorkspaceArea = "chat" | "work";
export type StarterAction = "draft" | "file" | "image";
type Copy = {title:string;description:string;prompt:string};
type Starter = Copy & {id:string;action:StarterAction};

const chat = [
 {id:"conversation",tr:{title:"Biraz sohbet edelim",description:"Günlük hayat ve merak ettiklerin",prompt:"Bugün biraz sohbet edelim. Bana açık uçlu bir soru sor."},en:{title:"Let's talk",description:"Everyday conversation and curiosity",prompt:"Let's chat. Ask me an open-ended question."}},
 {id:"ideas",tr:{title:"Birlikte düşünelim",description:"Fikirleri ve seçenekleri keşfet",prompt:"Aklımdaki bir fikri seninle tartışmak istiyorum. Önce fikrimi sor."},en:{title:"Think together",description:"Explore ideas and alternatives",prompt:"I'd like to discuss an idea with you. Ask me about it first."}},
 {id:"language-chat",tr:{title:"Dil pratiği yap",description:"Doğal bir konuşma başlat",prompt:"Bir yabancı dilde günlük konuşma pratiği yapalım. Önce dili ve seviyemi sor; hatalarımı nazikçe açıkla."},en:{title:"Language conversation",description:"Practice natural dialogue",prompt:"Let's practice everyday conversation in another language. Ask which language and level first, and explain mistakes gently."}},
] as const;

const study = [
 {id:"pdf",action:"file",tr:{title:"PDF ve ders notu oku",description:"Belgeyi yükle, kaynaklara dayalı açıklama al",prompt:"Eklediğim ders belgesini incele. Ana konuları ve önemli kavramları çıkar, mümkünse sayfaları belirt. Yalnızca belgeye dayan; okunamayan kısımları veya eksikleri belirt."},en:{title:"Read PDF & notes",description:"Upload a document for grounded explanations",prompt:"Read the attached study document. Identify main topics and key concepts, citing pages when available. Ground answers in the document and disclose unreadable or missing parts."}},
 {id:"quiz",action:"draft",tr:{title:"Sınav provası",description:"Seviyene uygun sorular ve geri bildirim",prompt:"Sınav çalışması yapalım. Önce konu, seviyem ve soru türünü sor. Soruları tek tek ver, cevabımı bekle ve yanlışlarımı açıkla. Puanı yalnızca gerçek cevaplarıma göre hesapla."},en:{title:"Practice test",description:"Level-appropriate questions and feedback",prompt:"Help me prepare for a test. Ask for topic, level and question type. Give one question at a time, wait for my answer, and explain mistakes. Score only my actual answers."}},
 {id:"flashcards",action:"draft",tr:{title:"Bilgi kartları",description:"Kavramları soru-cevap kartlarına dönüştür",prompt:"Çalışacağım konuyu veya notlarımı sor. Bilgi kartlarını soru ve kısa cevap şeklinde hazırla. Sonra cevapları gizleyerek beni tek tek sına."},en:{title:"Flashcards",description:"Turn concepts into question-answer cards",prompt:"Ask for my topic or notes. Prepare flashcards with a question and short answer. Then quiz me one at a time without revealing answers first."}},
 {id:"math",action:"draft",tr:{title:"Matematik koçu",description:"İpuçlarıyla çözüm yolunu öğren",prompt:"Matematik sorumu ve kendi denememi iste. Önce ipuçlarıyla ilerle, her adımı neden yaptığımızı açıkla ve benzer bir alıştırma öner."},en:{title:"Math coach",description:"Learn solution strategies with hints",prompt:"Ask for my math problem and my attempt. Start with hints, explain why each step works, and suggest a similar exercise."}},
 {id:"plan",action:"draft",tr:{title:"Çalışma planı",description:"Hedeflerini ve zamanını düzenle",prompt:"Derslerimi, sınav tarihlerimi ve uygun çalışma zamanımı sor. Molaları da içeren gerçekçi ve esnek bir haftalık çalışma planı oluştur."},en:{title:"Study planner",description:"Organize goals and available time",prompt:"Ask about my subjects, exam dates and available time. Create a realistic, flexible weekly study plan including breaks."}},
 {id:"presentation",action:"draft",tr:{title:"Sunum ve proje raporu",description:"Taslak, kaynakça ve sunum planı hazırla",prompt:"Proje konumu, teslim ölçütlerimi ve kendi araştırmamı sor. Sunum veya rapor için bir taslak oluştur; kaynakları ve doğrulanması gereken iddiaları belirt."},en:{title:"Presentation & report",description:"Prepare outlines, citations and slides",prompt:"Ask for my project topic, submission criteria and own research. Draft a presentation or report outline and identify sources and claims to verify."}},
 {id:"image",action:"image",tr:{title:"Eğitsel görsel üret",description:"Şema, poster ve kavram görselleri",prompt:"Eğitim amaçlı bir görsel oluştur: "},en:{title:"Create learning visuals",description:"Diagrams, posters and concept illustrations",prompt:"Create an educational image: "}},
] as const;

export function areaStarters(area:WorkspaceArea,language:string,imageEnabled:boolean):Starter[]{
 const locale=language==="en"?"en":"tr";
 if(area==="chat")return chat.map(({id,...copy})=>({id,action:"draft",...copy[locale]}));
 return [...study.filter(item=>item.action!=="image"||imageEnabled).map(({id,action,...copy})=>({id,action,...copy[locale]})),...educationStarterCopy(locale).map(item=>({...item,action:"draft" as const}))];
}

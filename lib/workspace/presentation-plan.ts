export type PresentationSlide={title:string;bullets:string[]};
export const PRESENTATION_MAX_SLIDES=15;
export function parsePresentation(text:string):PresentationSlide[]|null{
 if(typeof text!=="string"||!text.trim()||text.length>18000||text.includes("\0"))return null;
 const slides:PresentationSlide[]=[];
 for(const raw of text.split(/\r?\n/)){
  const line=raw.trim();if(!line)continue;
  const h=line.match(/^##\s+(.+)$/);
  if(h){const title=h[1].trim();if(!title||title.length>80||slides.length>=PRESENTATION_MAX_SLIDES)return null;slides.push({title,bullets:[]});continue;}
  const b=line.match(/^[-*]\s+(.+)$/);const slide=slides.at(-1);
  if(!b||!slide||slide.bullets.length>=5||b[1].trim().length>180||!b[1].trim())return null;
  slide.bullets.push(b[1].trim());
 }
 return slides.length&&slides.every(s=>s.bullets.length)?slides:null;
}

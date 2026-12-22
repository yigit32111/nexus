import {CITATION_TEXT_LIMIT, citedStatements, quantityAnchors} from "./inline-web-citations.ts";
import {evidenceDates} from "./claim-evidence.ts";
import {validPublicationDay} from "./news-freshness.ts";
import {sanitizeWebSources} from "./web-source.ts";

export type CitationReview = {
  statement: string;
  ids: number[];
  unresolved: boolean;
  empty: number[];
  values: {label: string; foundIn: number[]}[];
  needsReview: boolean;
};

// This comparison uses the text already sent with the answer. A publication
// date, URL or a different document cannot supply evidence for this statement.
export function reviewCitations(text:string, sources:unknown) {
  const rows=sanitizeWebSources(sources);
  const excerpts=rows.map(row=>{
    const excerpt=row.excerpt?.trim()??"";
    return {empty:!excerpt, amounts:quantityAnchors(excerpt), dates:evidenceDates(excerpt)};
  });
  const claims:CitationReview[]=[];
  let limited=text.length>CITATION_TEXT_LIMIT;
  for(const group of citedStatements(text,rows.length)){
    if(claims.length===64){limited=true;break;}
    const {ids,statement}=group;
    const values=[...quantityAnchors(statement)].map(([key,label])=>({
      label, foundIn:ids.filter(id=>excerpts[id-1].amounts.has(key)),
    }));
    for(const date of evidenceDates(statement)){
      if(values.length>=16)break;
      values.push({label:date,foundIn:ids.filter(id=>validPublicationDay(date)&&excerpts[id-1].dates.has(date))});
    }
    const empty=ids.filter(id=>excerpts[id-1].empty);
    const needsReview=group.unresolved || !statement || empty.length>0 || values.some(value=>!value.foundIn.length);
    claims.push({...group,empty,values,needsReview});
  }
  return {claims,limited};
}

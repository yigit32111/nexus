import type {CanvasDoc,CanvasVersion} from "../../types/nexus";
export const MAX_CANVAS_VERSIONS=20;
export const MAX_CANVAS_VERSION_BYTES=512*1024;
const bytes=(s:string)=>new TextEncoder().encode(s).byteLength;

export function initializeCanvasVersions(doc:CanvasDoc,id:string,now=Date.now()):CanvasDoc{
 return {...doc,versions:[{id,label:"v1",content:doc.content,createdAt:now}],activeVersionIndex:0};
}
export function canvasHasUnsavedChanges(doc:CanvasDoc):boolean{
 const active=doc.versions?.[doc.activeVersionIndex??doc.versions.length-1];
 return Boolean(active&&active.content!==doc.content);
}
export function saveCanvasVersion(doc:CanvasDoc,id:string,now=Date.now()):
 {status:"saved";doc:CanvasDoc;version:CanvasVersion}|{status:"unchanged"|"limit";doc:CanvasDoc}{
 const versions=doc.versions??[];
 if(versions.length&&!canvasHasUnsavedChanges(doc))return {status:"unchanged",doc};
 if(versions.length>=MAX_CANVAS_VERSIONS||versions.reduce((total,v)=>total+bytes(v.content),0)+bytes(doc.content)>MAX_CANVAS_VERSION_BYTES)return {status:"limit",doc};
 const version={id,label:"v"+(versions.length+1),content:doc.content,createdAt:now};
 return {status:"saved",doc:{...doc,versions:[...versions,version],activeVersionIndex:versions.length},version};
}
export function switchCanvasVersion(doc:CanvasDoc,index:number,discardUnsaved=false):CanvasDoc{
 if(!Number.isSafeInteger(index)||!doc.versions?.[index]||index===doc.activeVersionIndex)return doc;
 if(canvasHasUnsavedChanges(doc)&&!discardUnsaved)return doc;
 return {...doc,content:doc.versions[index].content,activeVersionIndex:index};
}

export function starterCanvas(id:string):CanvasDoc{
  return initializeCanvasVersions({
    title: "App.jsx",
    language: "jsx",
    content:
      "export default function App() {\n  const [count, setCount] = useState(0);\n  return (\n    <div className=\"p-8 text-center\">\n      <h1 className=\"text-2xl font-bold mb-4\">NEXUS Canvas 2.0</h1>\n      <button onClick={() => setCount(c => c + 1)} className=\"px-4 py-2 bg-blue-600 text-white rounded-lg\">\n        Tıklandı: {count}\n      </button>\n    </div>\n  );\n}",
  },id);
}

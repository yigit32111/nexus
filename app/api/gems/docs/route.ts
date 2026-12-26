import {WorkCapacityError} from "../../../../lib/core/work-gate";
import {validDocumentId} from "../../../../lib/core/document-id";
import { extractPdfText } from "../../../../lib/core/pdf-text";
import {readGemUpload} from "../../../../lib/core/gem-upload";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "../../../../utils/supabase/server";
import { chunkText, uid } from "../../../../lib/nexus-utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: "Yetkisiz erişim." }, { status: 401 });
    }

    const upload = await readGemUpload(req, user.id);
    if (!upload.ok) return NextResponse.json({error:upload.error},{status:upload.status});
    const {gemId, fileName, fileType, buffer}=upload;

    let fullText = "";
    if (fileType === "application/pdf") {
      try {
        fullText = await extractPdfText(buffer);
      } catch (error) {
        if(error instanceof WorkCapacityError)return NextResponse.json({error:"PDF işleme kapasitesi dolu. Biraz sonra tekrar dene."},{status:503,headers:{"Retry-After":"5"}});
        return NextResponse.json({ error: "PDF okunamadı." }, { status: 422 });
      }
    } else {
      fullText = buffer.toString("utf8");
    }

    const chunks = chunkText(fullText.slice(0,200000), 1000, 180);
    if (!chunks.length) {
      return NextResponse.json({ error: "Dosyadan okunabilir metin çıkarılamadı." }, { status: 422 });
    }

    const docGroupId = uid();
    const rows = chunks.map((content, idx) => ({
      id: `${docGroupId}_${idx}`,
      user_id: user.id,
      gem_id: gemId,
      file_name: fileName,
      chunk_index: idx,
      content,
    }));

    const { error: dbError } = await supabase.from("nexus_gem_docs").insert(rows);
    if (dbError) {
      console.error("NEXUS GEM DOC INSERT ERROR", dbError.code);
      return NextResponse.json(
        { error: "Veritabanı tablosu (nexus_gem_docs) bulunamadı. SQL migration dosyasını çalıştır." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      id: docGroupId,
      name: fileName,
      size: buffer.length,
      chunkCount: chunks.length,
    });
  } catch {
    console.error("NEXUS GEM DOC ERROR");
    return NextResponse.json({ error: "Doküman işlenirken hata oluştu." }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },error:authError,
    } = await supabase.auth.getUser();
    if (authError || !user) return NextResponse.json({ error: "Yetkisiz erişim." }, { status: 401 });

    const expected=req.headers.get("X-Nexus-Knowledge-Account");
    if(expected!==null && expected!==user.id)return NextResponse.json({error:"Hesap değişti."},{status:409});
    const { searchParams } = new URL(req.url);
    const docId = searchParams.get("docId");
    const gemId = searchParams.get("gemId");

    if (Boolean(docId) === Boolean(gemId)) return NextResponse.json({ error: "Tek bir belge veya Gem kimliği gerekli." }, { status: 400 });
    const site=req.headers.get("sec-fetch-site");
    if(site && site!=="same-origin" && site!=="none")return NextResponse.json({error:"Siteler arası istek reddedildi."},{status:403});
    if (docId) {
      if(!validDocumentId(docId))return NextResponse.json({error:"Geçersiz belge kimliği."},{status:400});
      const {error}=await supabase
        .from("nexus_gem_docs")
        .delete()
        .eq("user_id", user.id)
        .like("id", `${docId}\\_%`);
      if(error)return NextResponse.json({error:"Belge silinemedi."},{status:500});
    } else if (gemId) {
      if(!/^[A-Za-z0-9-]{1,100}$/.test(gemId))return NextResponse.json({error:"Geçersiz Gem kimliği."},{status:400});
      const {error}=await supabase
        .from("nexus_gem_docs")
        .delete()
        .eq("user_id", user.id)
        .eq("gem_id", gemId);
      if(error)return NextResponse.json({error:"Belgeler silinemedi."},{status:500});
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Silme işlemi başarısız." }, { status: 500 });
  }
}

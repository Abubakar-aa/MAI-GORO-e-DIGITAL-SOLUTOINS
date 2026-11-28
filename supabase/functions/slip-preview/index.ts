// Admin-only sample PDF generator. No provider calls, wallet access, or DB writes.
import { createClient } from "jsr:@supabase/supabase-js@2";
import QRCode from "npm:qrcode-generator@1.4.4";

const URL = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { ...CORS, "Content-Type": "application/json" } });

type OcrBMetrics = { widths: number[]; bbox: number[]; ascent: number; descent: number; capHeight: number };
function readOcrBMetrics(bytes: Uint8Array): OcrBMetrics {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u16 = (offset: number) => view.getUint16(offset, false);
  const i16 = (offset: number) => view.getInt16(offset, false);
  const u32 = (offset: number) => view.getUint32(offset, false);
  const tables = new Map<string, number>();
  for (let i = 0, count = u16(4); i < count; i++) {
    const record = 12 + i * 16;
    tables.set(String.fromCharCode(bytes[record], bytes[record + 1], bytes[record + 2], bytes[record + 3]), u32(record + 8));
  }
  const head = tables.get("head"), hhea = tables.get("hhea"), hmtx = tables.get("hmtx");
  const cmap = tables.get("cmap"), maxp = tables.get("maxp"), os2 = tables.get("OS/2");
  if ([head, hhea, hmtx, cmap, maxp].some((offset) => offset === undefined)) throw new Error("Invalid OCR-B TrueType font");
  const units = u16(head! + 18), metricCount = u16(hhea! + 34);
  if (!units || !metricCount || !u16(maxp! + 4)) throw new Error("Invalid OCR-B font metrics");
  let subtable: number | undefined;
  for (let i = 0, count = u16(cmap! + 2); i < count; i++) {
    const record = cmap! + 4 + i * 8, offset = cmap! + u32(record + 4);
    if (u16(offset) === 4) { subtable = offset; break; }
  }
  if (subtable === undefined) throw new Error("OCR-B font has no supported character map");
  const segments = u16(subtable + 6) / 2, end = subtable + 14;
  const start = end + segments * 2 + 2, delta = start + segments * 2, range = delta + segments * 2;
  const glyphFor = (code: number) => {
    for (let i = 0; i < segments; i++) {
      const e = u16(end + i * 2), s = u16(start + i * 2);
      if (code < s || code > e) continue;
      const d = i16(delta + i * 2), r = u16(range + i * 2);
      if (!r) return (code + d) & 0xffff;
      const glyph = u16(range + i * 2 + r + (code - s) * 2);
      return glyph ? (glyph + d) & 0xffff : 0;
    }
    return 0;
  };
  const scale = (value: number) => Math.round(value * 1000 / units);
  const advance = (glyph: number) => u16(hmtx! + Math.min(glyph, metricCount - 1) * 4);
  const widths = Array.from({ length: 95 }, (_, i) => scale(advance(glyphFor(32 + i))));
  const bbox = [36, 38, 40, 42].map((offset) => scale(i16(head! + offset)));
  const ascent = scale(i16(hhea! + 4)), descent = scale(i16(hhea! + 6));
  const version = os2 === undefined ? 0 : u16(os2);
  const capHeight = os2 !== undefined && version >= 2 ? scale(i16(os2 + 88)) : ascent;
  return { widths, bbox, ascent, descent, capHeight };
}

function jpegInfo(b: Uint8Array) {
  let i = 2;
  while (i < b.length - 9) {
    if (b[i] !== 255) { i++; continue; }
    const marker = b[i + 1];
    if ([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)) {
      let adobe = false;
      for (let j = 2; j < i - 12; j++) if (b[j] === 255 && b[j + 1] === 0xee && b[j + 4] === 65 && b[j + 5] === 100 && b[j + 6] === 111 && b[j + 7] === 98 && b[j + 8] === 101) { adobe = true; break; }
      return { w:(b[i+7]<<8)|b[i+8], h:(b[i+5]<<8)|b[i+6], n:b[i+9], adobe };
    }
    if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) { i += 2; continue; }
    i += 2 + ((b[i+2]<<8)|b[i+3]);
  }
  throw new Error("Invalid template JPEG");
}

function makePdf(image: Uint8Array, slipCode: string, ocrBFontBytes?: Uint8Array): string {
  const {w,h,n,adobe}=jpegInfo(image);
  let ocrBMetrics: ReturnType<typeof readOcrBMetrics> | undefined;
  if (ocrBFontBytes) {
    try { ocrBMetrics = readOcrBMetrics(ocrBFontBytes); }
    catch (error) { console.error("OCR-B font could not be read:", (error as Error)?.message); }
  }
  if (slipCode === "nin_premium_slip" || slipCode === "nin_regular_slip") {
    if (!ocrBMetrics) throw new Error("ocr_b_font_unavailable");
  }
  const data:Record<string,string>={nin:"00000000000",bvn:"00000000000",last_name:"USER",first_name:"SAMPLE",middle_name:"PREVIEW",given_names:"SAMPLE PREVIEW",full_name:"SAMPLE PREVIEW USER",dob:"01 JAN 1990",gender:"M",issue_date:"01 JAN 2026",verification_date:new Intl.DateTimeFormat("en-GB",{day:"2-digit",month:"short",year:"numeric",timeZone:"Africa/Lagos"}).format(new Date()).toUpperCase(),verified_at:"2026-01-01",phone_number:"08000000000",address:"SAMPLE ADDRESS",nin_spaced:"0000 000 0000",bvn_spaced:"0000 000 0000"};
  const configs:Record<string,{file:string;fields:Array<[string,number,number,number,string?,number?]>;qr?:[number,number,number];photoSlot?:[number,number,number,number];clearPhoto?:[number,number,number,number]}>={
    nin_premium_slip:{file:"sample_2.jpg",fields:[["last_name",371.5,65.2,8,"OCR-B"],["given_names",371.5,87.8,8,"OCR-B"],["dob",371.5,110.5,8,"OCR-B"],["gender",439.6,110.5,8,"OCR-B"],["verification_date",493.4,129.2,8,"OCR-B"],["nin_spaced",338.0,161.1,22,"OCR-B"]],qr:[484.9,28.1,62.3]},
    nin_standard_slip:{file:"sample_5.jpg",fields:[["last_name",226.2,89,7.5],["first_name",226.2,120.2,7.5],["middle_name",226.2,148.5,7.5],["gender",226.2,171.2,7.5],["nin_spaced",84.5,120.2,7.5]],photo:[486.9,70,574.6,179.9]},
    nin_regular_slip:{file:"sample_1.jpg",fields:[["last_name",103.5,74.5,8,"OCR-B"],["given_names",103.5,97.2,8,"OCR-B"],["dob",103.5,119.9,8,"OCR-B"],["nin_spaced",72.3,161.1,22,"OCR-B"]],qr:[205.5,51.8,68.1]},
    vnin_slip:{file:"sample_4.jpg",fields:[["full_name",213.3,272.6,15],["dob",75.1,277.2,6]]},
    bvn_standard_slip:{file:"sample_3.jpg",fields:[["verified_at",428.2,108.5,10],["bvn",343.2,151,10],["first_name",343.2,186.6,10],["last_name",343.2,203.1,10],["middle_name",343.2,220.1,10],["phone_number",343.2,236.1,10],["dob",343.4,273.2,10],["gender",343.2,290.1,10],["address",343.2,358.1,10]]},
    bvn_premium_slip:{file:"bvn_premium.jpg",fields:[["last_name",247.8,218.3,7],["given_names",247.8,242.4,7],["dob",247.8,267.1,8],["gender",314.6,265.9,8],["verification_date",357.2,266.2,8],["bvn_spaced",242.0,298.3,18]],photoSlot:[313.5,198,351.5,248],clearPhoto:[180,204,231,273.5]},
  };
  const config=configs[slipCode]; if(!config)throw new Error("Unsupported slip template");
  const draw=["q 595.3 0 0 841.89 0 0 cm /ImBg Do Q"];
  const compactQr=slipCode==="nin_premium_slip";
  if(config.clearPhoto){const [x0,y0,x1,y1]=config.clearPhoto;draw.push(`q 0.98 0.98 0.96 rg ${x0} ${(841.89-y1).toFixed(2)} ${(x1-x0).toFixed(2)} ${(y1-y0).toFixed(2)} re f Q`);}
  if(config.photoSlot){const [x0,y0,x1,y1]=config.photoSlot;const width=x1-x0,height=y1-y0;draw.push(`q 0.91 0.92 0.94 rg 0.55 0.60 0.68 RG 0.6 w ${x0} ${(841.89-y1).toFixed(2)} ${width} ${height} re B Q`);draw.push(`BT /F1 4.5 Tf 0.35 0.39 0.46 rg ${(x0+3).toFixed(2)} ${(841.89-(y0+height/2+1.5)).toFixed(2)} Td (SAMPLE PHOTO) Tj ET`);}
  for(const [key,x,y,size,font,spacing] of config.fields){const safe=data[key].replace(/[\\()]/g,"\\$&"),fontRef=font==="OCR-B"?"F3":font==="Courier"?"F2":"F1";draw.push(`BT /${fontRef} ${size} Tf ${(spacing??0).toFixed(2)} Tc 0 0 0 rg ${x} ${(841.89-y).toFixed(2)} Td (${safe}) Tj ET`);}
  if(config.qr){const [qx,qy,qs]=config.qr;const qr=QRCode(0,"M");qr.addData(compactQr?JSON.stringify({NIN:data.nin,Names:data.full_name,"Date of Birth":data.dob,Status:"Verified"}):data.nin.replace(/\D/g,""));qr.make();const count=qr.getModuleCount(),cell=qs/count,parts=compactQr?["q 0 0 0 rg"]:null;for(let r=0;r<count;r++)for(let c=0;c<count;c++)if(qr.isDark(r,c)){const x=qx+c*cell,y=841.89-(qy+r*cell)-cell,rect=`${x.toFixed(2)} ${y.toFixed(2)} ${cell.toFixed(2)} ${cell.toFixed(2)} re`;if(parts)parts.push(rect);else draw.push(`q 0 0 0 rg ${rect} f Q`);}if(parts)draw.push(`${parts.join(" ")} f Q`);}
  draw.push("BT /F1 18 Tf 0.78 0.12 0.12 rg 0.87 0.5 -0.5 0.87 326 700 Tm (SAMPLE PREVIEW - NOT VALID) Tj ET");
  const enc=new TextEncoder(),stream=enc.encode(draw.join("\n")),color=n===4?"/DeviceCMYK":n===1?"/DeviceGray":"/DeviceRGB",decode=n===4&&adobe?" /Decode [1 0 1 0 1 0 1 0]":"";
  const objects=[
    {head:"<< /Type /Catalog /Pages 2 0 R >>\n"},
    {head:"<< /Type /Pages /Kids [3 0 R] /Count 1 >>\n"},
    {head:`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.3 841.89] /Resources << /Font << /F1 4 0 R /F2 5 0 R${ocrBMetrics?" /F3 8 0 R":""} >> /XObject << /ImBg 7 0 R >> >> /Contents 6 0 R >>\n`},
    {head:"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\n"},
    {head:"<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>\n"},
    {head:`<< /Length ${stream.length} >>\nstream\n`,data:stream,tail:"\nendstream\n"},
    {head:`<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace ${color}${decode} /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.length} >>\nstream\n`,data:image,tail:"\nendstream\n"},
  ];
  if(ocrBMetrics&&ocrBFontBytes){objects.push({head:`<< /Type /Font /Subtype /TrueType /BaseFont /OCR-B10BT /FirstChar 32 /LastChar 126 /Widths [${ocrBMetrics.widths.join(" ")}] /Encoding /WinAnsiEncoding /FontDescriptor 9 0 R >>\n`});objects.push({head:`<< /Type /FontDescriptor /FontName /OCR-B10BT /Flags 33 /FontBBox [${ocrBMetrics.bbox.join(" ")}] /ItalicAngle 0 /Ascent ${ocrBMetrics.ascent} /Descent ${ocrBMetrics.descent} /CapHeight ${ocrBMetrics.capHeight} /StemV 80 /FontFile2 10 0 R >>\n`});objects.push({head:`<< /Length ${ocrBFontBytes.length} /Length1 ${ocrBFontBytes.length} >>\nstream\n`,data:ocrBFontBytes,tail:"\nendstream\n"});}
  const chunks:Uint8Array[]=[enc.encode("%PDF-1.4\n")],offsets:number[]=[];let total=chunks[0].length;
  objects.forEach((obj:any,index:number)=>{offsets.push(total);const head=enc.encode(`${index+1} 0 obj\n${obj.head}`);chunks.push(head);total+=head.length;if(obj.data){chunks.push(obj.data);total+=obj.data.length;}const tail=enc.encode((obj.tail||"")+"endobj\n");chunks.push(tail);total+=tail.length;});
  let xref=`xref\n0 ${objects.length+1}\n0000000000 65535 f \n`;for(const offset of offsets)xref+=`${String(offset).padStart(10,"0")} 00000 n \n`;
  xref+=`trailer\n<< /Size ${objects.length+1} /Root 1 0 R >>\nstartxref\n${total}\n%%EOF`;
  const tail=enc.encode(xref),pdf=new Uint8Array(total+tail.length);let at=0;for(const part of chunks){pdf.set(part,at);at+=part.length;}pdf.set(tail,at);
  let binary="";for(const byte of pdf)binary+=String.fromCharCode(byte);return btoa(binary);
}

Deno.serve(async(req:Request)=>{
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers:CORS});
  if(req.method!=="POST")return json({ok:false,error:"method_not_allowed"},405);
  try{
    const body=await req.json().catch(()=>null);if(typeof body?.slip_code!=="string")return json({ok:false,error:"unsupported_preview_slip"},400);
    const auth=createClient(URL,ANON,{global:{headers:{Authorization:req.headers.get("Authorization")??""}}});
    const {data:{user}}=await auth.auth.getUser();if(!user)return json({ok:false,error:"not_authenticated"},401);
    const {data:isAdmin,error}=await auth.rpc("is_admin");if(error||isAdmin!==true)return json({ok:false,error:"admin_required"},403);
    const configs:Record<string,string>={nin_premium_slip:"sample_2.jpg",nin_standard_slip:"sample_5.jpg",nin_regular_slip:"sample_1.jpg",vnin_slip:"sample_4.jpg",bvn_standard_slip:"sample_3.jpg",bvn_premium_slip:"bvn_premium.jpg"};
    const fileName=configs[body.slip_code];if(!fileName)return json({ok:false,error:"unsupported_preview_slip"},400);
    const db=createClient(URL,SERVICE),{data:file,error:downloadError}=await db.storage.from("slip-templates").download(fileName);
    if(downloadError||!file)return json({ok:false,error:"template_unavailable"},500);
    let ocrBFontBytes:Uint8Array|undefined;
    if(body.slip_code==="nin_premium_slip"||body.slip_code==="nin_regular_slip"){
      const {data:ocrBFontFile,error:ocrBFontError}=await db.storage.from("slip-templates").download("OCR-B 10 BT.TTF");
      if(ocrBFontError||!ocrBFontFile)return json({ok:false,error:"ocr_b_font_unavailable",message:"Upload OCR-B 10 BT.TTF to the private slip-templates bucket, then try again."},503);
      ocrBFontBytes=new Uint8Array(await ocrBFontFile.arrayBuffer());
      try{readOcrBMetrics(ocrBFontBytes);}catch{return json({ok:false,error:"ocr_b_font_unavailable",message:"The OCR-B 10 BT font file could not be loaded."},503);}
    }
    return json({ok:true,preview:true,pdf_base64:makePdf(new Uint8Array(await file.arrayBuffer()),body.slip_code,ocrBFontBytes)});
  }catch(error){console.error("slip-preview error:",(error as Error)?.message);return json({ok:false,error:"preview_failed"},500);}
});

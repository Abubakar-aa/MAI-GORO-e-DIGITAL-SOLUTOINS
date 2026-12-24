// ══════════════════════════════════════════════════════════════════════════
// MAI GORO — Supabase Edge Function: verify-slip
// Instant NIN/BVN verification. The provider returns the verified RECORD;
// we print it onto the business's exact sample slip templates using the
// official layouts (logos, labels, photo frame, QR positions) held in the
// private "slip-templates" Storage bucket.
//
// Deploy:  supabase functions deploy verify-slip
// Secrets:
//   SLIP_PROVIDER          "arewa" | "ninslip" | "naijaverify" (default)
//   AREWASMART_API_KEY     key for api.arewasmart.com.ng
//   NINSLIP_API_KEY        key for api.ninslip.com
//   NAIJAVERIFY_API_KEY    key for naijaverify.com
//   HMKVERIFY_API_KEY      emergency fallback (HMKVerify, Bearer hk_live_...)
//                          used automatically when the primary provider fails
// Optional WhatsApp admin alerts for Arewa provider-balance failures:
//   WHATSAPP_CLOUD_API_TOKEN, WHATSAPP_PHONE_NUMBER_ID,
//   WHATSAPP_ADMIN_NUMBER, WHATSAPP_ALERT_TEMPLATE_NAME
//
// Payment: wallet pre-checked → provider called → wallet charged only on
// success → PDF delivered. No free slips, no charge on provider errors.
// ══════════════════════════════════════════════════════════════════════════
import { createClient } from "jsr:@supabase/supabase-js@2";
import QRCode from "npm:qrcode-generator@1.4.4";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SUPABASE_SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const SLIP_PROVIDER = (Deno.env.get("SLIP_PROVIDER") ?? "naijaverify").toLowerCase();
const NAIJAVERIFY_API_KEY = Deno.env.get("NAIJAVERIFY_API_KEY") ?? "";
const NINSLIP_API_KEY = Deno.env.get("NINSLIP_API_KEY") ?? "";
const AREWASMART_API_KEY = Deno.env.get("AREWASMART_API_KEY") ?? "";
const HMKVERIFY_API_KEY = Deno.env.get("HMKVERIFY_API_KEY") ?? "";
const WHATSAPP_CLOUD_API_TOKEN = Deno.env.get("WHATSAPP_CLOUD_API_TOKEN") ?? "";
const WHATSAPP_PHONE_NUMBER_ID = Deno.env.get("WHATSAPP_PHONE_NUMBER_ID") ?? "";
const WHATSAPP_ADMIN_NUMBER = Deno.env.get("WHATSAPP_ADMIN_NUMBER") ?? "";
const WHATSAPP_ALERT_TEMPLATE_NAME = Deno.env.get("WHATSAPP_ALERT_TEMPLATE_NAME") ?? "";
const WHATSAPP_ALERT_TEMPLATE_LANGUAGE = Deno.env.get("WHATSAPP_ALERT_TEMPLATE_LANGUAGE") ?? "en_US";
const WHATSAPP_GRAPH_API_VERSION = Deno.env.get("WHATSAPP_GRAPH_API_VERSION") ?? "v27.0";
const NAIJAVERIFY_BASE_URL = "https://naijaverify.com/api/verification";
const NINSLIP_BASE_URL = "https://api.ninslip.com";
const AREWASMART_BASE_URL = "https://api.arewasmart.com.ng/api/v1";
const HMKVERIFY_BASE_URL = "https://www.hmkverify.com/api/v1";
const TEMPLATE_BUCKET = "slip-templates";
const PAGE_H = 841.89;
const TIMEOUT_MS = 25000;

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

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });

function isProviderBalanceFailure(body: any, statusCode: number): boolean {
  const detail = [body?.message, body?.error, body?.code, body?.description]
    .filter((value) => value !== undefined && value !== null)
    .map((value) => String(value))
    .join(" ")
    .toLowerCase();
  return statusCode === 402 ||
    /(insufficient|not enough|low|empty|depleted).{0,35}(balance|credit|fund|wallet|account)|(balance|credit|fund|wallet|account).{0,35}(insufficient|not enough|low|empty|depleted)/i.test(detail);
}

async function notifyAdminArewaBalanceFailure(slipCode: string, requestCode: string): Promise<void> {
  const adminNumber = WHATSAPP_ADMIN_NUMBER.replace(/\D/g, "");
  if (!WHATSAPP_CLOUD_API_TOKEN || !WHATSAPP_PHONE_NUMBER_ID || !adminNumber || !WHATSAPP_ALERT_TEMPLATE_NAME) return;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3000);
  try {
    const response = await fetch(`https://graph.facebook.com/${WHATSAPP_GRAPH_API_VERSION}/${WHATSAPP_PHONE_NUMBER_ID}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${WHATSAPP_CLOUD_API_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: adminNumber,
        type: "template",
        template: {
          name: WHATSAPP_ALERT_TEMPLATE_NAME,
          language: { code: WHATSAPP_ALERT_TEMPLATE_LANGUAGE },
          components: [{ type: "body", parameters: [
            { type: "text", text: slipCode },
            { type: "text", text: "Insufficient Arewa Smart provider balance" },
            { type: "text", text: requestCode },
          ] }],
        },
      }),
      signal: controller.signal,
    });
    if (!response.ok) console.error("WhatsApp provider-balance alert failed with status:", response.status);
  } catch (error) {
    console.error("WhatsApp provider-balance alert failed:", (error as Error)?.message ?? "unknown error");
  } finally {
    clearTimeout(timeout);
  }
}

// ─── Template definitions — coordinates measured from your sample PDFs ───
// y values are the sample text's bottom edge in top-left PDF points; the
// PDF draws them at PAGE_H - y (bottom-up).
type Field = {
  key: string;
  x: number;
  y: number;
  size: number;
  fmt?: string;
  font?: "Helvetica" | "Courier" | "OCR-B";
  charSpacing?: number;
};
type SlipTemplate = {
  file: string;
  fields: Field[];
  photo?: [number, number, number, number]; // x0,y0,x1,y1 top-left
  clearPhoto?: [number, number, number, number]; // old placeholder to cover
  qr?: { x: number; y: number; size: number; content: "nin" | "bvn" }[];
};
const TEMPLATES: Record<string, SlipTemplate> = {
  nin_standard_slip: {
    // Standard is the QR-coded card layout — sample_1.jpg.
    file: "sample_1.jpg",
    fields: [
      { key: "last_name", x: 103.5, y: 74.5, size: 8, font: "OCR-B" },
      { key: "given_names", x: 103.5, y: 97.2, size: 8, font: "OCR-B" },
      { key: "dob", x: 103.5, y: 119.9, size: 8, fmt: "dmy", font: "OCR-B" },
      { key: "nin_spaced", x: 72.3, y: 161.1, size: 22, font: "OCR-B" },
    ],
    photo: [41.1, 54.6, 95.0, 125.5],
    qr: [{ x: 205.5, y: 51.8, size: 68.1, content: "nin" }],
  },
  nin_regular_slip: {
    // Regular is the plain NINS paper layout — sample_5.jpg.
    file: "sample_5.jpg",
    fields: [
      { key: "nin", x: 84.5, y: 120.2, size: 7.5 },
      { key: "last_name", x: 226.2, y: 89.0, size: 7.5 },
      { key: "first_name", x: 226.2, y: 120.2, size: 7.5 },
      { key: "middle_name", x: 226.2, y: 148.5, size: 7.5 },
      { key: "gender", x: 226.2, y: 171.2, size: 7.5 },
    ],
    photo: [486.9, 70.0, 574.6, 179.9],
  },
  nin_premium_slip: {
    // Premium keeps its existing side-by-side format.
    file: "sample_2.jpg",
    fields: [
      { key: "last_name", x: 371.5, y: 65.2, size: 8, font: "OCR-B" },
      { key: "given_names", x: 371.5, y: 87.8, size: 8, font: "OCR-B" },
      { key: "dob", x: 371.5, y: 110.5, size: 8, fmt: "dmy", font: "OCR-B" },
      { key: "gender", x: 439.6, y: 110.5, size: 8, font: "OCR-B" },
      { key: "verification_date", x: 493.4, y: 129.2, size: 8, fmt: "dmy", font: "OCR-B" },
      { key: "nin_spaced", x: 338.0, y: 161.1, size: 22, font: "OCR-B" },
    ],
    photo: [306.3, 50.7, 360.2, 121.6],
    qr: [{ x: 484.9, y: 28.1, size: 62.3, content: "nin" }],
  },
  vnin_slip: {
    file: "sample_4.jpg",
    fields: [
      { key: "full_name", x: 213.3, y: 272.6, size: 15 },
      { key: "dob", x: 75.1, y: 277.2, size: 6, fmt: "dmy" },
    ],
    photo: [27.1, 222.0, 72.1, 274.5],
    qr: [{ x: 156.8, y: 226.6, size: 37.6, content: "nin" }],
  },
  bvn_standard_slip: {
    file: "sample_3.jpg",
    fields: [
      { key: "verified_at", x: 428.2, y: 108.5, size: 10, font: "OCR-B" },
      { key: "bvn", x: 343.2, y: 151.0, size: 10, font: "OCR-B" },
      { key: "first_name", x: 343.2, y: 186.6, size: 10, font: "OCR-B" },
      { key: "last_name", x: 343.2, y: 203.1, size: 10, font: "OCR-B" },
      { key: "middle_name", x: 343.2, y: 220.1, size: 10, font: "OCR-B" },
      { key: "phone_number", x: 343.2, y: 236.1, size: 10, font: "OCR-B" },
      { key: "dob", x: 343.4, y: 273.2, size: 10, fmt: "dmy", font: "OCR-B" },
      { key: "gender", x: 343.2, y: 290.1, size: 10, font: "OCR-B" },
      { key: "address", x: 343.2, y: 358.1, size: 10, font: "OCR-B" },
    ],
    // Match the photo to the gray placeholder in sample_3.jpg.
    photo: [28.5, 114.8, 227.0, 310.0],
  },
  bvn_premium_slip: {
    file: "bvn_premium.jpg",
    fields: [
      { key: "last_name", x: 247.8, y: 218.3, size: 7, font: "OCR-B" },
      { key: "given_names", x: 247.8, y: 242.4, size: 7, font: "OCR-B" },
      { key: "dob", x: 247.8, y: 267.1, size: 8, fmt: "dmy", font: "OCR-B" },
      { key: "gender", x: 314.6, y: 265.9, size: 8, font: "OCR-B" },
      { key: "verification_date", x: 357.2, y: 266.2, size: 8, fmt: "dmy", font: "OCR-B" },
      { key: "bvn", x: 242.0, y: 298.3, size: 18, fmt: "bvn_spaced", font: "OCR-B" },
    ],
    // The template's gray placeholder (left of the names) is the photo slot.
    photo: [180.0, 204.0, 231.0, 273.5],
    clearPhoto: [180.0, 204.0, 231.0, 273.5],
  },
};

// ─── helpers ────────────────────────────────────────────────────────────
const bytesToBase64 = (bytes: Uint8Array) => {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
};
const base64ToBytes = (b64: string) => {
  const bin = atob(b64.replace(/^data:[^;]+;base64,/, ""));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};
const onlyDigits = (v: unknown) => String(v ?? "").replace(/\D/g, "");
function jpegInfo(b64: string): { w: number; h: number; components: number; adobeInvertedCmyk: boolean } {
  const b = base64ToBytes(b64);
  let i = 2;
  while (i < b.length - 9) {
    if (b[i] !== 0xff) { i++; continue; }
    const m = b[i + 1];
    if ([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(m)) {
      let adobeTransform = -1;
      for (let j = 2; j < i - 12; j++) {
        if (b[j] === 0xff && b[j + 1] === 0xee && b[j + 4] === 0x41 && b[j + 5] === 0x64 &&
          b[j + 6] === 0x6f && b[j + 7] === 0x62 && b[j + 8] === 0x65) {
          adobeTransform = b[j + 15];
          break;
        }
      }
      return {
        w: (b[i+7]<<8)|b[i+8], h: (b[i+5]<<8)|b[i+6], components: b[i+9],
        adobeInvertedCmyk: b[i+9] === 4 && adobeTransform >= 0,
      };
    }
    if (m === 0xd8 || m === 0xd9 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue; }
    i += 2 + ((b[i+2]<<8)|b[i+3]);
  }
  return { w: 0, h: 0, components: 0, adobeInvertedCmyk: false };
}
const clean = (s: unknown) => String(s ?? "").replace(/[^\x20-\x7E]/g, " ").replace(/([\\()])/g, "\\$1");
function dateParts(raw: unknown): { year: string; month: number; day: string } | null {
  const s = String(raw ?? "").trim();
  if (!s || /^(-|n\/?a|not\s+provided|null|undefined)$/i.test(s)) return null;

  let mt = /^(\d{4})-(\d{2})-(\d{2})(?:$|T)/.exec(s);
  if (mt) return { year: mt[1], month: Number(mt[2]), day: mt[3] };

  mt = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(s);
  if (mt) return { year: mt[3], month: Number(mt[2]), day: mt[1].padStart(2, "0") };

  mt = /^(\d{1,2})\s+([A-Za-z]{3,})\s+(\d{4})$/.exec(s);
  if (mt) {
    const months = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
    const month = months.findIndex((name) => name === mt![2].slice(0, 3).toUpperCase()) + 1;
    if (month) return { year: mt[3], month, day: mt[1].padStart(2, "0") };
  }
  return null;
}
function fmtDate(raw: unknown, style?: string): string {
  const date = dateParts(raw);
  if (!date || date.month < 1 || date.month > 12) return "";
  const months = ["JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP","OCT","NOV","DEC"];
  if (style === "dmy") return `${date.day} ${months[date.month - 1]} ${date.year}`;
  return `${date.year}-${String(date.month).padStart(2, "0")}-${date.day}`;
}
function fmtNinQrDate(raw: unknown): string {
  const date = dateParts(raw);
  if (!date || date.month < 1 || date.month > 12) return "";
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${date.day} ${months[date.month - 1]} ${date.year}`;
}
const spaced = (v: unknown, groups: number[]) => {
  const d = onlyDigits(v);
  let out = "", at = 0;
  for (const g of groups) { if (at >= d.length) break; out += (out ? " " : "") + d.slice(at, at+g); at += g; }
  return out + (at < d.length ? " " + d.slice(at) : "");
};
const valueFor = (key: string, u: Record<string, unknown>, fmt?: string): string => {
  const v = u[key];
  if (key === "nin_spaced") return spaced(u.nin, [4,3,4]);
  if (key === "bvn_spaced") return spaced(u.bvn, [4,3,4]);
  if (key === "full_name") return [u.first_name, u.middle_name, u.last_name].filter(Boolean).join(" ");
  if (key === "given_names") return [u.first_name, u.middle_name].filter(Boolean).join(" ") || String(u.given_names ?? "");
  if (key === "issue_date") return fmtDate(u.issue_date ?? u.submission_date, "dmy");
  if (key === "verification_date") return fmtDate(u.verification_date, "dmy");
  if (key === "verified_at") return fmtDate(u.verified_at ?? u.submission_date);
  if (key === "dob") return fmtDate(u.date_of_birth ?? u.dob, "dmy");
  if (key === "gender") return String(v ?? "").toUpperCase();
  if (fmt === "dmy") return fmtDate(v, "dmy");
  if (fmt === "bvn_spaced") return spaced(v, [4,3,4]);
  return String(v ?? "");
};

// Standardised printed text for every slip: single spaces, trimmed and
// ALL CAPS — matches the official NIN card style across all slip types.
const printValue = (key: string, u: Record<string, unknown>, fmt?: string): string =>
  valueFor(key, u, fmt).replace(/\s+/g, " ").trim().toUpperCase();

function ninQrPayload(u: Record<string, unknown>): string {
  const names = String(u.full_name ?? [u.first_name, u.middle_name, u.last_name].filter(Boolean).join(" "))
    .replace(/\s+/g, " ").trim();
  return JSON.stringify({
    NIN: onlyDigits(u.nin),
    Names: names,
    "Date of Birth": fmtNinQrDate(u.date_of_birth ?? u.dob),
    Status: "Verified",
  });
}

// Builds the final PDF: template as full-page background + real text +
// passport photo + QR squares (drawn as vector rectangles, no image needed).
function buildTemplatePdf(
  templateB64: string,
  fields: { x: number; y: number; size: number; text: string; font?: "Helvetica" | "Courier" | "OCR-B"; charSpacing?: number }[],
  photoB64: string,
  photoRect?: [number, number, number, number],
  qrs: { x: number; y: number; size: number; text: string }[] = [],
  topNinWatermark?: string,
  clearPhotoRect?: [number, number, number, number],
  compactQr = false,
  ocrBFontBytes?: Uint8Array,
): string {
  const enc = new TextEncoder();
  let ocrBMetrics: ReturnType<typeof readOcrBMetrics> | undefined;
  if (ocrBFontBytes) {
    try { ocrBMetrics = readOcrBMetrics(ocrBFontBytes); }
    catch (error) { console.error("OCR-B font could not be read:", (error as Error)?.message); }
  }
  if (fields.some((field) => field.font === "OCR-B") && !ocrBMetrics) throw new Error("ocr_b_font_unavailable");
  // Approximate rendered width (pt) so long values can be shrunk to fit the
  // page instead of running off the right edge. Uses real OCR-B glyph widths
  // when available; Helvetica/Courier use conservative averages.
  const textWidth = (text: string, size: number, font: string, spacing: number): number => {
    let w = 0;
    if (font === "F3" && ocrBMetrics) {
      for (const ch of text) {
        const code = ch.charCodeAt(0);
        const idx = code >= 32 && code <= 126 ? code - 32 : 0; // non-ASCII ≈ space
        w += ((ocrBMetrics.widths[idx] ?? 600) / 1000) * size;
      }
    } else {
      w = text.length * (font === "F2" ? 0.6 : 0.58) * size; // Courier exact, Helvetica avg (caps)
    }
    return w + spacing * Math.max(0, text.length - 1);
  };
  const draw: string[] = [];
  draw.push("q 595.3 0 0 841.89 0 0 cm /ImBg Do Q");
  if (clearPhotoRect) {
    const [x0, y0, x1, y1] = clearPhotoRect;
    draw.push(`q 0.98 0.98 0.96 rg ${x0.toFixed(2)} ${(PAGE_H-y1).toFixed(2)} ${(x1-x0).toFixed(2)} ${(y1-y0).toFixed(2)} re f Q`);
  }
  if (topNinWatermark) {
    draw.push(`BT /F2 8 Tf 0.68 0.68 0.68 rg -1 0 0 -1 270 ${(PAGE_H - 8).toFixed(2)} Tm (${clean(topNinWatermark)}) Tj ET`);
  }
  for (const f of fields) {
    if (!f.text) continue;
    const font = f.font === "OCR-B" ? "F3" : f.font === "Courier" ? "F2" : "F1";
    const charSpacing = Number.isFinite(f.charSpacing) ? Number(f.charSpacing) : 0;
    let size = f.size;
    const maxWidth = 595.3 - f.x - 8; // keep 8pt clear of the right edge
    const width = textWidth(f.text, size, font, charSpacing);
    if (width > maxWidth && maxWidth > 20) size = Math.max(5, Math.floor(size * (maxWidth / width) * 10) / 10);
    draw.push(`BT /${font} ${size} Tf ${charSpacing.toFixed(2)} Tc 0 0 0 rg ${f.x} ${(PAGE_H - f.y).toFixed(2)} Td (${clean(f.text)}) Tj ET`);
  }
  for (const q of qrs) {
    if (!q.text) continue;
    try {
      const qr = QRCode(0, "M");
      qr.addData(q.text);
      qr.make();
      const n = qr.getModuleCount();
      const cell = q.size / n;
      const compactPath = compactQr ? ["q 0 0 0 rg"] : null;
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
        if (!qr.isDark(r, c)) continue;
        const rx = q.x + c * cell;
        const ry = PAGE_H - (q.y + r * cell) - cell;
        const rect = `${rx.toFixed(2)} ${ry.toFixed(2)} ${cell.toFixed(2)} ${cell.toFixed(2)} re`;
        if (compactPath) compactPath.push(rect);
        else draw.push(`q 0 0 0 rg ${rect} f Q`);
      }
      if (compactPath) draw.push(`${compactPath.join(" ")} f Q`);
    } catch (e) { console.error("QR generation failed:", (e as Error)?.message); }
  }

  const templateBytes = base64ToBytes(templateB64);
  const photoBytes = photoB64 && photoRect ? base64ToBytes(photoB64) : new Uint8Array(0);
  const td = jpegInfo(templateB64);
  const pd = jpegInfo(photoB64);
  const showPhoto = Boolean(photoBytes.length && pd.w && pd.h);
  if (showPhoto && photoRect) {
    const [x0, y0, x1, y1] = photoRect;
    draw.push(`q ${(x1-x0).toFixed(2)} 0 0 ${(y1-y0).toFixed(2)} ${x0.toFixed(2)} ${(PAGE_H-y1).toFixed(2)} cm /ImPhoto Do Q`);
  }
  const stream = enc.encode(draw.join("\n"));

  // Objects with a text header, optional binary JPEG payload, and tail.
  const objects: { head: string; data?: Uint8Array; tail: string }[] = [
    { head: "<< /Type /Catalog /Pages 2 0 R >>\n", tail: "" },
    { head: "<< /Type /Pages /Kids [3 0 R] /Count 1 >>\n", tail: "" },
    { head: `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.3 841.89] /Resources << /Font << /F1 4 0 R /F2 5 0 R${ocrBMetrics ? " /F3 9 0 R" : ""} >> /XObject << /ImBg 7 0 R /ImPhoto 8 0 R >> >> /Contents 6 0 R >>\n`, tail: "" },
    { head: "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\n", tail: "" },
    { head: "<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>\n", tail: "" },
    { head: `<< /Length ${stream.length} >>\nstream\n`, data: stream, tail: "\nendstream\n" },
    { head: `<< /Type /XObject /Subtype /Image /Width ${td.w} /Height ${td.h} /ColorSpace ${td.components === 4 ? "/DeviceCMYK" : td.components === 1 ? "/DeviceGray" : "/DeviceRGB"}${td.adobeInvertedCmyk ? " /Decode [1 0 1 0 1 0 1 0]" : ""} /BitsPerComponent 8 /Filter /DCTDecode /Length ${templateBytes.length} >>\nstream\n`, data: templateBytes, tail: "\nendstream\n" },
    showPhoto
      ? { head: `<< /Type /XObject /Subtype /Image /Width ${pd.w} /Height ${pd.h} /ColorSpace ${pd.components === 4 ? "/DeviceCMYK" : pd.components === 1 ? "/DeviceGray" : "/DeviceRGB"}${pd.adobeInvertedCmyk ? " /Decode [1 0 1 0 1 0 1 0]" : ""} /BitsPerComponent 8 /Filter /DCTDecode /Length ${photoBytes.length} >>\nstream\n`, data: photoBytes, tail: "\nendstream\n" }
      : { head: "<< /Type /XObject /Subtype /Image /Width 1 /Height 1 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Length 0 >>\nstream\n", tail: "\nendstream\n" },
  ];
  if (ocrBMetrics && ocrBFontBytes) {
    objects.push({ head: `<< /Type /Font /Subtype /TrueType /BaseFont /OCR-B10BT /FirstChar 32 /LastChar 126 /Widths [${ocrBMetrics.widths.join(" ")}] /Encoding /WinAnsiEncoding /FontDescriptor 10 0 R >>\n`, tail: "" });
    objects.push({ head: `<< /Type /FontDescriptor /FontName /OCR-B10BT /Flags 33 /FontBBox [${ocrBMetrics.bbox.join(" ")}] /ItalicAngle 0 /Ascent ${ocrBMetrics.ascent} /Descent ${ocrBMetrics.descent} /CapHeight ${ocrBMetrics.capHeight} /StemV 80 /FontFile2 11 0 R >>\n`, tail: "" });
    objects.push({ head: `<< /Length ${ocrBFontBytes.length} /Length1 ${ocrBFontBytes.length} >>\nstream\n`, data: ocrBFontBytes, tail: "\nendstream\n" });
  }
  const chunks: Uint8Array[] = [enc.encode("%PDF-1.4\n")];
  const offsets: number[] = [];
  let total = chunks[0].length;
  objects.forEach((obj, i) => {
    offsets.push(total);
    const head = enc.encode(`${i + 1} 0 obj\n${obj.head}`);
    chunks.push(head); total += head.length;
    if (obj.data) { chunks.push(obj.data); total += obj.data.length; }
    const tail = enc.encode(obj.tail + "endobj\n");
    chunks.push(tail); total += tail.length;
  });
  const xrefAt = total;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const o of offsets) xref += `${String(o).padStart(10, "0")} 00000 n \n`;
  xref += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF`;
  const xrefBytes = enc.encode(xref);
  const out = new Uint8Array(total + xrefBytes.length);
  let pos = 0;
  for (const c of chunks) { out.set(c, pos); pos += c.length; }
  out.set(xrefBytes, pos);
  return bytesToBase64(out);
}

type ProviderResult =
  | { ok: true; userData: Record<string, unknown>; photo: string }
  | { ok: false; error: string; message: string };

// Emergency fallback provider: HMKVerify (docs: https://www.hmkverify.com/developer).
// Called only when the primary provider fails; the wallet is charged by the
// caller only after a successful result, so a fallback never double-charges.
async function callHmkVerify(
  slipCode: string, lookupMethod: string,
  values: { nin: string; bvn: string; phone: string },
): Promise<ProviderResult> {
  if (!HMKVERIFY_API_KEY) return { ok: false, error: "server_not_configured", message: "Verification service is not configured." };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const slipType = slipCode === "nin_premium_slip" ? "premium" : slipCode === "nin_standard_slip" ? "standard" : "regular";
    let path = "verify/nin";
    const payload: Record<string, unknown> = { isConsent: true };
    if (lookupMethod === "bvn") {
      path = "verify/bvn";
      payload.bvn = values.bvn;
    } else if (lookupMethod === "phone") {
      path = "verify/nin-phone";
      payload.verify_method = "nin-phone";
      payload.identifier = values.phone;
      payload.slip_type = slipType;
    } else {
      path = "verify/nin";
      payload.verify_method = "nin";
      payload.identifier = values.nin;
      payload.slip_type = slipType;
    }
    const res = await fetch(`${HMKVERIFY_BASE_URL}/${path}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${HMKVERIFY_API_KEY}`, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(payload), signal: controller.signal,
    });
    const body = await res.json().catch(() => null);
    if (res.status === 401) return { ok: false, error: "server_not_configured", message: "Verification service is not configured." };
    if (res.status === 402) return { ok: false, error: "provider_unavailable", message: "This verification service is temporarily unavailable. Please try again later. Your Mai Goro wallet was not charged." };
    if (body?.status !== "success") return { ok: false, error: "provider_error", message: String(body?.message ?? body?.error ?? "Verification could not be completed. Your Mai Goro wallet was not charged. Please try again later.") };
    const d = body?.data ?? {};
    const pick = (...keys: string[]) => {
      for (const key of keys) {
        const value = d[key] ?? body[key];
        if (value !== undefined && value !== null && String(value).trim() !== "") return value;
      }
      return "";
    };
    const fullName = String(pick("Names", "full_name", "fullName", "name") || [
      pick("firstName", "firstname", "first_name"),
      pick("middleName", "middlename", "middle_name"),
      pick("surname", "lastName", "last_name"),
    ].filter(Boolean).join(" ")).replace(/\s+/g, " ").trim();
    const explicitFirst = pick("firstName", "firstname", "first_name");
    const explicitMiddle = pick("middleName", "middlename", "middle_name");
    const explicitLast = pick("surname", "lastName", "last_name");
    const nameParts = fullName.split(" ").filter(Boolean);
    const firstName = explicitFirst || (nameParts.length > 1 ? nameParts.slice(0, -1).join(" ") : fullName);
    const lastName = explicitLast || (nameParts.length > 1 ? nameParts[nameParts.length - 1] : "");
    const generatedAt = pick("Generated", "Generated At", "generated", "generated_at", "issue_date", "issueDate", "submission_date", "created_at", "trackingId", "tracking_id") || new Date().toISOString();
    return { ok: true, photo: String(d.photo ?? d.image ?? ""), userData: {
      nin: pick("NIN", "nin") || (lookupMethod === "nin" ? values.nin : ""), bvn: pick("BVN", "bvn") || (lookupMethod === "bvn" ? values.bvn : ""),
      full_name: fullName, first_name: firstName, middle_name: explicitMiddle, last_name: lastName,
      date_of_birth: pick("Date of Birth", "date_of_birth", "dateOfBirth", "birthDate", "birthdate", "birthday", "dob"),
      gender: pick("Gender", "gender"), phone_number: pick("Phone", "phoneNumber", "phone", "phone_number", "mobile", "telephoneno"),
      issue_date: generatedAt,
      verified_at: generatedAt,
      reference: pick("Reference", "reference", "transaction_ref", "trackingId", "tracking_id"),
      status: "Verified",
    }};
  } catch {
    return { ok: false, error: "provider_unreachable", message: "Verification service unavailable. Nothing was charged." };
  } finally { clearTimeout(timer); }
}

async function callProvider(
  slipCode: string, lookupMethod: string,
  values: { nin: string; bvn: string; phone: string },
  requestCode: string,
): Promise<ProviderResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    // Keep BVN number verification on Arewa Smart. Abjiktech is used only
    // for BVN retrieval by phone through verify-abjiktech.
    if (lookupMethod === "bvn" || SLIP_PROVIDER === "arewa" || SLIP_PROVIDER === "arewasmart") {
      if (!AREWASMART_API_KEY) {
        if (HMKVERIFY_API_KEY) return callHmkVerify(slipCode, lookupMethod, values);
        return { ok: false, error: "server_not_configured", message: "Verification service is not configured." };
      }
      const path = lookupMethod === "nin" ? "nin/verify" : lookupMethod === "phone" ? "nin/phone" : "bvn/verify";
      const payload: Record<string, unknown> = lookupMethod === "nin" ? { nin: values.nin }
        : lookupMethod === "phone" ? { number: values.phone }
        : { bvn: values.bvn };
      let body: any = null;
      let providerStatus = 0;
      for (let attempt = 0; attempt < 2; attempt++) {
        const res = await fetch(`${AREWASMART_BASE_URL}/${path}`, {
          method: "POST",
          headers: { Authorization: `Bearer ${AREWASMART_API_KEY}`, "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify(payload), signal: controller.signal,
        });
        providerStatus = res.status;
        body = await res.json().catch(() => null);
        const glitch = res.status >= 500 || String(body?.message ?? "").toLowerCase().includes("server error");
        if (!glitch || attempt === 1) break;
      }
      if (body?.status !== "success" && body?.status !== true) {
        const primaryError: ProviderResult = isProviderBalanceFailure(body, providerStatus)
          ? { ok: false, error: "provider_unavailable", message: "This verification service is temporarily unavailable. Please try again later. Your Mai Goro wallet was not charged." }
          : { ok: false, error: "provider_error", message: String(body?.message ?? body?.error ?? "Verification could not be completed. Your Mai Goro wallet was not charged. Please try again later.") };
        if (primaryError.error === "provider_unavailable") await notifyAdminArewaBalanceFailure(slipCode, requestCode);
        // Emergency fallback: primary provider failed/offline → try HMKVerify.
        if (HMKVERIFY_API_KEY) {
          const fallback = await callHmkVerify(slipCode, lookupMethod, values);
          if (fallback.ok) return fallback;
        }
        return primaryError;
      }
      const d = body.data ?? {};
      const pick = (...keys: string[]) => {
        for (const key of keys) {
          const value = d[key] ?? body[key];
          if (value !== undefined && value !== null && String(value).trim() !== "") return value;
        }
        return "";
      };
      const fullName = String(pick("Names", "full_name", "fullName", "name") || [
        pick("firstName", "firstname", "first_name"),
        pick("middleName", "middlename", "middle_name"),
        pick("surname", "lastName", "last_name"),
      ].filter(Boolean).join(" ")).replace(/\s+/g, " ").trim();
      const explicitFirst = pick("firstName", "firstname", "first_name");
      const explicitMiddle = pick("middleName", "middlename", "middle_name");
      const explicitLast = pick("surname", "lastName", "last_name");
      const nameParts = fullName.split(" ").filter(Boolean);
      const firstName = explicitFirst || (nameParts.length > 1 ? nameParts.slice(0, -1).join(" ") : fullName);
      const lastName = explicitLast || (nameParts.length > 1 ? nameParts[nameParts.length - 1] : "");
      const middleName = explicitMiddle || "";
      const generatedAt = pick("Generated", "Generated At", "generated", "generated_at", "issue_date", "issueDate", "submission_date", "created_at") || new Date().toISOString();
      return { ok: true, photo: String(d.photo ?? ""), userData: {
        nin: pick("NIN", "nin") || (lookupMethod === "nin" ? values.nin : ""), bvn: pick("BVN", "bvn") || values.bvn,
        full_name: fullName, first_name: firstName, middle_name: middleName, last_name: lastName,
        date_of_birth: pick("Date of Birth", "date_of_birth", "dateOfBirth", "birthDate", "birthdate", "birthday", "dob"),
        gender: pick("Gender", "gender"), phone_number: pick("Phone", "phoneNumber", "phone", "phone_number"),
        issue_date: generatedAt,
        verified_at: generatedAt,
        reference: pick("Reference", "reference", "transaction_ref"),
        status: "Verified",
      }};
    }
    // naijaverify default (official PDFs are ignored — we print our own)
    const endpoints: Record<string, Record<string, string>> = {
      nin_premium_slip: { nin: "nin_by_nin.php", phone: "nin_by_phone_premium.php" },
      nin_standard_slip: { nin: "nin_standard_slip.php", phone: "nin_by_phone_standard.php" },
      nin_regular_slip: { nin: "nin_regular_slip.php", phone: "nin_by_phone_regular.php" },
      vnin_slip: { nin: "vnin_slip.php", phone: "vnin_slip.php" },
      bvn_premium_slip: { bvn: "bvn_premium_slip.php" }, bvn_standard_slip: { bvn: "bvn_full_details_slip.php" },
    };
    const endpoint = endpoints[slipCode]?.[lookupMethod];
    if (!endpoint) return { ok: false, error: "unsupported_slip", message: "Unsupported slip type." };
    if (!NAIJAVERIFY_API_KEY) {
      if (HMKVERIFY_API_KEY) return callHmkVerify(slipCode, lookupMethod, values);
      return { ok: false, error: "server_not_configured", message: "Verification service is not configured." };
    }
    const payload: Record<string, unknown> = { api_key: NAIJAVERIFY_API_KEY };
    if (lookupMethod === "nin") payload.nin = values.nin;
    else if (lookupMethod === "bvn") payload.bvn = values.bvn;
    else payload.phone = values.phone;
    const res = await fetch(`${NAIJAVERIFY_BASE_URL}/${endpoint}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload), signal: controller.signal,
    });
    const body = await res.json().catch(() => null);
    if (body?.status !== "success" && body?.response_code !== "00") {
      if (HMKVERIFY_API_KEY) {
        const fallback = await callHmkVerify(slipCode, lookupMethod, values);
        if (fallback.ok) return fallback;
      }
      return { ok: false, error: "provider_error", message: String(body?.message ?? "Lookup failed. Nothing was charged.") };
    }
    const u = body?.user_data ?? {};
    return { ok: true, photo: "", userData: {
      nin: u.nin ?? "", first_name: u.first_name ?? "", middle_name: u.middle_name ?? "", last_name: u.last_name ?? "",
      date_of_birth: u.date_of_birth ?? "", gender: u.gender ?? "", phone_number: u.phone_number ?? "",
      issue_date: new Date().toISOString(), verified_at: new Date().toISOString(),
    }};
  } catch (err) {
    // Primary provider unreachable/timed out → emergency fallback.
    if (HMKVERIFY_API_KEY) {
      try {
        const fallback = await callHmkVerify(slipCode, lookupMethod, values);
        if (fallback.ok) return fallback;
      } catch { /* keep original error below */ }
    }
    return { ok: false, error: "provider_unreachable", message: "Verification service unavailable. Nothing was charged." };
  } finally { clearTimeout(timer); }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" });
  try {
    const body = await req.json().catch(() => null) as Record<string, unknown> | null;
    if (!body) return json({ ok: false, error: "invalid_request" });

    // Render a Standard NIN slip from a completed S8V personalization result.
    // No wallet charge: the customer already paid when the personalization was submitted.
    if (body.action === "render_s8v_personalization") {
      const requestCode = String(body.request_code ?? "").trim();
      if (!requestCode) return json({ ok: false, error: "missing_request_code" });
      const authed = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
      });
      const { data: authData } = await authed.auth.getUser();
      const user = authData?.user;
      if (!user) return json({ ok: false, error: "not_authenticated" });
      const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE);
      const { data: reqRow } = await db.from("verify_requests")
        .select("request_code,user_id,status,lookup_value,extra_details")
        .eq("request_code", requestCode).eq("user_id", user.id).maybeSingle();
      if (!reqRow) return json({ ok: false, error: "request_not_found" });
      let extra: Record<string, any> = {};
      try { extra = typeof reqRow.extra_details === "string" ? JSON.parse(reqRow.extra_details) : (reqRow.extra_details ?? {}); } catch { extra = {}; }
      if (extra.provider !== "s8v" || !["nin_ipe_clearance", "nin_personalization_express"].includes(String(extra.service_code ?? ""))) {
        return json({ ok: false, error: "unsupported_request", message: "This request is not an S8V personalization request." });
      }
      if (reqRow.status !== "approved") {
        return json({ ok: false, error: "not_ready", message: "The personalization result is not ready yet." });
      }
      const d = extra.provider_result_data && typeof extra.provider_result_data === "object" ? extra.provider_result_data : {};
      const pick = (...keys: string[]) => {
        for (const k of keys) { const v = (d as any)?.[k]; if (v !== undefined && v !== null && String(v).trim() !== "") return String(v).trim(); }
        return "";
      };
      const nin = onlyDigits(pick("idNumber", "nin", "NIN", "nin_number"));
      const photoRaw = pick("photo", "photograph", "image", "picture", "passport");
      const photo = photoRaw.includes(",") ? photoRaw.split(",").pop() || "" : photoRaw;
      const userData = {
        nin: nin || String(reqRow.lookup_value ?? ""),
        first_name: pick("firstName", "firstname", "first_name", "givenNames", "given_name"),
        middle_name: pick("middleName", "middlename", "middle_name", "middleNames"),
        last_name: pick("lastName", "lastname", "last_name", "surname", "surName"),
        date_of_birth: pick("dateOfBirth", "birthdate", "dob", "date_of_birth", "birth_date"),
        gender: pick("gender", "sex"),
        phone_number: pick("phone", "telephoneno", "telephoneNo", "phone_number", "mobile", "msisdn"),
        issue_date: new Date().toISOString(),
        verified_at: new Date().toISOString(),
      };
      const tpl = TEMPLATES["nin_standard_slip"];
      const { data: tplBlob, error: tplErr } = await db.storage.from(TEMPLATE_BUCKET).download(tpl.file);
      if (tplErr || !tplBlob) return json({ ok: false, error: "template_unavailable", message: "Slip template is unavailable. Please contact support." });
      const templateB64 = bytesToBase64(new Uint8Array(await tplBlob.arrayBuffer()));
      let ocrBFontBytes: Uint8Array | undefined;
      const { data: fontBlob } = await db.storage.from(TEMPLATE_BUCKET).download("OCR-B 10 BT.TTF");
      if (fontBlob) {
        ocrBFontBytes = new Uint8Array(await fontBlob.arrayBuffer());
        try { readOcrBMetrics(ocrBFontBytes); } catch { ocrBFontBytes = undefined; }
      }
      const address = pick("residenceAddress", "address", "residence_address", "residenceAdressLine1", "residence_address_line1");
      userData.address = address;
      userData.verification_date = new Date().toISOString();
      const fields = tpl.fields.map((f) => ({
        x: f.x, y: f.y, size: f.size, font: f.font, charSpacing: f.charSpacing,
        text: printValue(f.key, userData, f.fmt),
      }));
      const qrs = (tpl.qr ?? []).map((q: any) => ({
        x: q.x, y: q.y, size: q.size,
        text: q.content === "nin" ? ninQrPayload(userData) : String((userData as any).bvn ?? ""),
      }));
      const pdfB64 = buildTemplatePdf(templateB64, fields, photo, tpl.photo, qrs,
        undefined, tpl.clearPhoto, false, ocrBFontBytes);
      const pdfBytes = base64ToBytes(pdfB64);
      const pdfPath = `${user.id}/s8v-${requestCode}-standard.pdf`;
      const { error: uploadErr } = await db.storage.from("slips").upload(pdfPath, pdfBytes, { contentType: "application/pdf", upsert: true });
      const pdfPathOk = uploadErr ? "" : pdfPath;
      if (uploadErr) console.error("s8v slip upload failed:", uploadErr.message);
      if (pdfPathOk) {
        await db.from("verify_requests").update({
          extra_details: JSON.stringify({ ...extra, pdf_path: pdfPathOk, slip_type: "NIN Standard Slip", rendered_from: "s8v_personalization" }),
        }).eq("request_code", requestCode).eq("user_id", user.id);
      }
      return json({ ok: true, request_code: requestCode, user_data: userData, pdf_base64: pdfB64, pdf_path: pdfPathOk || undefined });
    }

    const slipCode = String(body.slip_code ?? "").trim();
    const lookupMethod = String(body.lookup_method ?? "").trim();
    const tpl = TEMPLATES[slipCode];
    if (!tpl) return json({ ok: false, error: "unsupported_slip" });
    const allowedLookups = slipCode.startsWith("bvn_") ? ["bvn"] : ["nin", "phone"];
    if (!allowedLookups.includes(lookupMethod)) {
      return json({
        ok: false,
        error: "unsupported_lookup",
        message: lookupMethod === "demographics"
          ? "Demographic search is no longer available. Use NIN number or registered phone number instead."
          : "This lookup method is not supported for this slip.",
      });
    }

    const authed = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });
    const { data: authData } = await authed.auth.getUser();
    const user = authData?.user;
    if (!user) return json({ ok: false, error: "not_authenticated" });

    const nin = onlyDigits(body.nin), bvn = onlyDigits(body.bvn);
    let phone = onlyDigits(body.phone);
    if (phone.startsWith("234")) phone = "0" + phone.slice(3);
    if (phone.length === 10) phone = "0" + phone;
    if (lookupMethod === "nin" && nin.length !== 11) return json({ ok: false, error: "invalid_nin" });
    if (lookupMethod === "bvn" && bvn.length !== 11) return json({ ok: false, error: "invalid_bvn" });
    if (lookupMethod === "phone" && !/^0[789][01]\d{8}$/.test(phone)) return json({ ok: false, error: "invalid_phone" });

    const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE);
    const { data: service } = await db.from("verify_services").select("id,code,name,price,active").eq("code", slipCode).single();
    if (!service || !service.active) return json({ ok: false, error: "service_unavailable" });
    const price = Number(service.price) || 0;
    const { data: wallet } = await db.from("wallets").select("balance").eq("user_id", user.id).maybeSingle();
    if (Number(wallet?.balance ?? 0) < price)
      return json({ ok: false, error: "insufficient_balance", balance: Number(wallet?.balance ?? 0), required: price });

    let ocrBFontBytes: Uint8Array | undefined;
    if (slipCode === "nin_premium_slip" || slipCode === "nin_standard_slip" || slipCode === "bvn_premium_slip" || slipCode === "bvn_standard_slip") {
      const { data: fontBlob, error: fontError } = await db.storage.from(TEMPLATE_BUCKET).download("OCR-B 10 BT.TTF");
      if (fontError || !fontBlob) return json({ ok: false, error: "ocr_b_font_unavailable", message: "OCR-B 10 BT is unavailable. Please contact support; your wallet was not charged." }, 503);
      ocrBFontBytes = new Uint8Array(await fontBlob.arrayBuffer());
      try { readOcrBMetrics(ocrBFontBytes); }
      catch { return json({ ok: false, error: "ocr_b_font_unavailable", message: "OCR-B 10 BT could not be loaded. Please contact support; your wallet was not charged." }, 503); }
    }

    const requestCode = "VR-" + crypto.randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase();
    const provider = await callProvider(slipCode, lookupMethod, { nin, bvn, phone }, requestCode);
    if (!provider.ok) return json({ ok: false, error: provider.error, message: provider.message });
    provider.userData.verification_date = new Date().toISOString();

    const { data: newBalance, error: chargeErr } = await db.rpc("service_charge", {
      p_user_id: user.id, p_amount: price, p_service_code: slipCode, p_description: `Paid for ${service.name}`,
    });
    if (chargeErr) return json({ ok: false, error: "charge_failed", message: "Payment could not be completed. Your wallet was NOT charged." });

    // fetch the exact template from the private bucket
    const { data: tplBlob, error: tplErr } = await db.storage.from(TEMPLATE_BUCKET).download(tpl.file);
    if (tplErr || !tplBlob) {
      console.error("template download failed:", tplErr?.message);
      return json({ ok: true, amount: price, request_code: requestCode, user_data: provider.userData, pdf_base64: undefined, warning: "Template unavailable" });
    }
    const templateB64 = bytesToBase64(new Uint8Array(await tplBlob.arrayBuffer()));
    const fields = tpl.fields.map((f) => ({
      x: f.x, y: f.y, size: f.size, font: f.font, charSpacing: f.charSpacing,
      text: printValue(f.key, provider.userData, f.fmt),
    }));
    const qrs = (tpl.qr ?? []).map((q) => ({
      x: q.x, y: q.y, size: q.size,
      text: q.content === "nin" ? ninQrPayload(provider.userData) : String(provider.userData.bvn ?? ""),
    }));
    const pdfB64 = buildTemplatePdf(templateB64, fields, provider.photo, tpl.photo, qrs,
      slipCode === "nin_regular_slip" ? onlyDigits(provider.userData.nin) : undefined, tpl.clearPhoto,
      slipCode === "nin_premium_slip", ocrBFontBytes);

    const pdfBytes = base64ToBytes(pdfB64);
    const pdfPath = `${user.id}/${requestCode}.pdf`;
    const { error: uploadErr } = await db.storage.from("slips").upload(pdfPath, pdfBytes, { contentType: "application/pdf", upsert: true });
    const pdfPathOk = uploadErr ? "" : pdfPath;
    if (uploadErr) console.error("slip upload failed:", uploadErr.message);

    const metadata = (user.user_metadata ?? {}) as Record<string, string>;
    const lookupValue = nin || bvn || phone;
    const resultText = [
      [provider.userData.first_name, provider.userData.middle_name, provider.userData.last_name].filter(Boolean).join(" "),
      provider.userData.gender ? `Gender: ${provider.userData.gender}` : "",
      provider.userData.date_of_birth ? `DOB: ${provider.userData.date_of_birth}` : "",
    ].filter(Boolean).join(" · ");
    await db.from("verify_requests").insert({
      request_code: requestCode, user_id: user.id, user_email: user.email, service_id: service.id,
      lookup_value: lookupValue, customer_name: metadata.full_name || metadata.name || null,
      customer_phone: metadata.phone || null, status: "approved", result_text: resultText || "Slip generated.",
      extra_details: JSON.stringify({ slip_type: service.name, lookup_method: lookupMethod, pdf_path: pdfPathOk || undefined, provider: SLIP_PROVIDER, user_data: provider.userData }),
    });

    return json({ ok: true, amount: price, balance: Number(newBalance), request_code: requestCode, user_data: provider.userData, pdf_base64: pdfB64 });
  } catch (err) {
    console.error("verify-slip error:", (err as Error)?.message);
    return json({ ok: false, error: "unexpected", message: "Something went wrong. Please try again." });
  }
});

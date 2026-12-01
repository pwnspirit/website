// PNG chunks, ZIP entries, simple pretty-printers and CSV parsing. No dependencies.
const dv = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength);
const ascii = (b: Uint8Array) => String.fromCharCode(...b);

let crcTable: Uint32Array | null = null;
export function crc32(b: Uint8Array): number {
  if (!crcTable) { crcTable = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crcTable[n] = c >>> 0; } }
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = crcTable[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export interface PngChunk { off: number; type: string; len: number; crc: number; crcOk: boolean; note: string; }
export function pngChunks(b: Uint8Array): { chunks: PngChunk[]; trailing: number } {
  const v = dv(b), chunks: PngChunk[] = [];
  let p = 8, trailing = 0;
  while (p + 12 <= b.length) {
    const len = v.getUint32(p), type = ascii(b.subarray(p + 4, p + 8));
    if (p + 12 + len > b.length) { chunks.push({ off: p, type, len, crc: 0, crcOk: false, note: "truncated" }); break; }
    const crc = v.getUint32(p + 8 + len), crcOk = crc32(b.subarray(p + 4, p + 8 + len)) === crc;
    let note = "";
    if (type === "IHDR") note = `${v.getUint32(p + 8)}×${v.getUint32(p + 12)}, depth ${b[p + 16]}, colour type ${b[p + 17]}`;
    else if (type === "tEXt" || type === "iTXt") note = ascii(b.subarray(p + 8, p + 8 + Math.min(len, 120))).replace(/\0/g, " = ");
    else if (type === "zTXt") note = "compressed text";
    chunks.push({ off: p, type, len, crc, crcOk, note });
    p += 12 + len;
    if (type === "IEND") { trailing = b.length - p; break; }
  }
  return { chunks, trailing };
}

export interface ZipEntry { name: string; size: number; csize: number; method: number; off: number; }
export function zipEntries(b: Uint8Array): ZipEntry[] {
  const v = dv(b); let e = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (v.getUint32(i, true) === 0x06054b50) { e = i; break; }
  if (e < 0) return [];
  const n = v.getUint16(e + 10, true); let p = v.getUint32(e + 16, true);
  const out: ZipEntry[] = [];
  for (let i = 0; i < n && p + 46 <= b.length && v.getUint32(p, true) === 0x02014b50; i++) {
    const nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true);
    out.push({ method: v.getUint16(p + 10, true), csize: v.getUint32(p + 20, true), size: v.getUint32(p + 24, true), off: v.getUint32(p + 42, true), name: new TextDecoder().decode(b.subarray(p + 46, p + 46 + nl)) });
    p += 46 + nl + xl + cl;
  }
  return out;
}

export function prettyJson(s: string, indent = 2) { return JSON.stringify(JSON.parse(s), null, indent); }
export function minJson(s: string) { return JSON.stringify(JSON.parse(s)); }

export function prettyMarkup(s: string): string {
  const parts = s.replace(/>\s+</g, "><").replace(/></g, ">\n<").split("\n");
  let d = 0;
  return parts.map((l) => {
    if (/^<\//.test(l)) d = Math.max(0, d - 1);
    const r = "  ".repeat(d) + l;
    if (/^<[^!?\/][^>]*>$/.test(l) && !/\/>$/.test(l) && !/^<(br|hr|img|input|meta|link)\b/i.test(l) && !/<\/[^>]+>$/.test(l)) d++;
    return r;
  }).join("\n");
}

export function parseCsv(s: string, delim?: string): { rows: string[][]; delim: string } {
  if (!delim) {
    const head = s.split("\n", 5).join("\n");
    delim = [",", "\t", ";", "|"].map((d) => [d, head.split(d).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  }
  const rows: string[][] = []; let row: string[] = [], f = "", q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"') { if (s[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === delim) { row.push(f); f = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && s[i + 1] === "\n") i++; row.push(f); rows.push(row); row = []; f = ""; }
    else f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  return { rows, delim };
}

// Transform helpers for the decode tab.
export const toHex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
export function fromHex(s: string): Uint8Array {
  const h = s.replace(/0x|[\s,:\\x]/gi, "");
  if (!/^[0-9a-f]*$/i.test(h) || h.length % 2) throw new Error("not valid hex");
  return Uint8Array.from(h.match(/../g) ?? [], (x) => parseInt(x, 16));
}
export const toB64 = (b: Uint8Array) => { let s = ""; for (const x of b) s += String.fromCharCode(x); return btoa(s); };
export function fromB64(s: string): Uint8Array {
  const t = s.trim().replace(/-/g, "+").replace(/_/g, "/").replace(/\s/g, "");
  return Uint8Array.from(atob(t + "=".repeat((4 - (t.length % 4)) % 4)), (c) => c.charCodeAt(0));
}
export const rot13 = (s: string) => s.replace(/[a-z]/gi, (c) => String.fromCharCode(((c.charCodeAt(0) & 223) - 52) % 26 + (c.charCodeAt(0) & 32) + 65));

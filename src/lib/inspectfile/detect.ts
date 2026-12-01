// File type detection by magic bytes, falling back to a text heuristic.
export interface FileKind { name: string; mime: string; kind: "image" | "audio" | "video" | "pdf" | "archive" | "text" | "binary"; }

const M: [number[], FileKind, number?][] = [
  [[0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], { name: "PNG", mime: "image/png", kind: "image" }],
  [[0xff, 0xd8, 0xff], { name: "JPEG", mime: "image/jpeg", kind: "image" }],
  [[0x47, 0x49, 0x46, 0x38], { name: "GIF", mime: "image/gif", kind: "image" }],
  [[0x42, 0x4d], { name: "BMP", mime: "image/bmp", kind: "image" }],
  [[0x00, 0x00, 0x01, 0x00], { name: "ICO", mime: "image/x-icon", kind: "image" }],
  [[0x25, 0x50, 0x44, 0x46], { name: "PDF", mime: "application/pdf", kind: "pdf" }],
  [[0x50, 0x4b, 0x03, 0x04], { name: "ZIP", mime: "application/zip", kind: "archive" }],
  [[0x50, 0x4b, 0x05, 0x06], { name: "ZIP (empty)", mime: "application/zip", kind: "archive" }],
  [[0x1f, 0x8b], { name: "GZIP", mime: "application/gzip", kind: "archive" }],
  [[0x42, 0x5a, 0x68], { name: "BZIP2", mime: "application/x-bzip2", kind: "archive" }],
  [[0xfd, 0x37, 0x7a, 0x58, 0x5a, 0x00], { name: "XZ", mime: "application/x-xz", kind: "archive" }],
  [[0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c], { name: "7-Zip", mime: "application/x-7z-compressed", kind: "archive" }],
  [[0x52, 0x61, 0x72, 0x21, 0x1a, 0x07], { name: "RAR", mime: "application/vnd.rar", kind: "archive" }],
  [[0x7f, 0x45, 0x4c, 0x46], { name: "ELF", mime: "application/x-elf", kind: "binary" }],
  [[0x4d, 0x5a], { name: "PE / DOS executable", mime: "application/x-msdownload", kind: "binary" }],
  [[0xcf, 0xfa, 0xed, 0xfe], { name: "Mach-O (64-bit)", mime: "application/x-mach-binary", kind: "binary" }],
  [[0xca, 0xfe, 0xba, 0xbe], { name: "Java class / Mach-O fat", mime: "application/octet-stream", kind: "binary" }],
  [[0x00, 0x61, 0x73, 0x6d], { name: "WebAssembly", mime: "application/wasm", kind: "binary" }],
  [[0x53, 0x51, 0x4c, 0x69, 0x74, 0x65, 0x20, 0x66], { name: "SQLite 3", mime: "application/vnd.sqlite3", kind: "binary" }],
  [[0x49, 0x44, 0x33], { name: "MP3 (ID3)", mime: "audio/mpeg", kind: "audio" }],
  [[0x66, 0x4c, 0x61, 0x43], { name: "FLAC", mime: "audio/flac", kind: "audio" }],
  [[0x4f, 0x67, 0x67, 0x53], { name: "OGG", mime: "audio/ogg", kind: "audio" }],
  [[0x66, 0x74, 0x79, 0x70], { name: "MP4 / ISO media", mime: "video/mp4", kind: "video" }, 4],
  [[0x1a, 0x45, 0xdf, 0xa3], { name: "Matroska / WebM", mime: "video/webm", kind: "video" }],
  [[0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1], { name: "OLE2 (legacy Office)", mime: "application/x-ole-storage", kind: "binary" }],
  [[0x75, 0x73, 0x74, 0x61, 0x72], { name: "TAR", mime: "application/x-tar", kind: "archive" }, 257],
];

const at = (b: Uint8Array, sig: number[], off = 0) => sig.every((v, i) => b[off + i] === v);

export function isText(b: Uint8Array): boolean {
  const n = Math.min(b.length, 8192);
  if (n === 0) return true;
  let bad = 0;
  for (let i = 0; i < n; i++) {
    const c = b[i];
    if (c === 0) return false;
    if (c < 9 || (c > 13 && c < 32)) bad++;
  }
  if (bad / n > 0.02) return false;
  try { new TextDecoder("utf-8", { fatal: true }).decode(b.subarray(0, n)); return true; }
  catch { return b.slice(0, n).every((c) => c < 0x80 || c > 0x9f) && bad === 0; }
}

export function detect(b: Uint8Array): FileKind {
  for (const [sig, kind, off] of M) if (at(b, sig, off ?? 0)) {
    if (kind.name === "BMP" && b.length < 26) continue;
    return kind;
  }
  if (at(b, [0x52, 0x49, 0x46, 0x46]) && b.length > 12) {
    const t = String.fromCharCode(...b.subarray(8, 12));
    if (t === "WEBP") return { name: "WebP", mime: "image/webp", kind: "image" };
    if (t === "WAVE") return { name: "WAV", mime: "audio/wav", kind: "audio" };
    if (t === "AVI ") return { name: "AVI", mime: "video/x-msvideo", kind: "video" };
  }
  if (isText(b)) return { name: "Text", mime: "text/plain", kind: "text" };
  return { name: "Unknown binary", mime: "application/octet-stream", kind: "binary" };
}

// Refine text files by content/extension.
export function textFlavor(name: string, text: string): string {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  const t = text.trimStart();
  if (ext === "svg" || /^<svg[\s>]/i.test(t) || /^<\?xml[\s\S]*<svg/i.test(t)) return "svg";
  if (ext === "json" || ((t.startsWith("{") || t.startsWith("[")) && validJson(text))) return "json";
  if (ext === "csv" || ext === "tsv") return "csv";
  if (ext === "xml" || /^<\?xml/i.test(t)) return "xml";
  if (ext === "html" || ext === "htm" || /^<!doctype html|^<html/i.test(t)) return "html";
  return "text";
}
function validJson(s: string) { try { JSON.parse(s); return true; } catch { return false; } }

export interface Str { off: number; enc: "ascii" | "utf16"; s: string; }

export function extractStrings(b: Uint8Array, min = 4, max = 20000): Str[] {
  const out: Str[] = [];
  let st = -1;
  for (let i = 0; i <= b.length && out.length < max; i++) {
    const c = i < b.length ? b[i] : 0;
    if (c >= 0x20 && c < 0x7f || c === 9) { if (st < 0) st = i; }
    else { if (st >= 0 && i - st >= min) out.push({ off: st, enc: "ascii", s: String.fromCharCode(...b.subarray(st, i)) }); st = -1; }
  }
  // UTF-16LE (printable ASCII with zero high byte)
  st = -1; let chars: number[] = [];
  for (let i = 0; i + 1 <= b.length && out.length < max; i += 2) {
    const ok = i + 1 < b.length && b[i + 1] === 0 && b[i] >= 0x20 && b[i] < 0x7f;
    if (ok) { if (st < 0) st = i; chars.push(b[i]); }
    else { if (st >= 0 && chars.length >= min) out.push({ off: st, enc: "utf16", s: String.fromCharCode(...chars) }); st = -1; chars = []; }
  }
  return out.sort((a, b) => a.off - b.off);
}

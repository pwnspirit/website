// Tools list — add an entry here and /tools updates.
// `status: "soon"` renders a non-clickable "coming soon" row.

export interface Tool { name: string; desc: string; href: string; status?: "live" | "soon"; }

export const tools: Tool[] = [
  { name: "inspectfile", desc: "drop any file: hex, strings, hashes, entropy, structure, decoders. runs in your browser.", href: "/tools/inspectfile", status: "live" },
];

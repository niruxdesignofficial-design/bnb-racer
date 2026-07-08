export const COLORS = {
  bg: 0x05060d,
  panel: 0x0d1220,
  panelEdge: 0x1c2740,
  cyan: 0x36c9ff,
  gold: 0xffcf4d,
  pink: 0xff6bd0,
  green: 0x27c07a,
  red: 0xe0552a,
  text: 0xe8f0ff,
  textDim: 0x8aa0b8,
  track: 0x2a2f3a,
};

export const CSS = {
  cyan: "#36c9ff",
  gold: "#ffcf4d",
  pink: "#ff6bd0",
  green: "#27c07a",
  red: "#e0552a",
  text: "#e8f0ff",
  textDim: "#8aa0b8",
  bg: "#05060d",
};

export const FONT = '"Segoe UI", system-ui, sans-serif';

export function fmtCurrency(n: number): string {
  return n.toLocaleString("en-US");
}

export function fmtTime(ms: number): string {
  if (ms == null || !isFinite(ms)) return "--:--";
  const total = ms / 1000;
  const m = Math.floor(total / 60);
  const s = total - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, "0")}`;
}

// Natural sort. Must match the Rust implementation exactly (same shared cases).
// No Intl.Collator: order is by Unicode code points.

function cmpCodePoints(a: string, b: string): number {
  const x = Array.from(a);
  const y = Array.from(b);
  const n = Math.min(x.length, y.length);
  for (let i = 0; i < n; i++) {
    const d = (x[i].codePointAt(0) ?? 0) - (y[i].codePointAt(0) ?? 0);
    if (d !== 0) return d;
  }
  return x.length - y.length;
}

function cmpDigits(a: string, b: string): number {
  const ta = a.replace(/^0+/, '');
  const tb = b.replace(/^0+/, '');
  if (ta.length !== tb.length) return ta.length - tb.length;
  if (ta !== tb) return ta < tb ? -1 : 1;
  // Equal value: more leading zeros goes first.
  return b.length - a.length;
}

export function naturalCompare(a: string, b: string): number {
  const pa = a.match(/[0-9]+|[^0-9]+/g) ?? [];
  const pb = b.match(/[0-9]+|[^0-9]+/g) ?? [];
  const n = Math.min(pa.length, pb.length);
  for (let i = 0; i < n; i++) {
    const da = /^[0-9]/.test(pa[i]);
    const db = /^[0-9]/.test(pb[i]);
    let d: number;
    if (da && db) d = cmpDigits(pa[i], pb[i]);
    else if (da !== db) d = da ? -1 : 1;
    else d = cmpCodePoints(pa[i].toLowerCase(), pb[i].toLowerCase());
    if (d !== 0) return d;
  }
  if (pa.length !== pb.length) return pa.length - pb.length;
  return cmpCodePoints(a, b);
}

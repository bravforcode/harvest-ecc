/* Harvest Trend · รู้ทันราคา — client-side NABC national farmgate prices.

   WHY: agriapi.nabc.go.th's WAF blocks datacenter egress IPs (Vercel gets
   HTTP 403 — verified 2026-08-18), but the API is CORS-open
   (Access-Control-Allow-Origin: *) and serves residential/browser IPs fine.
   So the browser can fetch the same official weekly farmgate prices the
   server would, and we merge them into LiveData as `crop|*` national
   fallbacks — real data for all 16 covered crops, every province.

   The server path stays primary: when /api/prices returns NABC entries
   (e.g. after a WAF whitelist or a Cloudflare proxy), server entries win
   and this module stops fetching entirely.

   Load: 16 small JSON calls once per 10 min per active browser — the same
   cadence the server design uses, so the government API load stays low.
*/

const NABC_BASE = 'https://agriapi.nabc.go.th/api/weekly-prices/commod';
const NABC_TTL = 10 * 60 * 1000;

/* The 16 crops NABC weekly actually covers (mirror of api/nabc.js) */
const NABC_CROPS = [
  { q: 'ทุเรียน', id: 'durian' },
  { q: 'ยางพารา', id: 'rubber' },
  { q: 'มันสำปะหลัง', id: 'cassava' },
  { q: 'ข้าว', id: 'rice' },
  { q: 'ข้าวโพดเลี้ยงสัตว์', id: 'maize' },
  { q: 'ปาล์มน้ำมัน', id: 'palm' },
  { q: 'เงาะ', id: 'rambutan' },
  { q: 'ลำไย', id: 'longan' },
  { q: 'สุกร', id: 'pork' },
  { q: 'ไข่ไก่', id: 'egg' },
  { q: 'ไก่เนื้อ', id: 'broiler' },
  { q: 'โคเนื้อ', id: 'beef' },
  { q: 'กุ้ง', id: 'shrimp' },
  { q: 'น้ำนมดิบ', id: 'milk' },
  { q: 'มะพร้าว', id: 'coconut' },
  { q: 'สับปะรด', id: 'pineapple' }
];

export interface NabcEntry {
  crop: string;
  prov: '*';
  price: number;
  unit: string;
  date: string;
  source: string;
  label: string;
}

function normalizeRow(row: any): { price: number; unit: string } | null {
  if (!row) return null;
  const price = parseFloat(String(row.value || '').replace(/,/g, '').trim());
  if (!Number.isFinite(price) || price <= 0) return null;
  const unit = String(row.unit || '').trim();
  if (unit.indexOf('ตัน') !== -1) return { price: price / 1000, unit: 'บาท/กก.' };
  if (unit.indexOf('ร้อยฟอง') !== -1 || unit.indexOf('100 ฟอง') !== -1) return { price: price / 100, unit: 'บาท/ฟอง' };
  return { price, unit: 'บาท/กก.' };
}

function pickNewest(rows: any[]): any {
  let best: any = null;
  for (const r of rows) {
    if (!r) continue;
    const y = Number(r.year_th), m = Number(r.month), w = Number(r.week);
    const key = (isFinite(y) ? y : 0) * 10000 + (isFinite(m) ? m : 0) * 100 + (isFinite(w) ? w : 0);
    if (!best || key > best._k) best = Object.assign({ _k: key }, r);
  }
  return best;
}

let cache: { at: number; entries: NabcEntry[] } | null = null;
let inflight: Promise<NabcEntry[]> | null = null;

async function fetchCrop(crop: { q: string; id: string }): Promise<NabcEntry | null> {
  const url = NABC_BASE + '?commod=' + encodeURIComponent(crop.q);
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const j = await res.json();
  if (!j || j.success !== true || !Array.isArray(j.data) || !j.data.length) return null;
  const row = pickNewest(j.data);
  const norm = normalizeRow(row);
  if (!norm) return null;
  return {
    crop: crop.id,
    prov: '*',
    price: norm.price,
    unit: norm.unit,
    date: String(row.year_th || '') + '/' + String(row.month || ''),
    source: 'NABC (ศูนย์ข้อมูลเกษตรแห่งชาติ) · ราคาหน้าฟาร์มรายสัปดาห์',
    label: (row.product_name || '') + ' · ' + (row.province_name || '')
  };
}

/** National farmgate prices for the 16 NABC-covered crops. Cached 10 min;
    never throws — returns [] on any failure so callers keep model data. */
export async function fetchNabcNational(): Promise<NabcEntry[]> {
  if (cache && Date.now() - cache.at < NABC_TTL) return cache.entries;
  if (inflight) return inflight;
  inflight = (async () => {
    try {
      const results = await Promise.allSettled(NABC_CROPS.map(c => fetchCrop(c)));
      const entries: NabcEntry[] = [];
      for (const r of results) if (r.status === 'fulfilled' && r.value) entries.push(r.value);
      cache = { at: Date.now(), entries };
      return entries;
    } catch {
      return [];
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}
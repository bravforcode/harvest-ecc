/* Probe OAE CKAN (catalog.oae.go.th) for daily price datasets + NABC daily API.
   Usage:
     node scripts/probe-daily.js group                      — list packages in 'price' group
     node scripts/probe-daily.js package <name>             — package_show (resources + urls)
     node scripts/probe-daily.js packages <n1,n2,...>       — loop package_show
     node scripts/probe-daily.js search <q>                 — CKAN package_search by q
     node scripts/probe-daily.js fetch <url>                — fetch + summarize JSON shape
     node scripts/probe-daily.js nabc                       — probe candidate daily endpoints
*/
'use strict';

const BASE = 'https://catalog.oae.go.th/api/3/action';
const J = async (url) => {
  const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126 Safari/537.36', 'Accept': 'application/json' } });
  console.log('GET', url.replace(BASE, ''), '->', r.status);
  if (!r.ok) { const t = await r.text(); console.log('  body:', t.slice(0, 200)); return null; }
  return r.json();
};
const sum = (o, depth = 0) => {
  if (depth > 3) return;
  if (Array.isArray(o)) {
    console.log('  '.repeat(depth) + '[' + o.length + ']');
    if (o.length) sum(o[0], depth + 1);
    return;
  }
  if (o && typeof o === 'object') {
    for (const k of Object.keys(o).slice(0, 20)) {
      const v = o[k];
      console.log('  '.repeat(depth) + k + ': ' + (v && typeof v === 'object' ? (Array.isArray(v) ? 'array(' + v.length + ')' : '{...}') : JSON.stringify(v).slice(0, 120)));
      if (v && typeof v === 'object') sum(v, depth + 1);
    }
  }
};

(async () => {
  const arg = process.argv[2] || 'group';
  if (arg === 'group') {
    const j = await J(BASE + '/group_show?id=price');
    if (j && j.result) {
      const pk = j.result.packages || [];
      console.log('packages:', pk.length);
      for (const p of pk) console.log('-', p.name);
    }
  } else if (arg === 'package') {
    const name = process.argv[3] || 'daily_price_egg';
    const j = await J(BASE + '/package_show?id=' + name);
    if (j && j.result) {
      console.log('title:', j.result.title);
      const res = j.result.resources || [];
      console.log('resources:', res.length);
      for (const r of res) console.log('  resource id:', r.id, '| format:', r.format, '| url:', String(r.url || '').slice(0, 160));
    }
  } else if (arg === 'packages') {
    const names = (process.argv[3] || 'daily_price_egg,daily_price_swine,daily_price_broiler-chicken').split(',');
    for (const name of names) {
      const j = await J(BASE + '/package_show?id=' + name.trim());
      if (j && j.result) {
        console.log('title:', j.result.title);
        const res = j.result.resources || [];
        for (const r of res) console.log('  resource id:', r.id, '| format:', r.format, '| url:', String(r.url || '').slice(0, 140));
      }
    }
  } else if (arg === 'full') {
    /* package_show → fetch EVERY resource url → summarize JSON */
    const names = (process.argv[3] || 'daily_price_egg,daily_price_swine,daily_price_broiler-chicken').split(',');
    for (const name of names) {
      const j = await J(BASE + '/package_show?id=' + name.trim());
      if (!j || !j.result) continue;
      console.log('\n### ' + j.result.title + ' (' + name + ')');
      const res = j.result.resources || [];
      for (const r of res) {
        const url = String(r.url || '');
        console.log('\n-- resource', r.id, '|', r.format, '|', url);
        try {
          const ctl = new AbortController();
          const t = setTimeout(() => ctl.abort(), 15000);
          const rr = await fetch(url, { signal: ctl.signal, headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126 Safari/537.36', 'Accept': 'application/json' } });
          const text = await rr.text();
          console.log('  status:', rr.status, '| len:', text.length);
          let data = null;
          try { data = JSON.parse(text); } catch { /* not json */ }
          if (data) sum(data);
          else console.log('  body:', text.slice(0, 400));
          clearTimeout(t);
        } catch (e) {
          console.log('  ERR', e.name, e.message);
        }
      }
    }
  } else if (arg === 'resource') {
    const id = process.argv[3];
    const j = await J(BASE + '/resource_show?id=' + id);
    if (j && j.result) console.log('resource url:', j.result.url, '| format:', j.result.format);
  } else if (arg === 'search') {
    const q = process.argv[3] || 'ราคารายวัน';
    const j = await J(BASE + '/package_search?q=' + encodeURIComponent(q) + '&rows=50');
    if (j && j.result) {
      console.log('count:', j.result.count);
      for (const p of j.result.results || []) console.log('-', p.name, '|', p.title);
    }
  } else if (arg === 'fetch') {
    const url = process.argv[3];
    try {
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), 15000);
      const r = await fetch(url, { signal: ctl.signal, headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126 Safari/537.36', 'Accept': 'application/json' } });
      const text = await r.text();
      console.log('URL:', url);
      console.log('STATUS:', r.status, '| content-type:', r.headers.get('content-type'));
      let j = null;
      try { j = JSON.parse(text); } catch { /* not json */ }
      if (j) sum(j);
      else console.log('BODY:', text.slice(0, 500));
      clearTimeout(t);
    } catch (e) {
      console.log('URL:', url, '-> ERR', e.name, e.message);
    }
  } else if (arg === 'nabc') {
    const paths = [
      'https://agriapi.nabc.go.th/api/daily-prices',
      'https://agriapi.nabc.go.th/api/daily-prices/commod?commod=' + encodeURIComponent('ทุเรียน'),
      'https://agriapi.nabc.go.th/api/daily-price',
      'https://agriapi.nabc.go.th/api/prices/daily',
      'https://agriapi.nabc.go.th/api/market-prices',
      'https://api.nabc.oae.go.th/v1/prices/daily',
      'https://api.nabc.oae.go.th/v1/prices/daily?product_id=101',
      'https://api.nabc.oae.go.th/v1/prices/daily?commod=' + encodeURIComponent('ทุเรียน')
    ];
    for (const p of paths) {
      try {
        const ctl = new AbortController();
        const t = setTimeout(() => ctl.abort(), 12000);
        const r = await fetch(p, { signal: ctl.signal, headers: { 'User-Agent': 'Mozilla/5.0', 'Accept': 'application/json' } });
        const body = await r.text();
        console.log(p, '->', r.status, body.slice(0, 160).replace(/\n/g, ' '));
        clearTimeout(t);
      } catch (e) {
        console.log(p, '-> ERR', e.name, e.message);
      }
    }
  }
})().catch(e => { console.error('FATAL', e); process.exit(1); });

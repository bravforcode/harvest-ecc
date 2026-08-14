/* Harvest Trend · รู้ทันราคา — real-price aggregator tests (node, zero deps) */
'use strict';
const assert = require('assert');
const pricesHandler = require('../api/prices.js');
const { _internals } = pricesHandler;
const { parseBotTable, normalizeBot, lastByYear, lastByMonth, thMonthIdx, num, BOT_REPORTS, cacheNeedsRefresh, snapshotUpdatedAt, _setTestRuntime, _resetTestRuntime } = _internals;
const { fetchPrices } = pricesHandler;
const R491 = BOT_REPORTS.find(r => r.id === 491);
const R997 = BOT_REPORTS.find(r => r.id === 997);
const R89 = BOT_REPORTS.find(r => r.id === 89);

let n = 0;
function ok(name, cond){
  n++;
  assert.ok(cond, 'FAIL: ' + name);
  console.log('  ✓ ' + name);
}

console.log('BOT table parser:');
/* BOT rows: [rowno][name with unit][6 monthly values — rightmost = latest] */
const botHtml = [
  '<table>',
  '<tr><td>h</td><td>h</td></tr>',
  '<tr><td>1</td><td>ข้าวเปลือกเจ้า 5% (บาท/เมตริกตัน)</td><td>-</td><td>-</td><td>-</td><td>-</td><td>-</td><td>7,061.1</td></tr>',
  '<tr><td>2</td><td>ข้าวโพดความชื้นไม่เกิน 14% (บาท/กิโลกรัม)</td><td>8.6</td><td>8.4</td><td>8.2</td><td>6.0</td><td>7.8</td><td>7.9</td></tr>',
  '<tr><td>3</td><td>ลำไยคละ (บาท/กิโลกรัม)</td><td>-</td><td>-</td><td>-</td><td>-</td><td>-</td><td>-</td></tr>',
  '<tr><td>4</td><td>อ้อยโรงงาน (บาท/เมตริกตัน)</td><td>-</td><td>-</td><td>-</td><td>807.4</td><td>786.8</td><td>798.8</td></tr>',
  '</table>'
].join('');
const rows = parseBotTable(botHtml);
ok('parseBotTable finds 4 data rows (2-cell header skipped)', rows.length === 4);
const bot = normalizeBot(rows, R491);
ok('BOT rice uses rightmost value (7,061.1 → 7.0611 THB/kg)', bot.some(x => x.crop === 'rice' && Math.abs(x.price - 7.0611) < 0.001));
ok('BOT rice unit converted to THB/kg', (bot.find(x => x.crop === 'rice') || {}).unit === 'บาท/กก.');
ok('BOT maize uses rightmost value (7.9 THB/kg)', bot.some(x => x.crop === 'maize' && Math.abs(x.price - 7.9) < 0.001));
ok('BOT sugarcane stays in THB/tonne (798.8)', bot.some(x => x.crop === 'sugarcane' && Math.abs(x.price - 798.8) < 0.001 && x.unit === 'บาท/ตัน'));
ok('BOT longan skipped when all values empty', !bot.some(x => x.crop === 'longan'));
ok('BOT entries all scoped to north region + source label', bot.every(x => x.prov === 'rg:north' && !!x.source));

console.log('BOT 997 (south, first value = current):');
const southHtml = '<table>' +
  '<tr><td>6</td><td>ยางแผ่นดิบ ชั้น 3 (บาท/กิโลกรัม)</td><td>81.61</td><td>75.91</td></tr>' +
  '<tr><td>7</td><td>ผลปาล์มน้ำมันทั้งทะลายคละ (บาท/กิโลกรัม)</td><td>7.54</td><td>7.07</td></tr>' +
  '<tr><td>9</td><td>ทุเรียนหมอนทองภาคใต้ (บาท/กิโลกรัม)</td><td>103.23</td><td>85.00</td></tr>' +
  '</table>';
const sb = normalizeBot(parseBotTable(southHtml), R997);
ok('south rubber 81.61 THB/kg', sb.some(x => x.crop === 'rubber' && Math.abs(x.price - 81.61) < 0.001));
ok('south palm 7.54 THB/kg', sb.some(x => x.crop === 'palm' && Math.abs(x.price - 7.54) < 0.001));
ok('south durian 103.23 THB/kg', sb.some(x => x.crop === 'durian' && Math.abs(x.price - 103.23) < 0.001));
ok('south scope rg:south', sb.every(x => x.prov === 'rg:south'));

console.log('BOT 89 (wholesale, group rows):');
const wsHtml = '<table>' +
  '<tr><td>8</td><td>ยางแผ่นรมควัน 1/</td><td></td><td></td></tr>' +
  '<tr><td>9</td><td>ชั้น 1</td><td>83,370</td><td>80,970</td></tr>' +
  '<tr><td>10</td><td>ชั้น 2</td><td>82,770</td><td>80,370</td></tr>' +
  '<tr><td>12</td><td>ข้าวโพด</td><td>10,620</td><td>9,770</td></tr>' +
  '</table>';
const wb = normalizeBot(parseBotTable(wsHtml), R89);
ok('wholesale rubber RSS1 = 83.37 THB/kg (per tonne ÷1000)', wb.some(x => x.crop === 'rubber' && Math.abs(x.price - 83.37) < 0.001));
ok('wholesale maize = 10.62 THB/kg', wb.some(x => x.crop === 'maize' && Math.abs(x.price - 10.62) < 0.001));
ok('wholesale scope rg:*', wb.every(x => x.prov === 'rg:*'));

console.log('pickers:');
const recs = [ {ปี:2565, ราคา:10}, {ปี:2567, ราคา:12}, {ปี:2566, ราคา:11} ];
const last = lastByYear(recs, r => r['ปี']);
ok('lastByYear picks newest year', last['ปี'] === 2567 && last['ราคา'] === 12);
const mrecs = [ {y:2567, m:5}, {y:2568, m:1}, {y:2568, m:12} ];
const lm = lastByMonth(mrecs, r => r.y, r => r.m - 1);
ok('lastByMonth picks newest (year,month)', lm.y === 2568 && lm.m === 12);
ok('thMonthIdx มกราคม → 0', thMonthIdx('มกราคม') === 0);
ok('thMonthIdx ธันวาคม (with space) → 11', thMonthIdx('ธันวาคม ') === 11);
ok('thMonthIdx unknown → -1', thMonthIdx('มกรร') === -1);
ok('num parses 7,061.1 → 7061.1', num('7,061.1') === 7061.1);
ok('num ignores - (missing)', num('-') === null);

console.log('cache freshness + provenance:');
const snapshotAt = Date.parse('2026-08-15T12:34:56.789Z');
ok('fresh snapshot is reusable before TTL', cacheNeedsRefresh({ at: snapshotAt }, snapshotAt + 59999) === false);
ok('snapshot at TTL requests a refresh', cacheNeedsRefresh({ at: snapshotAt }, snapshotAt + 60000) === true);
ok('missing snapshot requests an initial load', cacheNeedsRefresh(null, snapshotAt) === true);
ok('updated uses cached snapshot timestamp', snapshotUpdatedAt({ at: snapshotAt }, snapshotAt + 9999) === '2026-08-15T12:34:56.789Z');
ok('updated uses current time only when creating a fresh snapshot', snapshotUpdatedAt(null, snapshotAt) === '2026-08-15T12:34:56.789Z');

function responseRecorder(){
  const result = { statusCode: null, headers: {}, body: null };
  result.res = {
    status(code){ result.statusCode = code; return this; },
    setHeader(name, value){ result.headers[name] = value; return this; },
    json(body){ result.body = body; return this; }
  };
  return result;
}

async function withTestRuntime(loader, snapshot, initialNow, run){
  const originalNow = Date.now;
  const originalFetch = global.fetch;
  let now = initialNow;
  Date.now = () => now;
  global.fetch = () => { throw new Error('network access forbidden in prices integration tests'); };
  _setTestRuntime({ loader, snapshot });
  try{
    await run(value => { now = value; });
  } finally{
    Date.now = originalNow;
    global.fetch = originalFetch;
    _resetTestRuntime();
  }
}

async function integrationChecks(){
  console.log('fetchPrices + handler integration (no network):');

  const firstAt = Date.parse('2026-08-15T12:34:56.789Z');
  const snapshotA = {
    at: firstAt,
    prices: [{ crop: 'durian', price: 120, unit: 'บาท/กก.' }],
    errors: []
  };
  const snapshotB = {
    at: firstAt + 60000,
    prices: [{ crop: 'durian', price: 135, unit: 'บาท/กก.' }],
    errors: ['source temporarily unavailable']
  };
  let loads = 0;
  await withTestRuntime(async () => {
    loads++;
    return loads === 1 ? snapshotA : snapshotB;
  }, null, firstAt, async setNow => {
    const initial = await fetchPrices();
    ok('fetchPrices initial call loads a snapshot', initial === snapshotA.prices && loads === 1);

    setNow(firstAt + 59999);
    const beforeTtl = await fetchPrices();
    ok('fetchPrices before TTL reuses the initial snapshot', beforeTtl === snapshotA.prices && loads === 1);

    setNow(firstAt + 60000);
    const atTtl = await fetchPrices();
    ok('fetchPrices at TTL loads the changed snapshot', atTtl === snapshotB.prices && loads === 2);
  });

  const stale = {
    at: Date.parse('2026-08-15T13:34:56.789Z'),
    prices: [{ crop: 'rice', price: 9, unit: 'บาท/กก.' }],
    errors: []
  };
  const refreshed = {
    at: stale.at + 60000,
    prices: [{ crop: 'rice', price: 10, unit: 'บาท/กก.' }],
    errors: []
  };
  let refreshCalls = 0;
  let releaseRefresh;
  let refreshStarted;
  const refreshStartedPromise = new Promise(resolve => { refreshStarted = resolve; });
  const refreshGate = new Promise(resolve => { releaseRefresh = resolve; });
  await withTestRuntime(async () => {
    refreshCalls++;
    refreshStarted();
    await refreshGate;
    return refreshed;
  }, stale, stale.at + 60000, async () => {
    const pending = [fetchPrices(), fetchPrices(), fetchPrices()];
    await refreshStartedPromise;
    ok('concurrent stale callers share one refresh', refreshCalls === 1);
    releaseRefresh();
    const results = await Promise.all(pending);
    ok('concurrent stale callers receive the refreshed prices', results.every(result => result === refreshed.prices));
    ok('shared refresh replaces the stale snapshot', results[0] !== stale.prices);
  });

  const handlerSnapshot = {
    at: Date.parse('2026-08-15T14:34:56.789Z'),
    prices: [{ crop: 'maize', price: 8.5, unit: 'บาท/กก.' }],
    errors: ['BOT 491 — no rows parsed']
  };
  await withTestRuntime(async () => handlerSnapshot, null, handlerSnapshot.at, async () => {
    const recorded = responseRecorder();
    await pricesHandler({ method: 'GET', url: '/api/prices' }, recorded.res);
    const body = recorded.body;
    const keys = ['ok', 'source', 'updated', 'count', 'errors', 'prices'].sort();
    ok('handler returns a successful snapshot response', recorded.statusCode === 200 && !!body);
    ok('handler preserves the public snapshot keys', !!body && Object.keys(body).sort().join('|') === keys.join('|'));
    ok('handler preserves ok and source', body.ok === true && body.source === 'data.go.th (CKAN) + ธนาคารแห่งประเทศไทย');
    ok('handler preserves snapshot updated time', body.updated === snapshotUpdatedAt(handlerSnapshot));
    ok('handler updated equals the snapshot timestamp', body.updated === new Date(handlerSnapshot.at).toISOString());
    ok('handler preserves count', body.count === handlerSnapshot.prices.length);
    ok('handler preserves errors', body.errors === handlerSnapshot.errors);
    ok('handler preserves prices', body.prices === handlerSnapshot.prices);
  });
}

integrationChecks().then(() => {
  console.log('\nprices.test.js: ' + n + ' checks OK');
}).catch(error => {
  console.error(error);
  process.exitCode = 1;
});

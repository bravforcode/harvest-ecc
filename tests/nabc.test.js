/* Harvest Trend · รู้ทันราคา — NABC weekly farmgate parser tests (node, zero deps)
   Fixtures mirror the REAL response captured live 2026-08-17 from
   https://agriapi.nabc.go.th/api/weekly-prices/commod?commod=ทุเรียน. */
'use strict';
const assert = require('assert');
const { _internals } = require('../api/nabc.js');
const { NABC_CROPS, normalizeNabcRow, pickNewest } = _internals;

let n = 0;
function ok(name, cond){
  n++;
  assert.ok(cond, 'FAIL: ' + name);
  console.log('  ✓ ' + name);
}

console.log('NABC crop coverage (16 of 25 — the rest stay on BOT/OAE/model):');
ok('NABC_CROPS maps 16 crops', NABC_CROPS.length === 16);
ok('every entry has a Thai query + app crop id', NABC_CROPS.every(c => c.q && c.id));
const ids = NABC_CROPS.map(c => c.id);
['durian','rice','rubber','pork','egg','cassava'].forEach(id => {
  ok('covers ' + id, ids.includes(id));
});

console.log('unit normalization (weekly farmgate, value is string):');
const kg = normalizeNabcRow({ value: '73.01', unit: 'บาท/กก.' });
ok('บาท/กก. passes through (73.01)', kg && Math.abs(kg.price - 73.01) < 0.001 && kg.unit === 'บาท/กก.');
const tonne = normalizeNabcRow({ value: '16449.49', unit: 'บาท/ตัน' });
ok('rice บาท/ตัน → บาท/กก. (÷1000)', tonne && Math.abs(tonne.price - 16.44949) < 0.001 && tonne.unit === 'บาท/กก.');
const eggs = normalizeNabcRow({ value: '368.17', unit: 'บาท/ร้อยฟอง' });
ok('eggs บาท/ร้อยฟอง → บาท/ฟอง (÷100)', eggs && Math.abs(eggs.price - 3.6817) < 0.001 && eggs.unit === 'บาท/ฟอง');
ok('comma-stripped numbers parse', normalizeNabcRow({ value: '1,234.5', unit: 'บาท/กก.' }).price === 1234.5);
ok('non-numeric value → null', normalizeNabcRow({ value: 'n/a', unit: 'บาท/กก.' }) === null);
ok('zero value → null', normalizeNabcRow({ value: '0', unit: 'บาท/กก.' }) === null);

console.log('newest-record picker (year, month, week):');
const rows = [
  { year_th: 2568, month: '07', week: 4, value: '60' },
  { year_th: 2569, month: '06', week: 1, value: '70' },
  { year_th: 2569, month: '07', week: 3, value: '78.58' },
  { year_th: 2569, month: '07', week: 4, value: '73.01' }
];
const best = pickNewest(rows);
ok('picks max (year, month, week)', best && best.value === '73.01');
ok('empty list → null', pickNewest([]) === null);

console.log('\nnabc.test.js: ' + n + ' checks OK');

/* Harvest Trend · รู้ทันราคา — TMD 7-day weather parser tests (node, zero deps)
   Fixture mirrors the REAL response captured live 2026-08-17 from
   https://data.tmd.go.th/api/WeatherForecast7Days/v2/ (demo/demokey). */
'use strict';
const assert = require('assert');
const { _internals } = require('../api/weather.js');
const { parseTmd, todayForecast, wxFromRain } = _internals;

let n = 0;
function ok(name, cond){
  n++;
  assert.ok(cond, 'FAIL: ' + name);
  console.log('  ✓ ' + name);
}

const pad = x => String(x).padStart(2, '0');

/* real-shaped 7-day block for one province (dates newest-first) */
function forecast7(dates){
  return {
    ForecastDate: dates,
    MaximumTemperature: ['31.0','30.0','29.0','29.0','30.0','32.0','32.0'],
    MinimumTemperature: ['24.0','23.0','23.0','23.0','24.0','24.0','24.0'],
    WindDirection: ['240','240','240','240','240','240','240'],
    WindSpeed: ['5','5','5','5','5','5','5'],
    PercentRainCover: ['70','70','80','80','80','70','60'],
    DescriptionThai: ['ฝนฟ้าคะนอง','ฝนฟ้าคะนอง','ฝนฟ้าคะนอง','ฝนฟ้าคะนอง','ฝนฟ้าคะนอง','ฝนฟ้าคะนอง','ฝนฟ้าคะนอง'],
    DescriptionEnglish: ['Heavy Rain','Heavy Rain','Heavy Rain','Heavy Rain','Heavy Rain','Heavy Rain','Heavy Rain'],
    TemperatureThai: ['ปกติ','ปกติ','ปกติ','ปกติ','ปกติ','ปกติ','ปกติ'],
    TemperatureEnglish: ['Normal','Normal','Normal','Normal','Normal','Normal','Normal']
  };
}

console.log('todayForecast (7-day block, newest first):');
/* no date matches today → falls back to index 0 (newest) */
const d0 = new Date();
/* fixed 2024 dates: guaranteed ≠ today (2026), so the "no match" branch is
   exercised deterministically instead of accidentally matching 17/08/2026 */
const noMatch = forecast7(['23/08/2024','22/08/2024','21/08/2024','20/08/2024','19/08/2024','18/08/2024','17/08/2024']);
const r0 = todayForecast(noMatch);
ok('no match → index 0 (rain 70)', r0 && r0.rainPct === 70 && r0.date === '23/08/2024');
ok('temp parsed as numbers', r0 && r0.tMax === 31 && r0.tMin === 24);
ok('Thai description preserved', r0 && r0.descTh === 'ฝนฟ้าคะนอง');
/* today present at index 3 → that row is used (rain 80) */
const todayStr = pad(d0.getDate()) + '/' + pad(d0.getMonth() + 1) + '/' + d0.getFullYear();
const withToday = forecast7(['23/08/2024','22/08/2024','21/08/2024', todayStr, '19/08/2024','18/08/2024','17/08/2024']);
const r1 = todayForecast(withToday);
ok('exact today match → that index used (rain 80)', r1 && r1.rainPct === 80 && r1.date === todayStr);
ok('empty forecast → null', todayForecast({ ForecastDate: [] }) === null);

console.log('wxFromRain thresholds (maps to engine wxSt):');
ok('70 → wet', wxFromRain(70) === 'wet');
ok('60 → wet (boundary)', wxFromRain(60) === 'wet');
ok('59 → normal', wxFromRain(59) === 'normal');
ok('26 → normal', wxFromRain(26) === 'normal');
ok('25 → dry (boundary)', wxFromRain(25) === 'dry');
ok('0 → dry', wxFromRain(0) === 'dry');

console.log('parseTmd (whole snapshot shape):');
const snap = {
  Provinces: {
    Province: [
      { ProvinceNameThai: 'เชียงราย', SevenDaysForecast: noMatch },
      { ProvinceNameThai: 'กรุงเทพมหานคร', SevenDaysForecast: forecast7(['23/08/2024','22/08/2024','21/08/2024','20/08/2024','19/08/2024','18/08/2024', todayStr]) }
    ]
  }
};
const map = parseTmd(snap);
ok('81 provinces not required — fixture has 2', Object.keys(map).length === 2);
ok('province keyed by Thai name', !!map['เชียงราย'] && !!map['กรุงเทพมหานคร']);
ok('garbage JSON → empty map', Object.keys(parseTmd({})).length === 0);

console.log('\nweather.test.js: ' + n + ' checks OK');

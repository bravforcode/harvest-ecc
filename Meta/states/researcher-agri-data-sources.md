# Researcher: Thai Agri Data Sources (verified 2026-08-17)

Status: COMPLETE + verified live. For architect/coder when building P0 features.

## P0 source #1 — NABC price API (OAE) ✅ LIVE
- Portal: https://agriapi.nabc.go.th/home (docs page verified, data updated 2026-08-13)
- Legacy v1: `https://api.nabc.oae.go.th/v1/prices/daily?product_id=101` (still on nabc.go.th/services)
- New docs endpoints (agriapi.nabc.go.th):
  - Daily (market buying): `GET /api/daily-prices/product?product_name=มะนาว ผลขนาดใหญ่พิเศษ&page=1`
    - Fields: data_date, day, month, year_th (พ.ศ.), product_category, product_name, market_name, province, day_price, unit (บาท/กก., /ตัน, /ร้อยผล)
  - Weekly (FARMGATE ไร่-นา, national avg TH00 or per-province): `GET /api/weekly-prices/commod?commod=กระบือ&page=1`
    - Fields: year_th, month, week, province_code, province_name, product_name, commod, subcommod, value, unit
    - ⭐ Enables F2 spread: daily market price vs weekly farmgate
  - Monthly: `GET /api/monthly-prices/commod?commod=กระบือ&page=1`
  - Production: `GET /api/production/by-commod?commod=ข้าว&api_type=1&page=1` (area/plant/harvest, yield/rai, province-level, year 2568)
  - Index APIs: /production-index-*, /price-index-*
- No key needed on agriapi (free). Legacy api.nabc.oae.go.th needs API key (register 24h approval).
- ⚠ Product names are Thai + grade-specific (e.g. "มะนาว ผลขนาดเล็ก" vs "ผลขนาดใหญ่พิเศษ") — must map to Harvest Trend's 25 crops w/ grade fallback.

## P0 source #2 — TMD weather API ✅ LIVE
- Portal: https://data.tmd.go.th/api/index1.php (version table verified)
- Register: https://data.tmd.go.th/api/registerPre.php → uid/ukey (free)
- Demo creds work for some: `uid=demo&ukey=demokey`
- Endpoints (V2):
  - `WeatherForecast7Days/v2/?uid=api&ukey=api12345&format=json` — 7-day forecast PER PROVINCE (P0 F1) ⭐
  - `WeatherToday/V2/` — daily obs
  - `Weather3Hours/V2/` — 3-hour obs, ~122-125 stations
  - `Weather3HoursByAgro/V1/` — agromet stations
  - `WeatherWarningNews/v2/` — warning news (P1 F5 gov alerts)
  - `RainRegions/v1/` — rain by amphoe/region
- Bonus: NWP high-perf API (grid 3h/10day @18km, 1h/72h @6km, 1h/48h @2km) — https://data.tmd.go.th/nwpapi/register (free, separate)

## Verified-still-true (prior research)
- LINE ≈54M MAU TH; Thai farmers ≈82% smartphone; young farmers LINE 90% → LINE OA + in-app-browser PWA = primary channel
- OAE CKAN catalog.oae.go.th/group/price = 0 datasets (prices moved to NABC API) — do NOT build on CKAN
- DIT fertilizer prices = PDF/HTML advisory (recommended, not enforced) → semi-manual ingest
- DOAE personal datasets (names, national ID, bank, GPS) → aggregates only per PDPA

## Recommended P0 build order
1. F1 weather alerts: TMD WeatherForecast7Days per province → match user's province
2. F2 spread: NABC daily (market) vs weekly (farmgate) → show farmer margin
3. F3 fertilizer reference: DIT PDF scrape/manual + net-profit check vs F2

## Next steps (not done)
- Map NABC Thai product names → 25 crops (needs data.ts crop list + API product list diff)
- Confirm TMD registration approval time + rate limits for prod
- Decide: server-side sync (workers/ckan-mirror pattern exists) vs client fetch — recommend server-side + cache

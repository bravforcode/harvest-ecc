# State: researcher — TMD API Verification (2026-08-17)

## Mission
Verify TMD (data.tmd.go.th) API registration, rate limits, endpoints for Harvest ECC weather integration.

## Findings (verified live today)
- **TMDAPI classic (data.tmd.go.th/api)**: 17 APIs live. Auth = `?uid=..&ukey=..&format=json` query params.
  - Demo creds `uid=demo&ukey=demokey` ✅ WORK (200 on WeatherForecast7Days/v2, WeatherWarningNews/v2, Station/v1).
  - Official example creds also: `uid=api&ukey=api12345` (200).
  - WeatherForecast7Days/v2: returns ALL 81 entries (77 provinces + Pattaya/Hua Hin/Ko Samui/Hatyai) in one call. No province param (ignored — tested). Fields: ForecastDate, Max/Min Temp, WindDir, WindSpeed, PercentRainCover, DescThai/En, TempThai/En × 7 days.
  - WeatherWarningNews/v2: live warning JSON (IssueNo, EffectStart/End, TitleThai/En, WebUrlThai/En PDF).
  - Station/v1: 126 stations, fields StationID/WmoCode/Name/Province/Lat/Lon; covers 64/77 provinces.
  - **No documented rate limit** for classic API (ToS legal clauses only).
- **NWP API (data.tmd.go.th/nwpapi/)**: separate SELF-registration (nwpapi/register), OAuth2 **Bearer token** (header `authorization: Bearer <token>`), NOT uid/ukey.
  - Rate limit: 60 req/min + 100,000 datapoints/hr (headers X-RateLimit-*, X-Datapoint-*). Exceed → HTTP 429.
  - Token shown once at creation, not stored server-side.
- **Registration (classic)**: registerPre.php (ToS, POST accept) → registerFrm.php (form, POST register.php). Required: firstName, lastName, email (FREE MAIL REJECTED: gmail/yahoo/hotmail/outlook/msn), password(≤15), confirmPassword, mobile(10 digit), career, orgName, orgType, telephone(≥9), targetURL, dataType[]≥1, objective. uid/ukey issuance mechanism NOT documented publicly.

## Result
Researcher claims ~95% accurate. All demo endpoints work. NWP auth is Bearer not uid/ukey (minor imprecision). No classic-API rate limit documented.

## Next steps (for controller)
- Register a real TMDAPI account (org email required) to obtain uid/ukey for production.
- Decide: use demo creds for Harvest prototype (works, but ToS requires attribution link to http://data.tmd.go.th).
- Hook NWP only if sub-daily/datapoint forecasting needed (needs separate registration + Bearer).
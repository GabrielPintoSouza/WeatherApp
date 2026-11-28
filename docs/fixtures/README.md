# Fixtures

Test data for the API client, mappers, and window logic. These files are **not** production data.

## Contents

| File | Source | Purpose |
| --- | --- | --- |
| `geocode-london.json` | Real capture | 5 results for `London`: UK, Canada, and three US cities. Includes `timezone`, `population`, `country`, `admin1` |
| `geocode-empty.json` | Real capture | `200` with no `results` — the location-not-found path |
| `forecast-london-3day.json` | Real capture | 72 hourly points, `Europe/London`, `current.time = 1793646000` (`2026-11-02T19:00:00Z`) |
| `forecast-nyc-dst.json` | Real capture | `America/New_York`, 24 local hours per date across the DST change |
| `forecast-truncated.json` | Derived | The London capture trimmed to 10 hourly points, with three `null` measurements |
| `forecast-error-400.json` | Real capture | `{"error":true,"reason":"Latitude must be in range of -90 to 90°. Given: 999.0."}` |
| _no 429 fixture_ | Official rate-limiting guide | Body and headers documented in [`../API.md`](../API.md) §8; mock inline in MSW |

All forecasts were captured on **2026-11-02** with `past_days=1&forecast_days=2`, so they span 2026-11-01 00:00 through 2026-11-03 23:00 local time. Freeze tests at `2026-11-02T19:00:00Z`; the 48-hour window is then exactly 48 points.

The `429` was never observed locally and no live limit was forced. Do not invent a fixture for it: the official rate-limiting guide supplies the documented example, and tests mock it inline while classifying by status only. See [`../DECISIONS.md`](../DECISIONS.md) ADR-018.

## Why there is no synthetic fixture anymore

The previous provider required an API keyless call that was blocked by a shared daily limit, so the old fixtures were synthetic. Open-Meteo allows anonymous captures, so every fixture here except `forecast-truncated.json` is a verbatim response. See [`../reports/2026-11-02-api-errors.md`](../reports/2026-11-02-api-errors.md) for the history.

## How the captures were made

```bash
curl -sS 'https://geocoding-api.open-meteo.com/v1/search?name=London&count=5&language=en&format=json'

curl -sS 'https://geocoding-api.open-meteo.com/v1/search?name=NotARealCityXYZ123&count=5&language=en&format=json'

curl -sS 'https://api.open-meteo.com/v1/forecast?latitude=51.50853&longitude=-0.12574&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,precipitation_probability,weather_code,wind_speed_10m,wind_gusts_10m,wind_direction_10m,is_day&hourly=temperature_2m,relative_humidity_2m,precipitation_probability,precipitation,weather_code,wind_speed_10m,wind_gusts_10m,wind_direction_10m,is_day&past_days=1&forecast_days=2&timezone=auto&timeformat=unixtime&temperature_unit=celsius&wind_speed_unit=kmh&precipitation_unit=mm'

curl -sS 'https://api.open-meteo.com/v1/forecast?latitude=40.7128&longitude=-74.0060&current=temperature_2m,relative_humidity_2m,precipitation_probability,weather_code,wind_speed_10m,is_day&hourly=temperature_2m,relative_humidity_2m,precipitation_probability,precipitation,weather_code,wind_speed_10m,is_day&past_days=1&forecast_days=2&timezone=auto&timeformat=unixtime&temperature_unit=celsius&wind_speed_unit=kmh&precipitation_unit=mm'

curl -sS 'https://api.open-meteo.com/v1/forecast?latitude=999&longitude=0&current=temperature_2m'
```

No key is needed. Do not add one to the URL.

## `forecast-truncated.json`

Generated from `forecast-london-3day.json` by keeping the first 10 entries of every `hourly` array and setting:

- `hourly.precipitation_probability[3] = null`
- `hourly.temperature_2m[4] = null`
- `hourly.weather_code[5] = null`

Regenerate it with the script below; never hand-edit it.

```bash
python3 - <<'PY'
import json
src = json.load(open("docs/fixtures/forecast-london-3day.json"))
keep = 10
out = {k: src[k] for k in src if k != "hourly"}
out["hourly"] = {k: v[:keep] for k, v in src["hourly"].items()}
out["hourly"]["precipitation_probability"][3] = None
out["hourly"]["temperature_2m"][4] = None
out["hourly"]["weather_code"][5] = None
json.dump(out, open("docs/fixtures/forecast-truncated.json", "w"), indent=2)
PY
```

## Regenerating a real capture

1. Run the matching `curl` command above on a date you are willing to freeze tests to.
2. Validate it is JSON and that every `hourly` array has the same length as `hourly.time`.
3. Overwrite the file, keeping the same name.
4. Update the frozen timestamp in `TESTING.md` §3 and any test that asserts fixture-specific values.
5. Note the capture date in the commit message.

## Rules

- Fixtures are inputs. Never edit them by hand to make a test pass; regenerate instead.
- All times are Unix **seconds** (`timeformat=unixtime`). Convert to milliseconds only in the mapper.
- Coordinates in the response are grid-snapped and may differ slightly from the request; do not assert equality with the requested values.
- Weather data in fixtures remains subject to Open-Meteo's CC BY 4.0 licence when displayed outside tests.

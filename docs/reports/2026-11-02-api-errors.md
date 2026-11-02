# API error report — 2026-11-02

> **Historical note (2026-11-02, later the same day):** the project replaced Visual Crossing with Open-Meteo after this diagnosis. The provider contract now lives in [`../API.md`](../API.md); the decision is ADR-010 in [`../DECISIONS.md`](../DECISIONS.md). This report is kept as the record of why the switch happened and of the Visual Crossing behaviors that were observed. Nothing here describes the current implementation.

**Status:** diagnosed; data capture was blocked by the anonymous daily limit. Provider replaced by Open-Meteo; no live capture was ever obtained.
**Scope:** anonymous Visual Crossing Timeline Weather API, no key.
**Author:** implementation agent.
**Evidence:** raw bodies saved in `docs/fixtures/`; commands and headers reproduced below.

## 1. Summary

No successful weather payload was obtained. Two different failures occurred, in this order:

1. **HTTP 400 — gzip required.** The first `curl` calls did not send `Accept-Encoding: gzip`. The API rejects anonymous requests without gzip. This is a client configuration issue, not an API outage.
2. **HTTP 429 — `Maximum daily cost exceeded`.** After enabling gzip, every London request returned 429, including a smaller 2-day range and a `current`-only request. This is the anonymous limit tied to the public IP, not a malformed request.

A separate probe with an invalid location returned **HTTP 400** with `Bad API Request:No valid locations could be determined from the input`, confirming that location validation still works while the daily limit is exhausted.

Additional findings that affect the app:

- CORS is enabled: `access-control-allow-origin: *` was present on both the 400 and 429 responses.
- Error bodies are **plain text** even though `content-type: application/json` is returned.
- The 429 response had no `Retry-After` header.
- A gzip-compliant request still gets a gzip-compressed response (`content-encoding: gzip`).

## 2. Environment

| Item | Value |
| --- | --- |
| Date of initial attempts | 2026-11-02, ~15:26 UTC (file timestamps) |
| Date of final header capture | 2026-11-02, 18:38:38 UTC (`date` response header) |
| Client | `curl 8.14.1` on Linux, HTTP/2 |
| Auth | none (anonymous) |
| API key | none sent |
| Network | general egress working (`api.open-meteo.com` returned 200); Visual Crossing reachable |
| Public IP | omitted deliberately; anonymous limits are shared per public IP |

## 3. Endpoint

```
GET https://weather.visualcrossing.com/VisualCrossingWebServices/rest/services/timeline/{location}/{date1}/{date2}
```

The request that should have returned data:

```
https://weather.visualcrossing.com/VisualCrossingWebServices/rest/services/timeline/London,UK/2026-11-01/2026-11-03
```

### Parameters sent

| Parameter | Value | Notes |
| --- | --- | --- |
| `location` (path) | `London,UK` | comma kept literal in the path |
| `date1` (path) | `2026-11-01` | yesterday relative to 2026-11-02 |
| `date2` (path) | `2026-11-03` | tomorrow relative to 2026-11-02 |
| `unitGroup` | `metric` | °C, km/h, mm |
| `include` | `days,hours,current` | sent as `days%2Chours%2Ccurrent` by `--data-urlencode` |
| `elements` | `datetime,datetimeEpoch,temp,tempmax,tempmin,feelslike,humidity,windspeed,windgust,winddir,precip,precipprob,preciptype,conditions,icon,sunrise,sunset` | sent URL-encoded |

No `key`, `lang`, or `contentType` parameter was sent. `%2C` is just the encoded comma; the API accepts the decoded value.

## 4. Request/response sequence

| # | Request | Encoding | Status | Body |
| --- | --- | --- | --- | --- |
| 1 | London, 3 days | no `Accept-Encoding` | 400 | `Bad API Request:Anonymous requests require gzip response support. Send Accept-Encoding: gzip.` |
| 2 | Invalid location, 3 days | no `Accept-Encoding` | 400 | same gzip message |
| 3 | London, 3 days | `--compressed` | 429 | `Maximum daily cost exceeded` |
| 4 | Invalid location, 3 days | `--compressed` | 400 | `Bad API Request:No valid locations could be determined from the input` |
| 5 | London, 2 days, 30 s later | `--compressed` | 429 | `Maximum daily cost exceeded` |
| 6 | London, `include=current` only | `--compressed` | 429 | `Maximum daily cost exceeded` |
| 7 | London, 3 days (final header capture) | `--compressed` | 429 | `Maximum daily cost exceeded` |
| 8 | Curitiba, `include=current` only | `--compressed` | 429 | `Maximum daily cost exceeded` |

Requests 3, 5, 6, and 8 differ in date range, sections, and location, yet all return the same 429. That rules out query size, date range, `elements`, and one specific location as the cause.

## 5. Exact requests

### 5.1 First attempt — 400 gzip

```bash
curl -sS \
  --get 'https://weather.visualcrossing.com/VisualCrossingWebServices/rest/services/timeline/London,UK/2026-11-01/2026-11-03' \
  --data-urlencode 'unitGroup=metric' \
  --data-urlencode 'include=days,hours,current' \
  --data-urlencode 'elements=datetime,datetimeEpoch,temp,tempmax,tempmin,feelslike,humidity,windspeed,windgust,winddir,precip,precipprob,preciptype,conditions,icon,sunrise,sunset'
```

Response:

```http
HTTP/2 400
content-type: application/json
content-length: 93
```

```text
Bad API Request:Anonymous requests require gzip response support. Send Accept-Encoding: gzip.
```

### 5.2 Gzip-compliant attempt — 429

Only change: `--compressed` added.

```bash
curl --compressed -sS \
  --get 'https://weather.visualcrossing.com/VisualCrossingWebServices/rest/services/timeline/London,UK/2026-11-01/2026-11-03' \
  --data-urlencode 'unitGroup=metric' \
  --data-urlencode 'include=days,hours,current' \
  --data-urlencode 'elements=datetime,datetimeEpoch,temp,tempmax,tempmin,feelslike,humidity,windspeed,windgust,winddir,precip,precipprob,preciptype,conditions,icon,sunrise,sunset'
```

Response headers (2026-11-02 18:38:38 UTC):

```http
HTTP/2 429
date: Mon, 02 Nov 2026 18:38:38 GMT
content-type: application/json
content-length: 47
access-control-allow-origin: *
access-control-allow-methods: GET, POST, DELETE, PUT
access-control-allow-headers: X-Requested-With, Content-Type, X-Codingpedia, X-Signup-Token, X-Vc-Correlation-Id, X-Vc-Transaction-Id
access-control-expose-headers: X-Vc-Transaction-Id
x-powered-by: Visual Crossing Weather
vary: Accept-Encoding
content-encoding: gzip
```

Body after decompression:

```text
Maximum daily cost exceeded
```

First bytes of the body: `4d 61 78 69 6d 75 6d` → `Maximum…`, not `{`. There is no JSON object to parse.

### 5.3 Invalid location — 400

```bash
curl --compressed -sS \
  --get 'https://weather.visualcrossing.com/VisualCrossingWebServices/rest/services/timeline/NotARealCityXYZ123/2026-11-01/2026-11-03' \
  --data-urlencode 'unitGroup=metric' \
  --data-urlencode 'include=days,hours,current'
```

Response:

```http
HTTP/2 400
content-type: application/json
content-length: 85
access-control-allow-origin: *
```

```text
Bad API Request:No valid locations could be determined from the input
```

### 5.4 Smaller retry — still 429

```bash
curl --compressed -sS \
  --get 'https://weather.visualcrossing.com/VisualCrossingWebServices/rest/services/timeline/London,UK/2026-11-02/2026-11-03' \
  --data-urlencode 'unitGroup=metric' \
  --data-urlencode 'include=days,hours,current' \
  --data-urlencode 'elements=datetime,datetimeEpoch,temp,tempmax,tempmin,humidity,windspeed,precip,precipprob,conditions,icon'
```

```text
HTTP 429 — Maximum daily cost exceeded
```

### 5.5 Current conditions only — still 429

```bash
curl --compressed -sS \
  'https://weather.visualcrossing.com/VisualCrossingWebServices/rest/services/timeline/London,UK?unitGroup=metric&include=current'
```

```text
HTTP 429 — Maximum daily cost exceeded
```

### 5.6 Second valid location — still 429

```bash
curl --compressed -sS \
  'https://weather.visualcrossing.com/VisualCrossingWebServices/rest/services/timeline/Curitiba,BR?unitGroup=metric&include=current&elements=datetime,datetimeEpoch,temp,conditions,icon'
```

```text
HTTP/2 429 — 2026-11-02 18:39:30 UTC — Maximum daily cost exceeded
```

This confirms the budget is tied to the caller (public IP), not to London or to the request size.

## 6. Analysis

### 6.1 Why the 400 happened

`curl` does not send `Accept-Encoding` unless `--compressed` is used. Visual Crossing requires gzip for anonymous access, probably to keep free responses small. The browser `fetch` API sets gzip automatically and the header is not controllable from JavaScript, so the app should not need any special code. The failure only affected command-line capture.

Do **not** add a custom `Accept-Encoding` header in the app; forbidden headers are ignored by browsers and the platform already does the right thing.

### 6.2 Why the 429 happened

`Maximum daily cost exceeded` means the anonymous daily cost budget for the public IP was already spent. Evidence:

- The first gzip-compliant request already returned 429.
- Reducing from 3 days to 2 days did not help.
- Requesting only `current` did not help.
- A second valid location (Curitiba, BR) also returned 429.
- The invalid location returned 400, not 429.
- No `Retry-After` or reset timestamp was provided.

The most likely cause is a shared egress IP whose budget was consumed by other traffic, or prior anonymous usage from the same IP. The exact reset window is not documented in the response.

The endpoint, path, and parameters are accepted: an invalid location is rejected with a distinct 400, and a valid location reaches the quota check. This is not a malformed-URL error.

### 6.3 What this does not tell us

- Whether a successful 200 response also returns `access-control-allow-origin: *` (the 400/429 do).
- Whether `include=current` returns `currentConditions` when `date1` is in the past.
- The real response shape and real values for `currentConditions` and `hours`.
- Whether 400 responses count toward the daily cost.

## 7. Impact on the project

| Area | Impact |
| --- | --- |
| Fixtures | `london-3day.synthetic.json` is synthetic, as documented |
| Error fixtures | `location-not-found.txt` and `rate-limited.txt` are real captures |
| CORS | Strong positive signal (`*` on error responses); success still to confirm |
| API client | Error-body handling must use `response.text()`; plain text under a JSON content type |
| Roadmap Phase 1 | CORS success check remains; data capture can wait for the limit reset |
| Development | UI and MSW-based tests can proceed without live data |

## 8. Recommendations

1. Keep the API integration as specified: `--compressed` for manual tools, no custom headers in the browser.
2. Parse errors as text first and classify by status; never `JSON.parse` an error body.
3. Do not auto-retry 429. Show the `rate_limited` message and let the user retry manually.
4. Keep the 3-day range, limited `elements`, and 10-minute cache; they reduce cost but do not bypass the daily budget.
5. Capture a real fixture later, preferably from a different network, and replace the synthetic file per `docs/fixtures/README.md`.
6. Confirm the 200-response CORS header during the Phase 1 browser spike.
7. Revisit the no-key decision only if the shared anonymous limit proves unworkable; that requires a new ADR and a registered account.

## 9. Reproduction

The failure is reproducible without a key:

```bash
curl --compressed -sS -D - \
  --get 'https://weather.visualcrossing.com/VisualCrossingWebServices/rest/services/timeline/London,UK/2026-11-01/2026-11-03' \
  --data-urlencode 'unitGroup=metric' \
  --data-urlencode 'include=days,hours,current'
```

Expected while the budget is exhausted:

```text
HTTP/2 429
Maximum daily cost exceeded
```

If it returns 200, the budget has reset (or the egress IP changed). Capture that response as the real fixture.

## 10. Open questions

- When does the anonymous daily budget reset? (No header indicates it.)
- Is the budget per IP, per subnet, or per account-less client fingerprint?
- Do 400 responses consume budget?
- Is the limit shared with other users behind the same NAT/egress IP?

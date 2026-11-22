# UX specification

## 1. Screen structure

Single page, no routing. One screen at a time inside the same shell.

```
┌──────────────────────────────────────────────────────────┐
│ WeatherApp                                               │
│ Current conditions and the next 24 hours                 │
│                                                          │
│ [ City name or lat,lon                 ] [ Search ]      │
├──────────────────────────────────────────────────────────┤
│                                                          │
│  London, England, United Kingdom                         │
│  ┌────────────────────────────────────────────────────┐  │
│  │  ☁  11 °C          Partly cloudy                   │  │
│  │      Wind 16 km/h · Rain 0% · Feels like 8 °C      │  │
│  │      Updated 19:05 · local time                    │  │
│  └────────────────────────────────────────────────────┘  │
│                                                          │
│  48-hour window · 24 hours before and after now          │
│  ┌────┬────┬────┬────┬────┬────┬────┬────┬────┬────┐     │
│  │19h │20h │21h │22h │23h │00h │01h │02h │03h │... │     │
│  │ ☁  │ ☁  │ 🌧 │ 🌧 │ ☁  │ ☁  │ 🌙 │ 🌙 │ 🌙 │     │
│  │11° │10° │10° │9°  │9°  │8°  │8°  │7°  │7°  │     │
│  │ 0% │10% │75% │75% │40% │20% │15% │10% │10% │     │
│  └────┴────┴────┴────┴────┴────┴────┴────┴────┴────┘     │
│            ← scroll horizontally on narrow screens       │
│                                                          │
│  Weather data by Open-Meteo.com · CC BY 4.0              │
└──────────────────────────────────────────────────────────┘
```

## 2. Components

| Component | Responsibility |
| --- | --- |
| `SearchBar` | Labeled text input, submit button, Enter support, disabled while a request is in flight |
| `SearchResults` | Up to 5 place buttons with name, region, country, and population; focusable heading |
| `CurrentWeather` | Place label, big temperature, icon, condition text, wind, rain chance, feels-like, updated time, estimated badge, refresh control with its busy state |
| `HourlyTimeline` | Horizontal list of 48 items, "Now" marker, past/future styling, keyboard scrolling |
| `HourlyItem` | Hour, icon, temperature, rain chance; accessible text for the whole item |
| `StatusMessage` | Empty, loading, error, and partial-data notices |
| `Attribution` | Required Open-Meteo link plus licence link, always visible with data |

## 3. States

### 3.1 Idle (first load)

- Title, one-sentence explanation, search field, and an example hint.
- Copy: **"Search for a city to see current conditions and the next 24 hours."**
- Hint: `Try "London", "São Paulo", or paste coordinates like -25.43,-49.27.`
- No API request.

### 3.2 Choosing a location

Shown when geocoding returns one or more places. Never skipped automatically.

```
Choose a location
5 places match "London"

┌────────────────────────────────────────────────┐
│ London, England, United Kingdom                │
│ ≈ 8.9M people                                  │
└────────────────────────────────────────────────┘
┌────────────────────────────────────────────────┐
│ London, Ontario, Canada                        │
│ ≈ 422K people                                  │
└────────────────────────────────────────────────┘
```

- Heading `<h2>` receives focus when the list appears, so screen-reader users hear it.
- Each row is a `<button>` inside an `<li>`; the whole row is the target, minimum 44 px tall.
- Primary line: `name, admin1, country`, skipping duplicates.
- Secondary line: population in compact form, omitted when absent.
- A "Back to search" action is not needed: the input stays visible and editable above.
- The live region announces **"5 places found."** (singular: **"1 place found."**).

### 3.3 Loading

- First load (no previous view): skeleton blocks shaped like the current card and timeline; `aria-busy="true"` on the main region.
- Search or selection with a previous view: keep the previous data visible and dim it slightly; the submit button shows progress. Do not replace it with a skeleton.
- Refresh: keep the existing data visible, dim it slightly, show a spinner inside the refresh button, and announce **"Refreshing weather…"** in the live region. The button is disabled, exposes `aria-busy="true"`, changes its label to **"Refreshing…"**, and receives focus again when the request finishes.

### 3.4 Success

- Show the place label from the selected geocoding result (or the pasted coordinates).
- Temperature rounded to a whole degree; wind one decimal; rain chance integer.
- Show temperature, wind, chance of rain, and the text condition; show feels-like and humidity when present.
- If a value is missing or `null`, render `—` and keep the layout stable.
- If `currentIsEstimated` is true, show a small badge: **"Estimated from hourly data"**.
- Re-searching keeps the current place visible while the new request runs.

### 3.5 Partial timeline

When `coverage === "partial"`, keep the card and render the hours that exist, followed by an inline notice:

> Some hours are unavailable for this location. Showing what Open-Meteo returned.

### 3.6 Errors

| Kind | Copy | Action |
| --- | --- | --- |
| `location_not_found` | We couldn't find that place. Check the spelling and try again. | None; focus stays in the input |
| `rate_limited` | Open-Meteo is limiting requests right now. Try again in a minute. | Retry button |
| `network` | Couldn't reach Open-Meteo. Check your connection. | Retry button |
| `server` | Open-Meteo returned an error. Try again. | Retry button |
| `invalid_response` | We received unexpected weather data. Try again. | Retry button |
| Invalid coordinates (client) — `invalid_coordinates` | Enter coordinates as latitude,longitude, for example -25.43,-49.27. | None; focus stays in the input |

Error layout:

- Inline banner above the results, inside the single polite live region. Do not add a second live region or use `role="alert"` for the same message.
- If previous data exists, the banner appears above it; the data stays visible.
- Never show status codes, stack traces, or raw API bodies to the user.

## 4. Copy

Centralize user-facing strings in `src/copy.ts` only if reuse grows; inline constants are acceptable for v1. Keep this tone:

- Direct, no exclamation marks.
- Sentence case for messages; title case for buttons.
- Units attached with a non-breaking space where supported: `11 °C`, `16 km/h`.
- Time format: 24-hour, `HH:mm` (`en-GB`), always in the location's timezone.
- Date labels inside the timeline are not needed for 48 hours, but include the weekday when the hour crosses midnight: `Tue 00:00`.
- Place label never includes a postal code.

## 5. Timeline behavior

- Window: 24 hours before and after the current hour; 48 items when data is complete.
- Order: ascending, left to right; the most recent past is immediately left of "Now".
- Auto-scroll: on first render, scroll so the "Now" item is visible (roughly one third from the left). Do not animate if `prefers-reduced-motion` is set.
- Item width: `4.5rem`; gap `0.5rem`; `scroll-snap-align: start`.
- Past items: `opacity: 0.65` and no hover lift. Future items: full contrast.
- Current item: accent top border, `Now` label, bold hour.
- Each item's accessible name combines values: `"19:00, Partly cloudy, 11 degrees Celsius, 0 percent chance of rain"`. Unknown rain chance reads `"chance of rain unavailable"`.
- Keep the visible text compact; the condition text lives in the accessible name and in the current card.
- Keyboard: the scroll container is focusable; arrow keys scroll natively once focused. Do not trap focus.

## 6. Search behavior

- Visible `<label for="location">` reading **"Location"**; placeholder `City name or lat,lon`.
- Submit disabled when the trimmed input is shorter than 2 characters or a request is in flight.
- On submit, trim and collapse internal whitespace; keep accents.
- Coordinate input is detected with `^[+-]?(?:\d+(?:\.\d*)?|\.\d+)\s*,\s*[+-]?(?:\d+(?:\.\d*)?|\.\d+)$`; latitude must be `-90..90` and longitude `-180..180`. A numeric pair that fails the range check shows the `invalid_coordinates` message instead of becoming a place-name search.
- No postal-code search. No datalist or autocomplete in v1.
- After a successful load, move focus to the results heading so screen-reader users hear the place. Add `tabIndex={-1}` to it.
- After geocoding returns matches, move focus to the selection heading instead.

## 7. Responsive layout

| Width | Layout |
| --- | --- |
| < 480 px | Single column; current card stacks values in a 2×2 grid; timeline scrolls; search full width; selection rows full width |
| 480–900 px | Single column, card values in one row, timeline scrolls |
| > 900 px | Centered content, max-width `72rem`; timeline shows as many items as fit and still scrolls |

No horizontal page scroll at 320 px. Touch targets at least 44×44 px, including the attribution links. The refresh control shares the card header and wraps below the place name when space is tight.

## 8. Accessibility checklist

- [x] Every input has a programmatic label.
- [x] Focus ring visible on all interactive elements.
- [x] Selection heading receives focus when results appear; results heading receives focus after a successful load.
- [x] Status changes announced in a single polite live region.
- [x] Errors announced politeness-only through the same live region; no duplicate `role="alert"`.
- [x] Icons are decorative (`aria-hidden`) and conditions are always text.
- [x] Timeline has a list role/label and each item has a full accessible name.
- [x] Refresh exposes `aria-busy` and an updated label.
- [x] Contrast: text ≥ 4.5:1; large text ≥ 3:1; muted past hours still pass.
- [x] Horizontal scroll container is keyboard-scrollable.
- [x] `prefers-reduced-motion` disables auto-scroll animation and spinners degrade gracefully.
- [x] Page has one `<h1>`; sections use `<h2>`.

Phase 7 verified the contrast ratios on the light surface: muted text 5.83:1, past hour text 5.51:1, past rain text 4.75:1, accent 5.17:1, warning 5.02:1.

## 9. Visual tokens (v1)

| Token | Value |
| --- | --- |
| Background | `#f6f7f9` light / `#0f141a` dark (optional) |
| Surface | `#ffffff` / `#171d25` |
| Text | `#101828` / `#e8edf4` |
| Muted text | `#5b6675` / `#9aa6b6` |
| Accent | `#2563eb` |
| Rain | `#2563eb` |
| Warning | `#b45309` |
| Radius | `12px` cards, `999px` pills |
| Spacing scale | `4, 8, 12, 16, 24, 32, 48` |

Dark mode is optional for v1; if added, use `prefers-color-scheme` and keep the same semantics.

## 10. Icon mapping

Emoji are acceptable for v1; the text label is authoritative. Day/night variants use the API's `is_day`; never infer from clock time.

| `WeatherIcon` | WMO codes | Day | Night |
| --- | --- | --- | --- |
| `clear` | 0 | ☀️ | 🌙 |
| `partly-cloudy` | 1, 2 | ⛅ | ☁️ |
| `cloudy` | 3, unknown | ☁️ | ☁️ |
| `fog` | 45, 48 | 🌫️ | 🌫️ |
| `drizzle` | 51–57 | 🌦️ | 🌦️ |
| `rain` | 61–67 | 🌧️ | 🌧️ |
| `showers` | 80–82 | 🌧️ | 🌧️ |
| `snow` | 71–77, 85, 86 | 🌨️ | 🌨️ |
| `thunder` | 95, 96, 99 | ⛈️ | ⛈️ |

## 11. Do not

- Add a °C/°F toggle.
- Add geolocation.
- Add a map or radar.
- Add a login or favorites.
- Add postal-code search.
- Auto-pick a geocoding result without showing the list.
- Auto-refresh on a timer.
- Show a full-page spinner that hides previously loaded data on refresh.
- Hide attribution or the licence link on small screens.

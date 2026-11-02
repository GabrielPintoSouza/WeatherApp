# WeatherAPP

## Description

A web application that shows current weather and a 48-hour outlook for a city. It uses [Open-Meteo](https://open-meteo.com/) for both place lookup and forecast data — no account and no API key — and the interface is built with TypeScript and React.

For the full specification, see the [`docs/`](docs/) directory. The entry point is [`docs/README.md`](docs/README.md).

## Functionalities

- The user enters a city name (or pastes coordinates) into an input field.
- When several places share a name, the user picks the right one from a list of up to five matches.
- The app shows temperature, wind speed, likelihood of rain, and the general weather (e.g. Clear sky, Rain, Overcast).
- The app shows the previous and next 24 hours around the current hour.
- The weather outlook can be refreshed by the user.
- Units are metric only: °C, km/h, mm, %.

## Data and licence

Weather data by [Open-Meteo.com](https://open-meteo.com/), licensed under [CC BY 4.0](https://open-meteo.com/en/licence). This project uses the free tier, which is limited to non-commercial use.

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

## Screenshots

### Mobile

<img width="376" height="560" alt="mobile1" src="https://github.com/user-attachments/assets/6bcb99e4-3cff-43e5-83e7-18fd78aac591" />

<img width="376" height="560" alt="mobile2" src="https://github.com/user-attachments/assets/ac3ebe18-1155-4bba-8be1-a15bb91efe82" />

<img width="376" height="560" alt="mobile3" src="https://github.com/user-attachments/assets/628c22b4-092c-4e69-976f-346aa759c4e4" />

<img width="376" height="560" alt="mobile4" src="https://github.com/user-attachments/assets/87602c62-b9ab-4526-afc7-bf7db976c727" />

### Desktop

<img width="1017" height="623" alt="desktop" src="https://github.com/user-attachments/assets/bfbc9ada-d573-4841-bc5f-3835e4867381" />


## Running it

The app is a static bundle; the container only packages it. Both paths need Node 24+ or Docker.

### Locally

```bash
npm install
npm run dev        # http://localhost:5173
```

### With Docker

```bash
sudo docker compose --profile dev up --build          # hot reload on http://localhost:5173
sudo docker compose --profile demo up --build -d      # production build on http://localhost:8080
```

`sudo` is only needed while your user is not in the `docker` group. Both ports are published to `127.0.0.1`. The VS Code dev container reuses the `dev` stage: **Reopen in Container**.

Full instructions, verification commands, and troubleshooting: [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

## Data and licence

Weather data by [Open-Meteo.com](https://open-meteo.com/), licensed under [CC BY 4.0](https://open-meteo.com/en/licence). This project uses the free tier, which is limited to non-commercial use.

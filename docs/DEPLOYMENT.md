# Deployment

How WeatherApp is built and served. The app is a static bundle: no backend, no runtime secrets, no server-side rendering. The container is packaging only, so it does not reopen ADR-001.

## 1. Artifacts

| File | Purpose |
| --- | --- |
| `Dockerfile` | Stages `deps` → `build` → `dev` / `runtime` |
| `.dockerignore` | Keeps `node_modules`, `dist`, `.git`, `docs`, and Markdown out of the build context |
| `docker-compose.yml` | Two profiles: `dev` (5173) and `demo` (8080) |
| `nginx/default.conf` | SPA fallback, gzip, cache rules, `/healthz` |
| `nginx/security-headers.conf` | Security headers and CSP, included once at server level |
| `.devcontainer/devcontainer.json` | VS Code dev container on the `dev` stage |

## 2. Prerequisites

- Docker Engine with Compose v2 (`docker compose version`). Tested with CLI 29.9 and Compose 5.6.
- Access to the Docker daemon. On this machine the socket is `root:docker` and the user is not in the `docker` group, so every command below is prefixed with `sudo`.
- No API key, no `.env` file, no build secret. Nothing is read from the environment at build time.

Optional, one-time, so `sudo` is no longer needed:

```bash
sudo usermod -aG docker "$USER"   # then log out and back in
docker run --rm hello-world
```

## 3. Development profile

```bash
sudo docker compose --profile dev up --build
```

- Serves <http://localhost:5173> with hot reload.
- The host directory is bind-mounted at `/app`; an anonymous volume covers `/app/node_modules` so the mount cannot hide the installed dependencies.
- The first start runs `npm ci` inside that volume (the `[ -d node_modules/vite ]` guard skips it afterwards).
- The container runs as `node` (uid 1000), the same uid as the host user, so it does not create `root`-owned files in the working tree.
- Vite binds `0.0.0.0` inside the container; the port is published to `127.0.0.1` only.

Ports are always published to loopback. Change `127.0.0.1` to `0.0.0.0` in `docker-compose.yml` only when a reverse proxy on another host must reach it.

## 4. Demo profile

```bash
sudo docker compose --profile demo up --build -d
```

- Builds `dist/` with `tsc -b && vite build`, then copies it into `nginxinc/nginx-unprivileged:1.31-alpine`.
- Serves <http://localhost:8080> as uid 101 (non-root), so the container image needs no privileged port and no added capability.
- `restart: unless-stopped` keeps it up across daemon restarts.
- `security_opt: no-new-privileges:true` is set.

Tear down:

```bash
sudo docker compose --profile demo down
```

## 5. Verification

```bash
# container is healthy
sudo docker compose --profile demo ps

# body
curl -s http://localhost:8080/ | head -5

# cache policy: no-cache for HTML, one year for hashed assets
curl -sI http://localhost:8080/ | grep -i cache-control
curl -sI "http://localhost:8080$(curl -s http://localhost:8080/ | grep -o '/assets/[^"]*\.js' | head -1)" | grep -i cache-control

# gzip
curl -sI -H 'Accept-Encoding: gzip' "http://localhost:8080$(curl -s http://localhost:8080/ | grep -o '/assets/[^"]*\.css' | head -1)" | grep -i content-encoding

# security headers and CSP
curl -sI http://localhost:8080/ | grep -iE 'content-security-policy|x-content-type|x-frame|referrer-policy|permissions-policy'

# health endpoint
curl -s http://localhost:8080/healthz

# image size
sudo docker image ls weatherapp:demo
```

After a successful `curl`, open <http://localhost:8080> in a browser and confirm the console has **no CSP violations**. The policy allows `connect-src` only for `api.open-meteo.com` and `geocoding-api.open-meteo.com`; a wrong host there breaks every search while the page still loads.

## 6. Publishing to a demo host

Publication is manual by design — there is no CI workflow.

```bash
# on the machine that built it
sudo docker save weatherapp:demo | gzip > weatherapp-demo.tar.gz

# copy the archive to the host, then there
gunzip -c weatherapp-demo.tar.gz | sudo docker load
sudo docker run -d --name weatherapp --restart unless-stopped -p 127.0.0.1:8080:8080 weatherapp:demo
```

Or copy the repository and run the `demo` profile there. Either way, the host needs only Docker.

## 7. HTTPS

The image speaks HTTP on 8080. Terminate TLS in front of it — Caddy, Traefik, or the provider's load balancer — and keep the app port bound to loopback:

```caddyfile
weather.example.com {
    reverse_proxy 127.0.0.1:8080
}
```

Do not add TLS to the nginx container. Certificate renewal inside the image would need volumes and a scheduler for no benefit.

## 8. What must never go into the build

- **API keys or tokens.** Open-Meteo is anonymous; there is nothing to inject.
- **`VITE_*` variables** become part of the public bundle. Only put public configuration there, e.g. an analytics id you are willing to publish.
- **`.env` files.** They are excluded by `.dockerignore` and are not used.

## 9. Container layout

| Stage | Base | Runs as | Contains |
| --- | --- | --- | --- |
| `deps` | `node:24-alpine` | root | `node_modules` from `npm ci` |
| `build` | `deps` | root | `dist/` |
| `dev` | `deps` | `node` (1000) | source, Vite dev server |
| `runtime` | `nginxinc/nginx-unprivileged:1.31-alpine` | `nginx` (101) | `dist/` + nginx config |

Only `runtime` is deployed. It contains no Node, no `node_modules`, and no source.

## 10. Troubleshooting

| Symptom | Cause | Fix |
| --- | --- | --- |
| `permission denied ... /var/run/docker.sock` | User not in the `docker` group | Prefix with `sudo` or run `sudo usermod -aG docker "$USER"` |
| `vite: not found` on the dev profile | `node_modules` volume is empty | Restart the service; the command runs `npm ci` when `node_modules/vite` is missing |
| `EADDRINUSE` on 5173 or 8080 | Host port already taken | Stop the other process or change the published port |
| Hot reload does nothing on macOS/Windows | File events are not delivered through the bind mount | Set `server.watch.usePolling` in `vite.config.ts` |
| Page loads but styling or icons fail | CSP missing `style-src 'unsafe-inline'` or `img-src data:` | Update `nginx/security-headers.conf`, rebuild |
| Searches fail with a CSP error in the console | `connect-src` does not list the Open-Meteo hosts | Fix the policy, rebuild |
| `nginx: [emerg] unknown directive` | Config edited without a rebuild | Rebuild the `runtime` stage |
| Container is `unhealthy` | `/healthz` unreachable or nginx failed to start | `sudo docker compose --profile demo logs` |
| Build is slow after a `sudo` build | Root-owned layer cache is not reused by a non-root daemon | Keep using `sudo`, or join the `docker` group |

## 11. Definition of done

- [x] `npm run build`, `npm run lint`, and `npm run format:check` pass on the host (clean `npm ci`, 2026-11-28).
- [ ] `--profile dev` serves with hot reload on `127.0.0.1:5173`.
- [ ] `--profile demo` responds `200` on `127.0.0.1:8080` and reports `healthy`.
- [ ] `index.html` is `no-cache`; `/assets/*` is cached for a year; gzip is on.
- [ ] The CSP header is present and the browser console shows no violations.
- [ ] The dev container opens the project as `node` and can run `npm run dev`.
- [x] `docs/DECISIONS.md` ADR-016 is still accurate (unchanged in Phase 8).

# Deploy Plateline on a Zima server

What this runs: a small web server (nginx) that serves the app's files. Your training data, photos and settings never reach the server: they live in the browser on your phone. The server only hands out the app.

Files in this folder
- `site/`  the built app (installable, works offline). Not committed: run `deploy/make-release.sh` to generate it
- `nginx.conf`  server settings, including a rule that stops the page sending data anywhere
- `docker-compose.yml`  the app, plus an optional Cloudflare tunnel
- `.env.example`  where the tunnel token goes

## 1. Put the files on the Zima

Copy this whole folder to the Zima, for example to `/DATA/AppData/plateline` (the usual app-data location on ZimaOS/CasaOS; check on your device). Use the Files app, or `scp -r deploy/* user@zima-ip:/DATA/AppData/plateline/`.

## 2. Start it (local test first)

SSH into the Zima, then:

    cd /DATA/AppData/plateline
    docker compose up -d plateline

Open `http://<zima-ip>:8080` on your phone (same Wi-Fi). The app loads. Camera and "Install app" do NOT work yet on plain http: that needs the HTTPS tunnel below. Everything else does.

(ZimaOS alternative: App Store, Custom Install, paste `docker-compose.yml`, and change the two `./` volume paths to full paths such as `/DATA/AppData/plateline/site`.)

## 3. Cloudflare tunnel (gives you HTTPS from outside)

1. Cloudflare dashboard: Zero Trust, Networks, Tunnels, Create a tunnel, type Cloudflared. Name it `plateline`.
2. Copy the token it shows. On the Zima: `cp .env.example .env`, then paste the token after `TUNNEL_TOKEN=`.
3. In the tunnel's Public Hostname tab add: your subdomain (for example `train.yourdomain.com`), service type `HTTP`, URL `plateline:80`.
4. Start the tunnel: `docker compose --profile tunnel up -d`
5. Recommended: Zero Trust, Access, Applications, Add, Self-hosted, your hostname, with a policy that allows only your own email (one-time PIN). The app has no login of its own, and this keeps strangers out of the page. Your data is not on the server either way.

Keep the hostname fixed. Browser storage belongs to the address, so a new address starts with an empty app.

## 4. Install on the Pixel

Open `https://train.yourdomain.com` in Chrome, menu, Install app (or "Add to Home screen"). Test: open it once online, switch on airplane mode, open it from the home screen. It should still load. Camera for the posture check asks for permission once.

## Updating

Rebuild (`npm run build` in `packages/web`), replace the contents of `site/` with the new `dist/`, done. Phones pick the new version up the next time they open it online. No restart needed.

## Back up your data

Settings, Export saves a JSON file of everything (numbers only, no photos). There is no import button yet, so keep exports as a record. Clearing the browser's site data erases the app's data.

## Publishing on the web (Cloudflare tunnel) and installing on a phone

1. In your existing tunnel, add a public hostname, for example `plateline.haos.online`, with the service `http://192.168.1.25:8480`.
2. Do not forward port 8480 on the router. Only the tunnel should reach it. The login rate limit trusts the `CF-Connecting-IP` header that Cloudflare adds.
3. Keep `PLATELINE_ALLOW_SIGNUP=0` once your account exists.
4. On the phone, open the https address in Chrome, sign in, then menu, Install app. Add a passkey in Settings, App so you can sign in with the fingerprint.
5. Optional: put Cloudflare Access (one-time email code) in front of the hostname. Set the session length to the maximum, otherwise the installed app will show a Cloudflare page when the session expires. The manifest link already sends credentials so installing keeps working behind Access.

What the server does: scrypt password hashing, 10 failed sign-ins per 15 minutes per address, signed 90-day tokens, strict CSP, HSTS over https, no third-party requests. Data lives in `/DATA/AppData/plateline/data`: back that folder up.

## Default routines

To have your own routines appear without importing them on each device, save the routine file as
`/DATA/AppData/plateline/data/routines.json` (the data folder). Signed-in users get them the next time the app
syncs. The file stays on your server: don't commit a program you bought to the repository.

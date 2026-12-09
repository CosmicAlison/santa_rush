# Sleigh Race

Pixel-art online Christmas sleigh racing for up to 4 players. Quick match with strangers, or a private room with friends (invite link or 5-letter code), with optional bot fill.

## Run it

```
npm install
npm start
```

Open http://localhost:8787. To test multiplayer, open a second tab: click **Play with friends** in one, then paste the invite link (or code) in the other.

`original.html` is the single-file prototype this was split from, kept for reference.

## Layout

```
index.html, style.css      page shell + styles
src/main.js                boot and screen flow (start → lobby → race → results)
src/core/                  pure game data and helpers, no platform or network code
  themes.js util.js painter.js   art (all sprites are drawn procedurally)
  catalog.js                     characters, Workshop items, perks, coin rewards
  audio.js                       SFX + music
  profile.js                     coins/unlocks/loadout, saved via the platform's storage
src/game/game.js           race sim + rendering; takes a match config, talks to the net only via send/netIn
src/net/
  transport.js             multiplayer interface (the contract every backend implements)
  relay-transport.js       our WebSocket relay backend
  index.js                 picks the backend
  session.js               lobby + match setup on top of any transport
src/platform/
  platform.js              platform interface (storage, user, gameplay events, invites)
  local.js                 localStorage (default)
  crazygames.js            CrazyGames SDK v3 (data, user, gameplayStart/Stop, invite links)
  index.js                 picks the adapter (auto on crazygames domains, or ?platform=)
src/ui/                    lobby, Workshop, results screens
server/server.js           static file server + room relay on /ws
```

## Adding a platform or multiplayer SDK

- **Platform** (Poki, itch, a Steam wrapper...): copy `src/platform/local.js`, implement the methods listed in `platform.js`, register it in `src/platform/index.js`.
- **Multiplayer backend** (Photon, Colyseus, PlayroomKit, Nakama...): implement the interface in `src/net/transport.js` (connect, quickMatch, createRoom, joinRoom, send, room events) and return it from `src/net/index.js`. Nothing in the game or UI changes.

## How online races work

- The server only relays messages and manages rooms. It does not run the game.
- Each client runs its own sleigh and sends its state 15 times a second. The room host also runs the bots.
- Hits are decided by the victim's own client, so you never get hit by a laggy ghost.
- If a player leaves mid-race, a bot takes over their sleigh. If the host leaves, the next player takes over the bots.
- Quick match: a public room starts 5 s after the first player joins (instantly at 3), and empty seats are auto-filled.
- Friends room (up to 4): the host starts when ready. "Fill empty seats with bots" is on by default; turn it off for humans only.

Since clients are trusted, a cheater could fake their own results. That is fine for casual play; ranked play would need a server-side sim later.

## Config

- `?server=wss://host/ws` or `window.SLEIGH_SERVER_URL` points the client at another relay.
- `?platform=local|crazygames` forces a platform adapter.
- `#day` / `#night` forces a theme.
- `PORT` env var sets the server port (default 8787).

## Production server (Render)

- `ALLOWED_ORIGINS`: comma-separated page origins allowed to connect (your Cloudflare site). Unset allows any origin, which is fine for local dev only.
- Health check: `GET /health`.
- Dropped players keep their seat for 10 s and the game reconnects them automatically. If the host drops, another player takes over the bots at once.
- Silent connections are detected within about 8 s (WebSocket ping every 4 s).
- Messages are capped at 16 KB and 60 per second per player. Clients that flood are disconnected.
- Smoke test against a running server: `node server/smoke-test.mjs`.

## Self-hosting with Coolify (VPS)

The `Dockerfile` builds only the multiplayer server (Node 22 plus the `ws` package). The game itself is served by Cloudflare, so the container returns 404 for `/`. That's expected.

1. In Coolify, add the GitHub repo as an application and choose **Dockerfile** as the build pack.
2. Set the port to `8787`, the health check path to `/health`, and turn on HTTPS for your domain, e.g. `play.yourdomain.com`.
3. Set the environment variable `ALLOWED_ORIGINS` to your Cloudflare site, e.g. `https://sleigh-race.pages.dev`.
4. In `src/net/index.js`, set `PROD_SERVER_URL` to `wss://play.yourdomain.com/ws`.

### Plain VPS (no Coolify)
1. Point a DNS A record (e.g. `relay.example.com`) at the VPS and open ports 80/443.
2. Install Docker, clone the repo, then in `deploy/`:
   `DOMAIN=relay.example.com ALLOWED_ORIGINS=https://your-site.pages.dev docker compose up -d --build`
3. Check `https://relay.example.com/health`, then set `PROD_SERVER_URL` in `src/net/index.js` to `wss://relay.example.com/ws`.

# DAVID V1 — Chatbot v2.3.0

DAVID V1 is a Railway-ready Messenger group bot with commands, group AI memory, chat mode, media tools, economy, moderation and dashboard support.

## Environment variables
- `PORT`: Railway health-check port (`5000` by default). When it differs from the dashboard port, this app serves only `/health` and `/ping` on it.
- `DASHBOARD_PORT`: dashboard HTTP and Socket.IO listener (`8080` on Railway). Set the generated domain target to this port.
- `OWNER_ID`: protected bot owner ID.
- `DAVID_CONFIG_JSON`: full `config.json` contents, stored as a Railway secret when deploying from the GitHub repository.
- `ANTHROPIC_API_KEY` / `OPENAI_API_KEY`: AI providers.
- `YOUAI_URL`: optional legacy AI fallback.
- `COBALT_API_URL`: optional Cobalt-compatible media fallback. Do not use retired public v7 endpoints.
- `IMAGEGEN_API_URL`: optional custom image provider.
- `HF_TOKEN`: optional Hugging Face image generation.

## Private runtime files
`config.json`, `fca-config.json`, and `account.txt` may contain account, API, or dashboard credentials and are intentionally excluded from source control and the Docker build context. Railway writes the private `DAVID_CONFIG_JSON` secret to `config.json` at startup when no local file is present; keep any required runtime files in private storage.

## Lock behavior
`/lock on` silently ignores non-admin command attempts and prevents chat-mode hooks from answering those attempts. `/lock off` restores public role-0 commands.

## AddLock persistence on Railway
AddLock stores its account queue and pending departures as separate JSON files under `database/data/addlock/`, with atomic writes and a compatibility copy in `database/data/addLockConfig.json`. To retain the queue across Railway redeploys, attach a Railway Volume mounted at `/app/database/data/addlock`. Without a mounted volume, Railway may discard these files when it replaces the container. Set `ADDLOCK_DATA_DIR` only if the volume uses a different mount path.

## Owner protection
The configured owner cannot be targeted by `/kick`, `/ban`, or `/addadmin remove`. DAVID can restore the owner as a group admin when the owner is already in the group and DAVID itself has admin rights. The protection is transparent and does not remove other admins.

### Media / AI notes

DAVID V1 v2.4 uses a unified yt-dlp media layer for supported public URLs. Railway is configured with Docker, Python 3 and FFmpeg so media conversion does not depend on a system binary being present by accident.

Spotify URLs are resolved to public track metadata and then searched on YouTube; this is not a Spotify audio API downloader. Public SoundCloud/YouTube/YouTube Music/TikTok URLs are handled through the media engine where the upstream extractor supports them.

The dashboard AI distinguishes Claude.ai from the Anthropic API. A Claude.ai web subscription is not an API key and cannot simply be reused as one. Set `ANTHROPIC_API_KEY` in Railway for Claude API access; otherwise the dashboard uses its configured fallback provider.

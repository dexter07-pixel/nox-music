<div align="center">

# NØX Music

**Ultimate production-grade Discord music bot**

High-quality audio · Multi-server sessions · Playlists · Audio effects · Autoplay · 24/7 mode

Built with TypeScript, Discord.js v14, Shoukaku, Lavalink v4, PostgreSQL and Redis.

</div>

---

## Table of contents

- [Features](#features)
- [Architecture](#architecture)
- [Technology stack](#technology-stack)
- [Prerequisites](#prerequisites)
- [Quick start](#quick-start)
- [Docker deployment](#docker-deployment)
- [Commands](#commands)
- [Permissions](#permissions)
- [Database](#database)
- [Testing & quality](#testing--quality)
- [Project structure](#project-structure)
- [Security notes](#security-notes)
- [Troubleshooting](#troubleshooting)

---

## Features

- **Playback** — play, pause/resume, skip, previous, stop, seek, forward/backward, volume, loop (off/track/queue), autoplay.
- **Queue** — paginated view, shuffle, clear, remove, move, swap, jump, replay, queue info, save queue as playlist.
- **Playlists** — create, delete, add, remove, view, play, list, import and export. User-owned, private by default, duplicate detection, ordered tracks.
- **Audio effects** — bassboost, nightcore, vaporwave, karaoke, 8D, tremolo, vibrato, rotation, lowpass, clear, plus a 15-band equalizer.
- **Interactive player** — black & crimson embed with progress bar, artwork and buttons (previous, pause/resume, skip, stop, loop, shuffle, favorite, queue) plus an effects select menu.
- **DJ system** — OWNER → BOT ADMIN → SERVER ADMIN → DJ → USER hierarchy, configurable DJ role, voice-channel-alone fallback.
- **24/7 mode** — remembers the voice channel, reconnects after disconnects, survives restarts through PostgreSQL.
- **Autoplay** — deterministic related-track search scored by artist, duration and source; never invents metadata.
- **Persistence** — per-guild settings, user profiles, favorites, playlists and audit logs in PostgreSQL; rate limits and caches in Redis.
- **Resilience** — Lavalink node resume/reconnect, player state recovery, idle disconnect, graceful shutdown.

## Architecture

```
Discord Users
    │
    ▼
Discord Gateway
    │
    ▼
NØX Music Bot
    ├── Command Handler        (slash commands, cooldowns, rate limits)
    ├── Event Handler          (buttons, select menus, voice states)
    ├── Music Manager          (per-guild player contexts)
    ├── Queue Manager          (isolated queue per guild)
    ├── Player Manager         (Lavalink player lifecycle)
    ├── Permission Manager     (OWNER/BOT ADMIN/ADMIN/DJ/USER)
    ├── Playlist Manager       (user & server playlists)
    ├── Recommendation Engine  (autoplay)
    ├── Statistics Manager     (play counts, server stats)
    └── Database Service       (PostgreSQL + Redis)
    │
    ▼
Shoukaku
    │
    ▼
Lavalink Nodes
    │
    ▼
Authorized Audio Sources
```

**Isolation rules:** every guild has its own queue, player, history, loop mode, volume, DJ configuration and playback state. One guild can never read or mutate another guild's session.

**PostgreSQL** stores server settings, user preferences, playlists, favorites, listening history, DJ configuration and audit records.
**Redis** stores caches, temporary session state, distributed rate limits and locks.

## Technology stack

| Layer      | Technology                             |
| ---------- | -------------------------------------- |
| Runtime    | Node.js 22 LTS+                        |
| Language   | TypeScript (strict)                    |
| Discord    | discord.js v14                         |
| Voice      | @discordjs/voice (via Shoukaku)        |
| Audio      | Lavalink v4 + Shoukaku                 |
| Database   | PostgreSQL + Prisma                    |
| Cache      | Redis (ioredis)                        |
| Logging    | Pino                                   |
| Validation | Zod                                    |
| Tooling    | pnpm, ESLint, Prettier, Vitest, Docker |

## Prerequisites

- Node.js **22+** and pnpm
- A Discord application ([Developer Portal](https://discord.com/developers/applications)) with a bot user
- A Lavalink v4 server (Docker Compose provides one)
- PostgreSQL 14+ and Redis 6+

**Bot permissions** (invite with these, no Administrator):

View Channels, Send Messages, Embed Links, Read Message History, Connect, Speak, Use Application Commands.

**Gateway intents:** Guilds and Guild Voice States only.

## Quick start

1. **Install dependencies**

   ```bash
   pnpm install
   ```

2. **Configure the environment**

   ```bash
   cp .env.example .env
   ```

   Fill in `DISCORD_TOKEN`, `DISCORD_CLIENT_ID`, `DATABASE_URL`, `REDIS_*`, `LAVALINK_*`.

3. **Start infrastructure** (Postgres, Redis, Lavalink)

   ```bash
   docker compose up -d postgres redis lavalink
   ```

4. **Apply the database schema**

   ```bash
   pnpm db:generate
   pnpm db:deploy
   ```

5. **Register slash commands**

   ```bash
   pnpm deploy:commands       # guild commands when DISCORD_GUILD_ID is set
   ```

6. **Run the bot**

   ```bash
   pnpm dev                   # development (tsx watch)
   # or
   pnpm build && pnpm start   # production
   ```

## Docker deployment

The full stack (bot + Lavalink + PostgreSQL + Redis) runs with Compose:

```bash
docker compose up -d --build
```

The bot container runs `prisma migrate deploy` before starting. Lavalink plugin
versions are pinned in [`lavalink/application.yml`](lavalink/application.yml) and
should be checked against [lavalink.dev](https://lavalink.dev) before upgrades.

## Deploy to Render

The repository includes a [`render.yaml`](render.yaml) Blueprint that provisions:

| Resource        | Type                       | Purpose                         |
| --------------- | -------------------------- | ------------------------------- |
| `nox-music-bot` | Background worker (Docker) | The Discord bot                 |
| `nox-lavalink`  | Private service (Docker)   | Lavalink v4 audio node          |
| `nox-redis`     | Key Value                  | Cache + distributed rate limits |
| `nox-postgres`  | PostgreSQL                 | Persistent data                 |

**Activate it:**

1. Open the [Render Dashboard](https://dashboard.render.com) → **New** → **Blueprint**.
2. Select the `dexter07-pixel/nox-music` repository and apply the Blueprint.
3. When prompted, enter `DISCORD_TOKEN`, `DISCORD_CLIENT_ID`, and optionally
   `DISCORD_GUILD_ID` (instant command registration for one server) plus Spotify
   credentials if you want Spotify metadata.
4. Deploy. On boot the bot runs `prisma migrate deploy`, connects to Lavalink and
   registers all slash commands automatically.
5. Invite the bot to your server with the OAuth2 URL from the Discord Developer
   Portal (permissions: View Channels, Send Messages, Embed Links, Read Message
   History, Connect, Speak, Use Application Commands).

**Render caveats:**

- Background workers and private services have **no free plan**; Render bills them
  per compute plan. Postgres and Key Value can run on the free plan.
- Free Postgres databases **expire 30 days after creation**, and free Key Value
  instances are in-memory only (data is lost on restart). Use paid plans for
  production.
- Lavalink is a JVM service and needs at least a `1c-2g` plan for the configured
  `-Xmx1G` heap.
- The bot keeps no state on local disk, so Render's ephemeral filesystem is safe.

## Commands

### Playback

`/play <query or URL>` · `/skip` · `/previous` · `/pause` · `/resume` · `/stop` · `/join` · `/leave` · `/nowplaying` · `/seek <timestamp>` · `/volume <1-100>` · `/forward <duration>` · `/backward <duration>` · `/loop <off|track|queue>` · `/autoplay <on|off>`

### Queue

`/queue [page]` · `/shuffle` · `/clear` · `/remove <position>` · `/move <from> <to>` · `/swap <first> <second>` · `/jump <position>` · `/replay` · `/queueinfo` · `/savequeue <name>`

### Playlists

`/playlist create <name>` · `/playlist delete <name>` · `/playlist add <name> <track>` · `/playlist remove <name> <position>` · `/playlist view <name>` · `/playlist play <name>` · `/playlist list` · `/playlist import <name> <url>` · `/playlist export <name>`

### Effects

`/effect <effect>` · `/equalizer <band> <gain>` · `/filter <list|reset>`

### Utility

`/search <query>` · `/lyrics [query]` · `/favorites` · `/favorite <add|remove>` · `/history` · `/recent` · `/stats` · `/profile` · `/help` · `/ping` · `/botinfo` · `/invite`

### Administration

`/settings` · `/djrole <role>` · `/requestchannel <channel>` · `/announce <channel>` · `/247 <on|off>` · `/autoplaysettings <on|off>` · `/volume-limit <limit>` · `/allowed-channels` · `/blocked-channels` · `/prefix-info` · `/reset-settings <confirm>`

> Commands that need a provider which is not deployed (for example lyrics without an
> authorized lyrics provider) report that clearly instead of pretending to work.

## Permissions

| Level            | Grants                                                    |
| ---------------- | --------------------------------------------------------- |
| **OWNER**        | Bot-level administration (configured via `BOT_OWNER_IDS`) |
| **BOT ADMIN**    | Manage bot configuration (`Manage Guild`)                 |
| **SERVER ADMIN** | Server settings, DJ role, 24/7, volume limits             |
| **DJ**           | Playback control, queue edits, effects, volume            |
| **USER**         | Request songs, view queues, use basic controls            |

The DJ role is configurable per server with `/djrole`. If no DJ role is set, members
alone in a voice channel with the bot may control playback. Permission checks run in
the backend command handlers and button handlers, not only in the UI.

## Database

Prisma models: `User`, `Guild`, `Playlist`, `PlaylistTrack`, `FavoriteTrack`,
`DjSetting`, `AllowedChannel`, `BlockedChannel`, `DjRequestLog`, `AuditLog`, `ServerStat`.

```bash
pnpm db:generate     # generate the Prisma client
pnpm db:migrate      # create a migration in development
pnpm db:deploy       # apply migrations (production)
pnpm db:studio       # browse data
```

## Testing & quality

```bash
pnpm typecheck       # strict TypeScript
pnpm lint            # ESLint (typed rules)
pnpm format          # Prettier
pnpm test            # Vitest
pnpm test:coverage   # coverage report
```

## Project structure

```
src/
├── bot.ts                    # client bootstrap and interaction dispatch
├── index.ts                  # entry point, env loading, graceful shutdown
├── commands/
│   ├── registry.ts           # command registry + Discord JSON conversion
│   ├── playback/             # /play, /skip, /seek, /volume, ...
│   ├── queue/                # /queue, /shuffle, /move, ...
│   ├── playlist/             # /playlist subcommands
│   ├── effects/              # /effect, /equalizer, /filter
│   ├── utility/              # /help, /stats, /favorites, ...
│   └── admin/                # /settings, /djrole, /247, ...
├── services/
│   ├── music-manager.ts      # per-guild playback engine (Lavalink)
│   ├── queue-manager.ts      # queue/history/loop state
│   ├── permission-manager.ts # DJ/admin hierarchy
│   ├── rate-limiter.ts       # Redis fixed-window limiter
│   ├── database/             # Prisma service
│   ├── memory/               # Redis service
│   └── providers/            # music provider abstraction
├── events/                   # command handler, component handler
├── utils/                    # embeds, formatting
├── config/                   # env validation, constants, logger
└── types/                    # music domain types
```

## Security notes

- **Rotate the Discord token.** Any token pasted into chat, docs or logs must be
  regenerated in the Developer Portal. `.env` is gitignored; only `.env.example`
  is committed.
- Never commit real credentials. The logger redacts tokens, passwords and URLs.
- The bot requests least-privilege permissions and never Administrator.
- Lavalink, PostgreSQL and Redis should not be exposed publicly in production;
  keep them on a private network and use strong passwords.

## Troubleshooting

| Symptom                         | Fix                                                                                         |
| ------------------------------- | ------------------------------------------------------------------------------------------- |
| `No Lavalink node available`    | Check `docker compose ps`; verify host/port/password match `application.yml`.               |
| Bot joins but no audio          | Ensure `@discordjs/voice` is installed and Lavalink sources are enabled.                    |
| `Environment validation failed` | Compare `.env` with `.env.example`; `DATABASE_URL` must be a full PostgreSQL URL.           |
| Commands not visible            | Run `pnpm deploy:commands`; guild commands are instant, global ones can take up to an hour. |
| Prisma client errors            | Run `pnpm db:generate` after installing or changing the schema.                             |

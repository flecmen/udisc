# AI Context - UDisc App

Last updated: 2026-04-19

This file is a token-optimized handoff for other AI instances.
If you only need a quick understanding, read this file first.
For full details, read docs/APP_DEEP_DIVE.md.

## 1) What this app is

UDisc is a mobile-first web app for disc golf rounds:
- register/login users
- browse courses on map
- create a game on selected course/layout
- track strokes hole by hole
- finish game and post result into feed
- optional photo upload for post

Core UX pages:
- /feed
- /courses
- /game/new
- /game/[id]
- /game/[id]/summary
- /profile
- /login
- /register

## 2) Tech stack

- Next.js App Router (v16)
- React 19 + TypeScript
- Prisma + PostgreSQL (driver adapter: @prisma/adapter-pg)
- NextAuth (Credentials provider, JWT session)
- Tailwind CSS v4
- Leaflet for maps
- Vitest for tests (currently focused on /api/users)

## 3) Data model in one glance

Main entities:
- User
- Course
- Layout
- Hole
- Game
- GamePlayer
- Score
- GamePost

Important relations:
- Course has many Layouts
- Layout has many Holes
- Game belongs to Course + Layout + creator(User)
- Game has many GamePlayers and Scores
- Score is unique by (gameId, userId, holeId)
- GamePost is unique by gameId

## 4) Auth and route protection

- Credentials auth only (username + password)
- Password hash with bcrypt
- Session strategy is JWT
- proxy.ts protects app pages:
- unauthenticated users are redirected to /login
- authenticated users are redirected from /login and /register to /feed
- /api and static files are excluded from redirect matcher

## 5) Main backend contracts

Users:
- POST /api/users -> register
- GET /api/users?q=... -> player search

Courses:
- GET /api/courses -> list with layouts+holes
- GET /api/courses/[id] -> detail

Games:
- POST /api/games -> create game
- IMPORTANT: single-player is allowed (playerIds defaults to empty array)
- creator is always added to players
- GET /api/games -> recent games
- GET /api/games/[id] -> game detail
- PATCH /api/games/[id] -> supports status FINISHED
- GET /api/games/[id]/scores -> all scores
- PUT /api/games/[id]/scores -> upsert score for current user
- POST /api/games/[id]/players -> add player to game

Posts:
- GET /api/posts -> feed items with nested game data
- POST /api/posts/[id] -> create post for game and mark game finished

Upload:
- POST /api/upload -> image upload into public/uploads

## 6) Frontend flow

Happy-path flow:
1. User logs in or registers.
2. User opens /courses and picks a course on map.
3. User starts /game/new and chooses layout and optional players.
4. User tracks scores in /game/[id].
5. User opens summary tab and posts result at /game/[id]/summary.
6. Feed at /feed shows ranking and score relative to par.

## 7) Course import pipeline

Script:
- pnpm scrape
- source: idiscgolf.cz
- enrichment: OpenStreetMap Overpass + optional Nominatim fallback

Current scraper behavior:
- resilient coordinate parsing (Czech and decimal formats)
- safe decode for malformed URI fragments
- fuzzy OSM name matching
- two-pass processing (main + retry)
- upsert by idiscId with legacy variant support (id and detail/id)
- avoids wrong merges on ambiguous osmId collisions

## 8) Run and maintenance commands

- pnpm dev
- pnpm build
- pnpm lint
- pnpm test
- pnpm db:push
- pnpm db:migrate
- pnpm db:studio
- pnpm scrape

## 9) Testing status

Current automated tests are in tests/users-route.integration.test.ts:
- /api/users validation
- duplicate user conflict
- successful registration
- robust JSON 500 handling for POST and GET

There is no broad route or E2E test coverage yet.

## 10) Known constraints and caveats

- README.md is still generic Next.js template and not project-specific.
- Scraper quality depends on external services (idisc + Overpass + Nominatim).
- Some feed calculations are done in UI from raw scores.
- Upload stores files locally in public/uploads (not cloud storage).

## 11) Suggested prompt for next AI

Use this short seed to save tokens:

"Read docs/AI_CONTEXT.md and docs/APP_DEEP_DIVE.md first.
Then continue from current code state without re-discovering architecture.
Assume Next.js + Prisma + NextAuth + Leaflet stack and existing API contracts."
# App Deep Dive - UDisc

Last updated: 2026-04-19

This file is the full technical context for future AI sessions.
Quick summary lives in docs/AI_CONTEXT.md.

## Purpose

UDisc is a disc golf scorekeeping app with social feed.
It is optimized for phone usage and supports:
- account system
- course browsing on map
- game creation with selected layout
- per-hole scoring
- end-of-game summary and posting
- optional photo upload

## Repository layout

High-level structure:
- src/app/(auth): login/register pages
- src/app/(app): protected app pages (feed, courses, game, profile)
- src/app/api: REST-style route handlers
- src/components: UI and map components
- src/lib: auth and prisma initialization
- prisma/schema.prisma: data model
- scripts/scrape-courses.ts: one-shot course ingestion pipeline
- tests: vitest integration tests

## Runtime architecture

### Frontend

- Next.js App Router with client pages for interactive screens.
- Protected shell uses src/app/(app)/layout.tsx with bottom nav.
- Dynamic map components use no-SSR imports to avoid server map issues.

### Backend

- API routes in src/app/api/*.
- Prisma client created via @prisma/adapter-pg + pg Pool.
- Auth via NextAuth Credentials strategy.

### Route guarding

- src/proxy.ts enforces auth redirect behavior:
- anonymous -> /login (except /api and static)
- logged-in users cannot stay on /login or /register

## Data model details

Defined in prisma/schema.prisma.

### User

Fields:
- id, username, firstName, lastName, email, passwordHash, createdAt

Relations:
- gamesCreated
- gamePlayers
- scores
- posts

### Course

Fields:
- id, name, description, latitude, longitude, address, osmId, idiscId, holeCount, createdAt

Relations:
- layouts
- games

Notes:
- osmId is unique when present.
- idiscId is not unique by schema, so scraper logic handles matching carefully.

### Layout

Fields:
- id, courseId, name, description, holeCount, source

Relations:
- course
- holes
- games

### Hole

Fields:
- id, layoutId, number, par, name, startLat/startLng, endLat/endLng

Relations:
- layout
- scores

### Game

Fields:
- id, courseId, layoutId, creatorId, status, createdAt, finishedAt

Relations:
- course
- layout
- creator
- players
- scores
- post

### GamePlayer

Fields:
- id, gameId, userId, joinedAt

Constraint:
- unique(gameId, userId)

### Score

Fields:
- id, gameId, userId, holeId, holeNumber, strokes, updatedAt

Constraint:
- unique(gameId, userId, holeId)

### GamePost

Fields:
- id, gameId, authorId, caption, photoUrl, createdAt

Constraint:
- gameId unique (max one post per game)

## API reference

### Auth endpoint

File: src/app/api/auth/[...nextauth]/route.ts

- delegates GET/POST auth handling to NextAuth handlers from src/lib/auth.ts

### Users

File: src/app/api/users/route.ts

POST /api/users:
- validates payload via zod
- checks uniqueness by username OR email
- hashes password with bcrypt (12 rounds)
- returns selected user fields
- robust try/catch returns JSON 500 on unexpected errors

GET /api/users?q=...:
- case-insensitive search in username/firstName/lastName
- returns up to 20 users
- try/catch with JSON 500 response

### Courses

Files:
- src/app/api/courses/route.ts
- src/app/api/courses/[id]/route.ts

GET /api/courses:
- returns all courses with nested layouts and ordered holes
- ordered by course name

GET /api/courses/[id]:
- same nested shape for one course
- returns 404 JSON if not found

### Games

Files:
- src/app/api/games/route.ts
- src/app/api/games/[id]/route.ts
- src/app/api/games/[id]/scores/route.ts
- src/app/api/games/[id]/players/route.ts

POST /api/games:
- requires auth
- validates courseId/layoutId/playerIds
- playerIds defaults to [] (single-player allowed)
- creator is always included in players set
- creates game and initial GamePlayer records

GET /api/games:
- recent games with course/layout/creator/players/post and score count

GET /api/games/[id]:
- full game detail including holes, players, scores, post

PATCH /api/games/[id]:
- currently supports status FINISHED only
- writes finishedAt timestamp

GET /api/games/[id]/scores:
- all game scores with user and hole data

PUT /api/games/[id]/scores:
- requires auth
- upserts score for current user and hole
- enforces strokes range 1..20

POST /api/games/[id]/players:
- requires auth
- validates userId
- inserts GamePlayer

### Posts

Files:
- src/app/api/posts/route.ts
- src/app/api/posts/[id]/route.ts

GET /api/posts:
- returns recent feed data
- includes author and nested game data

POST /api/posts/[id]:
- requires auth
- validates caption/photoUrl
- marks game finished
- creates GamePost

### Upload

File: src/app/api/upload/route.ts

POST /api/upload:
- requires auth
- expects multipart form-data key file
- allowed MIME: jpeg/png/webp/heic
- stores file in public/uploads
- returns relative URL

## Auth implementation notes

File: src/lib/auth.ts

- Credentials provider, lookup by username.
- Password compare via bcrypt.
- JWT callback stores id/username/firstName/lastName.
- Session callback exposes same fields in session.user.
- custom sign-in page at /login.

## Frontend pages and behavior

### /login and /register

- Registration posts to /api/users, then auto sign-in.
- Register page handles non-JSON server responses safely.
- Login uses NextAuth signIn with redirect false.

### /feed

- Reads /api/posts.
- Shows post card with optional photo, metadata, ranking and score vs par.

### /courses

- Reads /api/courses.
- Displays marker map via src/components/Map.tsx.
- Selecting course opens bottom panel with layouts and Play Here action.

### /game/new

- Reads course list and session.
- Allows selecting course + layout.
- Player search via /api/users?q=...
- Can create game without extra players.

### /game/[id]

- Loads game + session.
- Hole tab strip and summary tab.
- Current user can increment/decrement own strokes.
- Score updates use optimistic UI + PUT /api/games/[id]/scores.

### /game/[id]/summary

- Shows final ranking.
- Optional caption and optional photo upload.
- Creates post via /api/posts/[id], then redirects to /feed.

### /profile

- Loads session via /api/auth/session.
- Shows account summary and sign out action.

## Map components

### src/components/Map.tsx

- Leaflet map for course markers.
- Explicitly guards against duplicate Leaflet container initialization.
- Marker layer is re-rendered reactively when marker props change.

### src/components/HoleMap.tsx

- Leaflet map for one hole.
- Renders tee marker and optional basket marker + polyline.
- Handles missing coords with fallback UI.

## Course scraper

File: scripts/scrape-courses.ts

Intent:
- one-shot ingestion from idiscgolf.cz into Course/Layout/Hole tables.

Pipeline:
1. Load idisc course list.
2. Load OSM courses from Overpass endpoint list.
3. Parse each detail page:
- description
- layouts and holes
- coordinates from multiple patterns
4. Resolve coordinates:
- detail page coords
- direct OSM name
- normalized OSM name
- fuzzy OSM name match
5. Save to DB by idiscId with legacy compatibility:
- matches id or detail/id format
- keeps separate courses when osmId is ambiguous
6. Retry pass:
- second fetch pass + delayed geocoding fallback via Nominatim

Operational notes:
- external API instability is expected (403/429/504 patterns observed)
- not all courses are guaranteed to receive coordinates

## Tooling and scripts

From package.json:
- dev: next dev
- build: next build
- start: next start
- lint: eslint
- test: vitest run
- test:watch: vitest
- db:migrate: prisma migrate dev
- db:push: prisma db push
- db:studio: prisma studio
- scrape: tsx scripts/scrape-courses.ts

## Test coverage

Current tests in tests/users-route.integration.test.ts cover:
- invalid registration payload (400)
- duplicate account conflict (409)
- successful registration (201)
- POST unexpected failure returns JSON 500
- GET unexpected failure returns JSON 500

Missing coverage (important):
- game flow APIs
- scoring APIs
- posts APIs
- upload API
- end-to-end UI flow

## Current known gaps

- README.md still default Next.js template.
- Upload storage is local filesystem only.
- Some feed stats are recomputed client-side from nested score data.
- Schema does not enforce idiscId uniqueness at DB level.

## AI working agreement suggestion

When a future AI session starts, use this sequence:
1. Read docs/AI_CONTEXT.md.
2. Read docs/APP_DEEP_DIVE.md.
3. Read files related to requested change only.
4. Preserve API contracts unless task explicitly asks for contract changes.
5. Run lint/tests for touched areas before finalizing.
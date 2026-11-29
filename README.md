# Quiet Reader

Quiet Reader is a pre-reading companion for people reading English books as a second language.

Upload an English book. Before each chapter, Quiet Reader picks the few words and bits of background that would actually stop you, explains them at your level, and never spoils the plot. Then you read the chapter with those words marked in the text.

Quiet Reader 是一个面向英语二语读者的章节预读助手。上传英文书，每章开读前，它会挑出真正会卡住你的几个词和背景知识，按你的水平解释，并且不剧透。读的时候这些词会在正文里标出来。

---

## Features

- **Landing page** that explains the product, with an animated example of key words in a page.
- **Three-step welcome**: native language, English level (with optional test score) and reading goals, and explanation language. Saved to the account, or to the browser for guests.
- **Bookshelf** with EPUB covers (a generated cover for TXT and Markdown), a "Continue reading" card and per-book progress.
- **Chapter overview**: the chapter list, a 30-second spoiler-free preview, key words sorted hardest first, and background notes.
- **Reader**: key words marked in the text, a word panel to mark each one as known, not sure or review, saved scroll position, night mode, and a bottom sheet on phones.
- **Three interface languages**: English, Español and 中文.
- **Three explanation languages**: simple English (English-English, like a learner's dictionary), Spanish or Chinese.
- **Guest mode**: try it without an account with one book of up to 5 MB, kept in the browser.
- **Providers**: `mock`, OpenAI, Gemini and DeepSeek. Readers can bring their own DeepSeek key.

The `mock` provider needs no API key, so the whole app can be tried locally.

---

## Architecture

```text
frontend/ (React + Vite, deployed on Vercel)
        |  REST + Supabase access token
        v
src/ (Node + TypeScript API, deployed on Render)
        |
        +--> LLM provider (mock / OpenAI / Gemini / DeepSeek)
        +--> Postgres (Supabase) through Prisma
```

Preparing a chapter runs three agents in order:

```text
Reader profile + chapter text
        |
        v
UserProfilerAgent       builds a language profile from level, goals and difficulties
        |
        v
ParserAnalyzerAgent     finds the words in this chapter most likely to block comprehension
        |
        v
NonSpoilerContextAgent  adds background without revealing later plot
        |
        v
Preview: key words, background, inline notes
```

Each agent writes its explanations in the requested `explanationLanguage` (`en`, `es` or `zh`). Results are cached in Postgres, so the same chapter for the same reader profile and language doesn't call the model again.

---

## Project Structure

```text
.
├── src/                     # API
│   ├── agents/              # The three agents and output-language prompts
│   ├── config/              # Environment loading
│   ├── http/                # Request parsing, Supabase auth, errors, logging, rate limiting
│   ├── ingestion/           # EPUB / TXT / Markdown parsing, EPUB covers
│   ├── llm/                 # Provider clients, mock LLM, structured output
│   ├── persistence/         # Prisma client, initDb, repositories
│   ├── presenters/          # API response shaping
│   ├── schemas/             # Zod schemas
│   ├── workflow/            # Workflow orchestration and caching
│   └── server.ts            # API entry point
├── frontend/
│   └── src/
│       ├── app/             # Routes and app-wide state (account, settings, theme)
│       ├── pages/           # Landing, SignIn, Welcome, Shelf, Book, Reader, Settings
│       ├── components/      # Shared UI
│       ├── i18n/            # en / es / zh interface text
│       ├── lib/             # Guest storage, book source, reader profile, covers
│       └── api/             # API client
├── prisma/schema.prisma
├── render.yaml              # Render blueprint for the API
├── Dockerfile
├── .env.example             # Local development
└── .env.cloud.example       # Render + Vercel template
```

---

## Local Development

### Requirements

- Node.js 20 or newer
- PostgreSQL 14 or newer (a local server or a Supabase project)

### 1. Install dependencies

```bash
npm install
npm --prefix frontend install
```

### 2. Configure the backend

```bash
cp .env.example .env
```

For a no-key local demo, keep `LLM_PROVIDER=mock` and point `DATABASE_URL` at your Postgres:

```env
LLM_PROVIDER=mock
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/quiet_reader"
PORT=3000
```

### 3. Create the tables

```bash
npm run db:push
```

This generates the Prisma client and runs `initDb`, which creates or upgrades the tables in place (`CREATE TABLE IF NOT EXISTS`, `ADD COLUMN IF NOT EXISTS`). The same step runs on every deploy.

### 4. Start the API and the app

```bash
npm run server                    # http://localhost:3000
npm --prefix frontend run dev     # http://localhost:5173
```

Without the Supabase variables, sign-in is hidden and the app runs in guest mode.

---

## Environment Variables

### Backend

| Variable | Default | Notes |
| --- | --- | --- |
| `DATABASE_URL` | | Postgres connection string. On Supabase use the Session pooler. |
| `LLM_PROVIDER` | `mock` | Server default: `mock`, `openai`, `gemini` or `deepseek`. |
| `PORT` | `3000` | |
| `ALLOWED_ORIGIN` | | Comma-separated. `*` wildcards are allowed for Vercel previews. |
| `SUPABASE_URL` | | Turns on sign-in. |
| `SUPABASE_JWT_SECRET` | | Only for projects that still use the legacy HS256 secret. |
| `MAX_UPLOAD_BYTES` | `20971520` | Upload limit for signed-in readers (20 MB). |
| `MAX_GUEST_UPLOAD_BYTES` | `5242880` | Upload limit for guests (5 MB). |
| `MAX_SHELF_BOOKS` | `50` | Books per reader. |
| `MAX_JSON_BODY_BYTES` | `256000` | |
| `RATE_LIMIT_MAX_REQUESTS` / `RATE_LIMIT_WINDOW_MS` | `60` / `60000` | |
| `LLM_TIMEOUT_MS` | `45000` | |
| `LLM_MAX_PROMPT_CHARS` | `90000` | |
| `LLM_STRUCTURED_MAX_ATTEMPTS` | `3` | |
| `OPENAI_API_KEY`, `OPENAI_MODEL` | | |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | | |
| `DEEPSEEK_API_KEY`, `DEEPSEEK_MODEL`, `DEEPSEEK_BASE_URL` | | Leave the key unset on a public deployment so readers use their own. |

### Frontend

| Variable | Notes |
| --- | --- |
| `VITE_API_BASE_URL` | The API URL, e.g. `http://localhost:3000`. |
| `VITE_SUPABASE_URL` | Supabase project URL. Leave empty to hide sign-in. |
| `VITE_SUPABASE_ANON_KEY` | Supabase anon or publishable key. |

---

## Scripts

```bash
npm run server        # API in development (tsx)
npm run db:push       # Prisma client + create/upgrade tables
npm run build         # Bundle the API to dist/
npm run start:prod    # initDb, then the bundled API (used by the Dockerfile)
npm run typecheck     # TypeScript checks for the API

npm --prefix frontend run dev       # Vite dev server
npm --prefix frontend run build     # Type-check and build the app
```

---

## API Overview

Routes under `/api/me` need `Authorization: Bearer <Supabase access token>`.

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/health` | API health and configured providers |
| `GET` | `/api/providers` | Available providers and which accept a reader's own key |
| `POST` | `/api/providers/deepseek/verify` | Check a reader's DeepSeek key (balance endpoint, no tokens used) |
| `GET` | `/api/limits` | Upload, body and rate limits, including `maxGuestUploadBytes` |
| `POST` | `/api/book/upload?filename=<name>` | Upload and parse a book. Signed in, it also goes on the shelf. |
| `POST` | `/api/reading/preload?provider=<p>&bookId=<id>` | Prepare a chapter. The body takes `explanationLanguage` (`en`, `es`, `zh`). With `bookId`, the result is saved for the reader. |
| `GET` | `/api/me` | Signed-in user and settings |
| `PUT` | `/api/me/settings` | Interface language, native language, level, test score, goals, explanation language, provider |
| `GET` | `/api/me/books` | Bookshelf, with `hasCover`, current chapter and chapter progress |
| `GET` / `DELETE` | `/api/me/books/:id` | Open a book, or remove it from the shelf |
| `GET` | `/api/me/books/:id/cover` | The book's EPUB cover image |
| `GET` / `PUT` | `/api/me/books/:id/progress` | Current chapter, progress in it (0 to 1), and the earlier-chapters summary |
| `GET` | `/api/me/books/:id/chapters/:index` | Saved preview and word marks for a chapter |
| `PUT` | `/api/me/books/:id/chapters/:index/words` | Save word marks (`known`, `fuzzy`, `forgot`) |

---

## Sign In (Supabase Auth)

Sign-in is optional. Guests can read one book of up to 5 MB, saved only in their browser. Signed-in readers get a bookshelf, and their settings, progress, prepared chapters and word marks follow them to any device.

- The frontend signs in with Supabase Auth (email link or Google) and sends the access token with every API request.
- The API verifies the token against the project's signing keys (`SUPABASE_URL/auth/v1/.well-known/jwks.json`), or with `SUPABASE_JWT_SECRET` for legacy projects.
- The browser never reads the database. All tables keep RLS on with no policies, and only the API writes to them.

Setup:

1. Supabase, **Authentication → URL Configuration**: set **Site URL** to the Vercel URL. Add `https://quite-reader.vercel.app/**`, `https://quite-reader-*.vercel.app/**` and `http://localhost:5173/**` to **Redirect URLs**.
2. Supabase, **Authentication → Sign In / Providers**: Email is on by default. For Google, create an OAuth client in Google Cloud Console with the callback URL Supabase shows, then paste its client ID and secret.
3. Render: set `SUPABASE_URL`.
4. Vercel: set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, then redeploy.

---

## Bring Your Own DeepSeek Key

In **Settings**, choose DeepSeek and paste a key from [platform.deepseek.com/api_keys](https://platform.deepseek.com/api_keys). **Test key** checks it against DeepSeek's balance endpoint without spending tokens.

- The key stays in the reader's browser: `localStorage` when "Remember on this device" is ticked (the default), `sessionStorage` otherwise.
- It is sent in the `X-DeepSeek-Api-Key` header with each request, used only for that request, and never logged, cached or stored on the server.
- A reader's key takes priority over `DEEPSEEK_API_KEY`.

---

## Deploy

- **API on Render**: create a Blueprint from `render.yaml`. Set `DATABASE_URL` (Supabase Session pooler), `SUPABASE_URL` and any provider keys. The Docker image runs `initDb` before starting, so schema changes apply on deploy.
- **App on Vercel**: import the repository with `frontend` as the root directory. Set the three `VITE_` variables. `frontend/vercel.json` rewrites every path to `index.html` so routes like `/shelf` work on reload.

After both are live, open `https://<api>/health`, then open the app and upload a small `.txt` file.

---

## Data and Privacy

Uploaded books are parsed on the server. Parsed chapters, EPUB covers and cached model output are stored in Postgres and shared between readers who upload the same file, while each reader's shelf, progress and word marks are private to their account. Guest books stay in the guest's browser (IndexedDB), although they are sent to the API to be parsed and prepared. Only upload books you have the right to process.

---

## License

ISC

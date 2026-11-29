# Quiet Reader

**A pre-reading companion for people reading English books as a second language.**

Upload an English book. Before each chapter, Quiet Reader picks the few words and bits of background that would actually stop you, explains them at your level, and never spoils the plot. Then you read the chapter with those words marked in the text.

> Quiet Reader 是一个面向英语二语读者的章节预读助手。上传英文书，每章开读前，它会挑出真正会卡住你的几个词和背景知识，按你的水平解释，并且不剧透；阅读时这些词会在正文里标出来。

Live app: <https://quite-reader.vercel.app>

---

## Features

- **Welcome flow**: native language, English level (optional test score), reading goals and explanation language. Saved to the account, or to the browser for guests.
- **Bookshelf**: EPUB, TXT and Markdown uploads, EPUB covers (generated covers for the rest), a "Continue reading" card and per-book progress.
- **Chapter overview**: chapter list, a 30-second spoiler-free preview, key words sorted hardest first, and background notes.
- **Reader**: key words marked in the text, a word panel to mark each one as known, not sure or review, saved scroll position, night mode, and a bottom sheet on phones.
- **Languages**: interface in English, Español and 中文; explanations in simple English (learner's-dictionary style), Spanish or Chinese.
- **Guest mode**: one book of up to 5 MB, kept in the browser, no account needed.
- **LLM providers**: `mock`, Lumen, DeepSeek, Gemini and OpenAI. Readers can bring their own DeepSeek key.

The `mock` provider needs no API key, so the whole app runs locally without spending anything.

---

## How it works

```text
frontend/  React + Vite (Vercel)
    │  REST, plus a Supabase access token when signed in
    ▼
src/       Node + TypeScript API (Render, Docker)
    ├──▶ LLM provider (mock / Lumen / DeepSeek / Gemini / OpenAI)
    └──▶ Postgres (Supabase) through Prisma
```

Preparing a chapter runs three agents in order:

| Agent | What it does |
| --- | --- |
| `UserProfilerAgent` | Builds a language profile from level, goals and difficulties |
| `ParserAnalyzerAgent` | Finds the words in this chapter most likely to block comprehension |
| `NonSpoilerContextAgent` | Adds background without revealing later plot |

Each agent writes in the requested `explanationLanguage` (`en`, `es` or `zh`). Results are cached in Postgres, so the same chapter for the same reader profile and language never calls the model twice.

---

## Project structure

```text
.
├── src/                    API
│   ├── agents/             The three agents and output-language prompts
│   ├── config/             Environment loading
│   ├── http/               Body parsing, Supabase auth, CORS, errors, logging, rate limiting
│   ├── ingestion/          EPUB / TXT / Markdown parsing and chapter splitting
│   ├── llm/                Provider clients, mock LLM, guards, structured output
│   ├── persistence/        Prisma client, initDb, repositories
│   ├── presenters/         API response shaping
│   ├── schemas/            Zod schemas
│   ├── workflow/           Agent orchestration and caching
│   └── server.ts           Entry point
├── frontend/src/
│   ├── app/                Routes and app-wide state
│   ├── pages/              Landing, SignIn, Welcome, Shelf, Book, Reader, Settings
│   ├── components/         Shared UI
│   ├── i18n/               en / es / zh interface text
│   ├── lib/                Guest storage, book source, reader profile, covers
│   └── api/                API client
├── prisma/schema.prisma
├── sample.txt              A tiny two-chapter book for trying the app
├── Dockerfile / render.yaml
├── .env.example            Local development
└── .env.cloud.example      Render + Vercel template
```

---

## Run it locally

Requirements: Node.js 20+ and PostgreSQL 14+ (a local server or a Supabase project).

```bash
# 1. Install
npm install
npm --prefix frontend install

# 2. Configure (keep LLM_PROVIDER=mock for a no-key demo, point DATABASE_URL at your Postgres)
cp .env.example .env

# 3. Create or upgrade the tables
npm run db:push

# 4. Start the API and the app
npm run server                    # http://localhost:3000
npm --prefix frontend run dev     # http://localhost:5173
```

Open the app and upload `sample.txt`. Without the Supabase variables, sign-in is hidden and the app runs in guest mode.

`db:push` runs `initDb`, which creates or upgrades tables in place (`CREATE TABLE IF NOT EXISTS`, `ADD COLUMN IF NOT EXISTS`). The Docker image runs the same step on every deploy.

### Scripts

| Command | What it does |
| --- | --- |
| `npm run server` | API in development (tsx) |
| `npm run db:push` | Generate the Prisma client and create/upgrade tables |
| `npm run build` | Bundle the API to `dist/` |
| `npm run start:prod` | `initDb`, then the bundled API (used by the Dockerfile) |
| `npm run typecheck` | Type-check the API |
| `npm --prefix frontend run dev` | Vite dev server |
| `npm --prefix frontend run build` | Type-check and build the app |

---

## Configuration

### Backend

| Variable | Default | Notes |
| --- | --- | --- |
| `DATABASE_URL` | | Postgres connection string. On Supabase, use the Session pooler. |
| `LLM_PROVIDER` | `mock` | Server default: `mock`, `lumen`, `deepseek`, `gemini` or `openai`. |
| `PORT` | `3000` | |
| `ALLOWED_ORIGIN` | | Comma-separated; `*` wildcards allowed for Vercel previews. |
| `SUPABASE_URL` | | Turns on sign-in. |
| `SUPABASE_JWT_SECRET` | | Only for projects still on the legacy HS256 secret. |
| `LUMEN_API_KEY`, `LUMEN_MODEL`, `LUMEN_BASE_URL` | `deepseek-v4-flash`, Illinois endpoint | Lumen (University of Illinois), OpenAI-compatible. |
| `DEEPSEEK_API_KEY`, `DEEPSEEK_MODEL`, `DEEPSEEK_BASE_URL` | `deepseek-v4-flash` | Leave the key unset on a public deployment so readers use their own. |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | `gemini-2.5-flash` | |
| `OPENAI_API_KEY`, `OPENAI_MODEL` | `gpt-5-mini` | |
| `MAX_UPLOAD_BYTES` | `20971520` | Upload limit for signed-in readers (20 MB). |
| `MAX_GUEST_UPLOAD_BYTES` | `5242880` | Upload limit for guests (5 MB). |
| `MAX_SHELF_BOOKS` | `50` | Books per reader. |
| `MAX_JSON_BODY_BYTES` | `256000` | |
| `RATE_LIMIT_MAX_REQUESTS` / `RATE_LIMIT_WINDOW_MS` | `60` / `60000` | |
| `LLM_TIMEOUT_MS` | `45000` | |
| `LLM_MAX_PROMPT_CHARS` | `90000` | |
| `LLM_STRUCTURED_MAX_ATTEMPTS` | `3` | |

A provider is available only when its API key is set (`mock` is always available).

### Frontend

| Variable | Notes |
| --- | --- |
| `VITE_API_BASE_URL` | API URL, e.g. `http://localhost:3000`. |
| `VITE_SUPABASE_URL` | Supabase project URL. Leave empty to hide sign-in. |
| `VITE_SUPABASE_ANON_KEY` | Supabase anon or publishable key. This key is meant to be public. |

---

## API

Routes under `/api/me` need `Authorization: Bearer <Supabase access token>`.

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/health` | Health and configured providers |
| `GET` | `/api/providers` | Available providers and which accept a reader's own key |
| `POST` | `/api/providers/deepseek/verify` | Check a reader's DeepSeek key (balance endpoint, no tokens used) |
| `GET` | `/api/limits` | Upload, body and rate limits |
| `POST` | `/api/book/upload?filename=<name>` | Upload and parse a book; signed in, it also goes on the shelf |
| `POST` | `/api/reading/preload?provider=<p>&bookId=<id>` | Prepare a chapter; with `bookId`, the result is saved for the reader |
| `GET` | `/api/me` | Signed-in user and settings |
| `PUT` | `/api/me/settings` | Languages, level, test score, goals, provider |
| `GET` | `/api/me/books` | Bookshelf with cover flag and progress |
| `GET` / `DELETE` | `/api/me/books/:id` | Open a book, or remove it from the shelf |
| `GET` | `/api/me/books/:id/cover` | EPUB cover image |
| `GET` / `PUT` | `/api/me/books/:id/progress` | Current chapter, progress (0 to 1) and earlier-chapters summary |
| `GET` | `/api/me/books/:id/chapters/:index` | Saved preview and word marks for a chapter |
| `PUT` | `/api/me/books/:id/chapters/:index/words` | Save word marks (`known`, `fuzzy`, `forgot`) |

---

## Deploy

**API on Render.** Create a Blueprint from `render.yaml`, then set `DATABASE_URL` (Supabase Session pooler), `SUPABASE_URL` and the provider keys in the dashboard. Secrets are marked `sync: false`, so they never live in the repo.

**App on Vercel.** Import the repo with `frontend` as the root directory and set the three `VITE_` variables. `frontend/vercel.json` rewrites every path to `index.html` so routes like `/shelf` survive a reload.

**Sign-in (optional, Supabase Auth).**

1. **Authentication → URL Configuration**: set **Site URL** to your Vercel URL, and add it (with `/**`), your preview pattern and `http://localhost:5173/**` to **Redirect URLs**.
2. **Authentication → Sign In / Providers**: email is on by default. For Google, create an OAuth client in Google Cloud Console with the callback URL Supabase shows.
3. Set `SUPABASE_URL` on Render and `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` on Vercel, then redeploy.

The API verifies access tokens against the project's JWKS (`SUPABASE_URL/auth/v1/.well-known/jwks.json`), or with `SUPABASE_JWT_SECRET` on legacy projects. The browser never talks to the database: every table keeps RLS on with no policies, and only the API writes to them.

After both are live, open `https://<api>/health`, then upload `sample.txt` in the app.

---

## Privacy and security

- **Secrets stay out of the repo.** `.env` and `.env.*` are git-ignored (only the two `*.example` templates are committed) and excluded from the Docker image. Never commit a real `DATABASE_URL`, service-role key or provider key.
- **Readers' own DeepSeek keys** stay in their browser (`localStorage` when "Remember on this device" is ticked, otherwise `sessionStorage`). The key is sent in the `X-DeepSeek-Api-Key` header, used for that request only, and never logged, cached or stored on the server.
- **Books.** Uploads are parsed on the server. Parsed chapters, covers and model output are cached in Postgres and shared between readers who upload the identical file; each reader's shelf, progress and word marks are private to their account. Guest books stay in the browser (IndexedDB) but are sent to the API to be parsed and prepared.
- Only upload books you have the right to process.

---

## License

ISC (as declared in `package.json`).

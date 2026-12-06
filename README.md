# Job board starter

A small job board for an insiderOne work sample. It is made up: the jobs and
companies are not real.

## Run it

You need Node 20 or newer. There are no packages to install.

```
npm start      # then open http://localhost:3000
npm test       # runs the tests in test/
```

## What is here

- `server.js`: the web server. `GET /api/jobs?q=` lists jobs, `GET /api/saved` lists saved jobs, `POST /api/saved` saves a job, `DELETE /api/saved/:jobId` removes a saved job, `DELETE /api/saved` removes all saved jobs, and `GET /` serves the page.
- `lib/jobs.js`: reading and searching the jobs. Pure functions.
- `lib/saved.js`: JSON-file persistence for saved job IDs with serialized writes and safe error recovery.
- `jobs.json`: the jobs.
- `public/`: the page and its script.
- `test/`: tests, using Node's built-in test runner.

---

## What I Built

I added a **Saved Jobs** feature across the backend API, persistent JSON storage, and frontend interface:

- **Save jobs:** Each job card in **All Jobs** has a **Save** button (`POST /api/saved`). Saving updates the button to **Saved**, prevents duplicates, and persists across server restarts and page reloads.
- **Saved Jobs section:** A dedicated **Saved Jobs** panel on the same page shows full job details (`title`, `company`, `location`, `stipend`), a saved count badge, and an empty state (`"You haven't saved any jobs yet."`) when no jobs are saved.
- **Remove jobs:** Each saved job includes a **Remove** button (`DELETE /api/saved/:jobId`), and a **Remove all** button (`DELETE /api/saved`) appears when one or more jobs are saved. Removing updates both sections immediately while keeping jobs in **All Jobs**.
- **Search and location chips:** Existing search filtering (`GET /api/jobs?q=`) and dynamically derived location chips work alongside saved state without duplicating job data.
- **Safe rendering & validation:** The frontend builds DOM nodes with `textContent`, `createTextNode`, and `replaceChildren()` (no dynamic `innerHTML`), and the backend enforces a 16 KB request-body cap and strict JSON validation.

## How to Run

Requires **Node.js 20 or newer** with no external dependencies:

```bash
npm start
```

Open [http://localhost:3000](http://localhost:3000) in your browser. If `saved-jobs.json` does not exist yet, it is initialized as an empty collection automatically.

## How to Test

Run the test suite with Node's built-in test runner (`node:test` and `node:assert/strict`):

```bash
npm test
```

- `test/jobs.test.js` preserves all original starter unit tests for loading, searching, and finding jobs.
- `test/saved.test.js` covers:
  - Empty initial list and missing storage file initialization
  - Saving valid jobs, retrieving complete job details, and preventing duplicate entries
  - Removing individual saved jobs, handling unsaved/unknown IDs gracefully, and removing all saved jobs
  - `400` validation errors (empty/malformed JSON, `null`/array/primitive bodies, missing or non-string/blank `jobId`)
  - `404` for unknown job IDs
  - `413` for oversized payloads (both with `Content-Length` and chunked without `Content-Length`), interrupted streams, and clean recovery on subsequent requests
  - Recovery from corrupted or non-array JSON in storage
  - Concurrent `POST` and `DELETE` requests, queue recovery after a failed write, and persistence across server restarts
  - Safe JSON round-tripping of HTML-like text and verification that `public/app.js` uses no `innerHTML`

Every test in `test/saved.test.js` uses an isolated temporary directory created via `os.tmpdir()` and passes custom `savedPath` (and `jobsPath` where needed) to `createApp()`, so tests never read or modify the local `saved-jobs.json` file.

## API Reference

### `GET /api/saved`
Returns all saved jobs resolved against `jobs.json` with complete job details.
- **Response `200 OK`:** JSON array of job objects (`[]` when none are saved):
  ```json
  [
    {
      "id": "j2",
      "title": "Frontend Developer Intern",
      "company": "Kite Learning",
      "location": "Pune",
      "stipend": 15000
    }
  ]
  ```

### `POST /api/saved`
Saves a job by ID (maximum request body size: **16 KB**, enforced on received bytes).
- **Request body:** `{ "jobId": "j2" }`
- **Responses:**
  - `201 Created`: `{ "saved": true, "alreadySaved": false, "job": { ... } }` when newly saved
  - `200 OK`: `{ "saved": true, "alreadySaved": true, "job": { ... } }` when already saved (no duplicate created)
  - `400 Bad Request`: `{ "error": "..." }` for missing/invalid JSON, non-object bodies, or missing/non-string/empty `jobId`
  - `404 Not Found`: `{ "error": "Job not found" }` when `jobId` does not exist in `jobs.json`
  - `413 Payload Too Large`: `{ "error": "Request body too large" }` when the body exceeds 16 KB

### `DELETE /api/saved/:jobId`
Removes a single job from saved jobs. Unknown or unsaved IDs are handled idempotently without error.
- **Responses:**
  - `200 OK`: `{ "removed": true, "jobId": "j2" }` (or `"removed": false` if not currently saved)
  - `400 Bad Request`: `{ "error": "Job ID is required" }` if the ID segment is empty (`/api/saved/`)

### `DELETE /api/saved`
Clears all saved jobs at once (used by the **Remove all** button).
- **Response `200 OK`:** `{ "removedAll": true, "removedCount": 2 }`

## One Technical Decision and Why

I chose to store **only an array of saved job IDs in `saved-jobs.json`** using Node's built-in `node:fs/promises` rather than introducing a database:

- **No stale or duplicated metadata:** `jobs.json` remains the single source of truth; `GET /api/saved` resolves each saved ID to its current job record and ignores stale IDs.
- **Duplicate prevention:** Saving checks membership and deduplicates IDs before writing.
- **Per-file operation queuing:** `lib/saved.js` chains read-modify-write tasks per resolved file path so concurrent `POST` and `DELETE` requests cannot overwrite one another, and failed operations do not block later tasks in the queue.
- **Atomic file writes:** Updates are written to a temporary `.tmp` file in the same directory and moved into place with `rename`, avoiding partially written JSON files.
- **Limitations:** This file-based approach assumes a single Node.js process and a small dataset; it does not synchronize locks across multiple server instances or support multi-user queries. For a small, zero-dependency job board, it keeps the system simple, transparent, and easy to maintain.

## What I Would Do Next

These items are **future improvements** and are not implemented in the current submission:

- **User-specific saved jobs:** Scope saved lists to individual user accounts instead of a single shared list.
- **Authentication:** Add login/session support to protect per-user saved data.
- **Database migration:** Move from `saved-jobs.json` to SQLite or PostgreSQL if concurrency, multi-instance scaling, or extra fields (such as saved timestamps or application status) are needed.
- **Browser-based integration testing:** Add automated end-to-end tests (e.g., Playwright) to exercise DOM interactions and layout across desktop and mobile viewports.

## AI Tool Usage and Disclosure

An AI coding assistant (Antigravity / Gemini) was used to draft and refine the Saved Jobs feature across the project:

- **Code and files generated or refined with AI assistance:**
  - `lib/saved.js`: JSON-file persistence (`loadSavedIds`, `saveJobId`, `removeSavedJobId`, `clearSavedJobs`), corruption/missing-file recovery, per-file operation queuing, and atomic temp-file writes.
  - `server.js`: Saved-jobs API routes (`GET /api/saved`, `POST /api/saved`, `DELETE /api/saved/:jobId`, `DELETE /api/saved`), 16 KB byte-level request-body cap, stream interruption handling, and response-safety guards (`readJsonBody`, `sendJson`).
  - `public/index.html` and `public/app.js`: Responsive two-column UI, **Save** / **Saved** / **Remove** / **Remove all** controls, dynamic location filter chips, and safe DOM rendering (`textContent`, `createTextNode`, `replaceChildren()` without `innerHTML`).
  - `test/saved.test.js`, `.gitignore`, and `README.md`: Isolated `node:test` integration/edge-case tests, ignore rules, and documentation.
- **Automated checks run:** Syntax validation (`node --check`), the built-in test suite (`npm test`, 20/20 passing), and automated HTTP API/restart-persistence checks against `node server.js`.
- **Author review and manual testing (confirm before submission):**
  - *[Verify before submitting: record here which code changes you personally reviewed or edited, and confirm that you manually tested Save, Remove, Remove all, duplicate prevention, page refresh persistence, and responsive layout in your browser at `http://localhost:3000`.]*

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

## Saved Jobs Implementation

### What I built
Added a complete **Saved Jobs** feature across the backend API, persistent JSON storage, and frontend UI:
- **Save jobs:** Every job card in the main listing includes a **Save** button that persists the job via `POST /api/saved`, prevents duplicate entries, and updates to **Saved** once stored.
- **Saved Jobs section:** A dedicated **Saved Jobs** panel on the same page displays saved jobs with full details (`title`, `company`, `location`, `stipend`), a count badge, and a friendly empty state (`"You haven't saved any jobs yet."`).
- **Remove saved jobs:** Each saved job includes a **Remove** button (`DELETE /api/saved/:jobId`), and when one or more jobs are saved, a **Remove all** button near the Saved Jobs header clears all saved jobs at once (`DELETE /api/saved`), immediately updating both sections.
- **Backend API & persistence:** Implemented `GET /api/saved`, `POST /api/saved`, `DELETE /api/saved/:jobId`, and `DELETE /api/saved`, backed by `saved-jobs.json` with validation, safe handling of missing or malformed JSON files, and per-file operation queuing for concurrent requests.

### How to run
Requires **Node.js 20+** (built-in modules only; no packages to install):

```bash
npm start
```

Then open [http://localhost:3000](http://localhost:3000) in your browser.

### How to test
Run the built-in Node test suite:

```bash
npm test
```

In addition to the original job search tests in `test/jobs.test.js`, `test/saved.test.js` runs isolated HTTP and persistence tests using temporary directories covering:
- Empty saved jobs list and missing storage file initialization
- Saving valid jobs and retrieving complete job details from `GET /api/saved`
- Duplicate save prevention
- Removing individual saved jobs and clearing all saved jobs (`DELETE /api/saved`) while keeping them in `GET /api/jobs`
- Error handling for unknown job IDs (`404`) and missing/malformed/invalid request bodies (`400`)
- Graceful handling of removing unsaved or unknown job IDs
- Safe recovery from malformed JSON in the storage file
- Concurrent `POST /api/saved` requests without lost writes
- Persistence across server restarts

### One technical decision
I chose **JSON file storage (`saved-jobs.json`)** using Node's built-in `node:fs/promises` instead of introducing a database. Storing only an array of saved job IDs keeps `jobs.json` as the single source of truth for job details, avoids external dependencies or native drivers, and fits the starter project's zero-dependency architecture. To prevent race conditions under concurrent requests, `lib/saved.js` queues read-modify-write operations per file path and writes via a temporary file and rename.

### What I would do next
- Add user authentication and per-user saved job collections so saved lists are scoped to individual accounts.
- Move persistence to a database (e.g., SQLite or PostgreSQL) to support multi-instance deployments, indexing, and richer metadata such as saved timestamps or application status.
- Support cross-device syncing, keyboard shortcuts, and optional sorting/filtering within Saved Jobs.

### AI tool disclosure
AI assistance was used to support implementation planning, code drafting, and test creation. All code, edge cases, and tests were reviewed and verified by running the test suite and checking the live application.

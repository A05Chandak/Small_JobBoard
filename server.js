// A small job board: a JSON API and one page. Run with `npm start`.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { findJob, loadJobs, searchJobs } from "./lib/jobs.js";
import { clearSavedJobs, DEFAULT_SAVED_PATH, loadSavedIds, removeSavedJobId, saveJobId } from "./lib/saved.js";

const PORT = Number(process.env.PORT ?? 3000);
// 16 KB cap on incoming JSON payloads, enforced against actual received bytes.
const MAX_BODY_BYTES = 16 * 1024;

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function sendJson(res, status, body) {
  if (res.headersSent || res.writableEnded || res.destroyed) {
    return;
  }
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

async function readJsonBody(req) {
  const contentLength = Number(req.headers["content-length"]);
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    req.resume();
    throw new HttpError(413, "Request body too large");
  }

  const chunks = [];
  let totalBytes = 0;

  try {
    for await (const chunk of req) {
      totalBytes += chunk.length;
      if (totalBytes > MAX_BODY_BYTES) {
        throw new HttpError(413, "Request body too large");
      }
      chunks.push(chunk);
    }
  } catch (err) {
    if (err instanceof HttpError) {
      throw err;
    }
    throw new HttpError(400, "Request body stream interrupted");
  }

  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) {
    throw new HttpError(400, "Request body is required");
  }

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new HttpError(400, "Invalid JSON body");
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new HttpError(400, "Request body must be a JSON object");
  }

  return parsed;
}

export function createApp({ jobsPath, savedPath = DEFAULT_SAVED_PATH } = {}) {
  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", "http://localhost");

      if (req.method === "GET" && url.pathname === "/api/jobs") {
        const jobs = await loadJobs(jobsPath);
        return sendJson(res, 200, searchJobs(jobs, url.searchParams.get("q")));
      }

      if (req.method === "GET" && url.pathname === "/api/saved") {
        const [jobs, savedIds] = await Promise.all([loadJobs(jobsPath), loadSavedIds(savedPath)]);
        const savedJobs = savedIds.map((id) => findJob(jobs, id)).filter(Boolean);
        return sendJson(res, 200, savedJobs);
      }

      if (req.method === "POST" && url.pathname === "/api/saved") {
        const body = await readJsonBody(req);
        const jobId = typeof body.jobId === "string" ? body.jobId.trim() : "";
        if (!jobId) {
          return sendJson(res, 400, { error: "jobId is required and must be a non-empty string" });
        }

        const jobs = await loadJobs(jobsPath);
        const job = findJob(jobs, jobId);
        if (!job) {
          return sendJson(res, 404, { error: "Job not found" });
        }

        const { alreadySaved } = await saveJobId(savedPath, job.id);
        return sendJson(res, alreadySaved ? 200 : 201, { saved: true, alreadySaved, job });
      }

      if (req.method === "DELETE" && url.pathname === "/api/saved") {
        const { removedCount } = await clearSavedJobs(savedPath);
        return sendJson(res, 200, { removedAll: true, removedCount });
      }

      if (req.method === "DELETE" && url.pathname === "/api/saved/") {
        return sendJson(res, 400, { error: "Job ID is required" });
      }

      const deleteMatch = req.method === "DELETE" ? url.pathname.match(/^\/api\/saved\/([^/]+)$/) : null;
      if (deleteMatch) {
        let jobId;
        try {
          jobId = decodeURIComponent(deleteMatch[1]).trim();
        } catch {
          return sendJson(res, 400, { error: "Invalid job ID" });
        }
        if (!jobId) {
          return sendJson(res, 400, { error: "Job ID is required" });
        }

        const { removed } = await removeSavedJobId(savedPath, jobId);
        return sendJson(res, 200, { removed, jobId });
      }

      if (req.method === "GET" && (url.pathname === "/" || url.pathname === "/app.js")) {
        const file = url.pathname === "/" ? "index.html" : "app.js";
        const type = file.endsWith(".html") ? "text/html" : "text/javascript";
        const body = await readFile(new URL(`./public/${file}`, import.meta.url));
        if (res.headersSent || res.writableEnded || res.destroyed) {
          return;
        }
        res.writeHead(200, { "content-type": `${type}; charset=utf-8` });
        return res.end(body);
      }

      sendJson(res, 404, { error: "Not found" });
    } catch (err) {
      if (res.headersSent || res.writableEnded || res.destroyed) {
        return;
      }
      if (err instanceof HttpError) {
        return sendJson(res, err.status, { error: err.message });
      }
      console.error(err);
      sendJson(res, 500, { error: "Something went wrong" });
    }
  });
}

// Started directly (npm start), not imported by a test.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  createApp().listen(PORT, () => console.log(`Job board on http://localhost:${PORT}`));
}

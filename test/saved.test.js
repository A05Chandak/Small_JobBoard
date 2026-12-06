import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../server.js";

async function startTestServer(t, savedPath) {
  const server = createApp({ savedPath });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
  });
  return { server, baseUrl };
}

async function createTempSavedPath(t) {
  const dir = await mkdtemp(join(tmpdir(), "job-board-test-"));
  t.after(async () => {
    await rm(dir, { recursive: true, force: true });
  });
  return join(dir, "saved-jobs.json");
}

test("GET /api/saved returns an empty array when no jobs are saved", async (t) => {
  const savedPath = await createTempSavedPath(t);
  const { baseUrl } = await startTestServer(t, savedPath);

  const res = await fetch(`${baseUrl}/api/saved`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.deepEqual(body, []);
});

test("POST /api/saved saves a valid job and GET /api/saved returns complete job details", async (t) => {
  const savedPath = await createTempSavedPath(t);
  const { baseUrl } = await startTestServer(t, savedPath);

  const postRes = await fetch(`${baseUrl}/api/saved`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jobId: "j2" }),
  });
  assert.equal(postRes.status, 201);
  const postBody = await postRes.json();
  assert.equal(postBody.saved, true);
  assert.equal(postBody.alreadySaved, false);
  assert.equal(postBody.job.id, "j2");
  assert.equal(postBody.job.title, "Frontend Developer Intern");

  const getRes = await fetch(`${baseUrl}/api/saved`);
  assert.equal(getRes.status, 200);
  const savedJobs = await getRes.json();
  assert.equal(savedJobs.length, 1);
  assert.deepEqual(savedJobs[0], {
    id: "j2",
    title: "Frontend Developer Intern",
    company: "Kite Learning",
    location: "Pune",
    stipend: 15000,
  });
});

test("POST /api/saved prevents duplicate entries for the same job", async (t) => {
  const savedPath = await createTempSavedPath(t);
  const { baseUrl } = await startTestServer(t, savedPath);

  const first = await fetch(`${baseUrl}/api/saved`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jobId: "j1" }),
  });
  assert.equal(first.status, 201);

  const second = await fetch(`${baseUrl}/api/saved`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jobId: "j1" }),
  });
  assert.equal(second.status, 200);
  const secondBody = await second.json();
  assert.equal(secondBody.alreadySaved, true);

  const listRes = await fetch(`${baseUrl}/api/saved`);
  const savedJobs = await listRes.json();
  assert.equal(savedJobs.length, 1);
  assert.equal(savedJobs[0].id, "j1");

  const rawStored = JSON.parse(await readFile(savedPath, "utf8"));
  assert.deepEqual(rawStored, ["j1"]);
});

test("DELETE /api/saved/:jobId removes a saved job while keeping it in /api/jobs", async (t) => {
  const savedPath = await createTempSavedPath(t);
  const { baseUrl } = await startTestServer(t, savedPath);

  await fetch(`${baseUrl}/api/saved`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jobId: "j3" }),
  });

  const delRes = await fetch(`${baseUrl}/api/saved/j3`, { method: "DELETE" });
  assert.equal(delRes.status, 200);
  const delBody = await delRes.json();
  assert.equal(delBody.removed, true);
  assert.equal(delBody.jobId, "j3");

  const savedRes = await fetch(`${baseUrl}/api/saved`);
  assert.deepEqual(await savedRes.json(), []);

  const jobsRes = await fetch(`${baseUrl}/api/jobs`);
  const allJobs = await jobsRes.json();
  assert.ok(allJobs.some((j) => j.id === "j3"));
});

test("POST /api/saved returns 404 for an unknown job ID", async (t) => {
  const savedPath = await createTempSavedPath(t);
  const { baseUrl } = await startTestServer(t, savedPath);

  const res = await fetch(`${baseUrl}/api/saved`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jobId: "does-not-exist" }),
  });
  assert.equal(res.status, 404);
  const body = await res.json();
  assert.ok(body.error);
});

test("POST /api/saved returns 400 for missing or invalid request bodies", async (t) => {
  const savedPath = await createTempSavedPath(t);
  const { baseUrl } = await startTestServer(t, savedPath);

  const invalidPayloads = [
    { body: undefined, label: "empty body" },
    { body: "{not-json", label: "malformed JSON" },
    { body: JSON.stringify(["j1"]), label: "array instead of object" },
    { body: JSON.stringify({}), label: "missing jobId" },
    { body: JSON.stringify({ jobId: 123 }), label: "non-string jobId" },
    { body: JSON.stringify({ jobId: "   " }), label: "blank jobId" },
  ];

  for (const { body, label } of invalidPayloads) {
    const res = await fetch(`${baseUrl}/api/saved`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
    });
    assert.equal(res.status, 400, `Expected 400 for ${label}`);
    const errBody = await res.json();
    assert.ok(errBody.error, `Expected error message for ${label}`);
  }
});

test("DELETE /api/saved/:jobId handles unsaved or unknown IDs gracefully", async (t) => {
  const savedPath = await createTempSavedPath(t);
  const { baseUrl } = await startTestServer(t, savedPath);

  await fetch(`${baseUrl}/api/saved`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jobId: "j5" }),
  });

  const unsavedRes = await fetch(`${baseUrl}/api/saved/j1`, { method: "DELETE" });
  assert.equal(unsavedRes.status, 200);
  const unsavedBody = await unsavedRes.json();
  assert.equal(unsavedBody.removed, false);

  const unknownRes = await fetch(`${baseUrl}/api/saved/unknown-id`, { method: "DELETE" });
  assert.equal(unknownRes.status, 200);
  const unknownBody = await unknownRes.json();
  assert.equal(unknownBody.removed, false);

  const savedRes = await fetch(`${baseUrl}/api/saved`);
  const savedJobs = await savedRes.json();
  assert.deepEqual(savedJobs.map((j) => j.id), ["j5"]);
});

test("handles malformed JSON in storage file safely without crashing", async (t) => {
  const savedPath = await createTempSavedPath(t);
  await writeFile(savedPath, "{broken json!!!", "utf8");
  const { baseUrl } = await startTestServer(t, savedPath);

  const getRes = await fetch(`${baseUrl}/api/saved`);
  assert.equal(getRes.status, 200);
  assert.deepEqual(await getRes.json(), []);

  const postRes = await fetch(`${baseUrl}/api/saved`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jobId: "j4" }),
  });
  assert.equal(postRes.status, 201);

  const afterRes = await fetch(`${baseUrl}/api/saved`);
  const afterJobs = await afterRes.json();
  assert.deepEqual(afterJobs.map((j) => j.id), ["j4"]);
});

test("concurrent POST /api/saved requests do not overwrite each other", async (t) => {
  const savedPath = await createTempSavedPath(t);
  const { baseUrl } = await startTestServer(t, savedPath);

  const ids = ["j1", "j2", "j3", "j4", "j5"];
  const responses = await Promise.all(
    ids.map((jobId) =>
      fetch(`${baseUrl}/api/saved`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jobId }),
      })
    )
  );
  assert.ok(responses.every((r) => r.status === 201));

  const savedRes = await fetch(`${baseUrl}/api/saved`);
  const savedJobs = await savedRes.json();
  assert.deepEqual(savedJobs.map((j) => j.id).sort(), ids.slice().sort());
});

test("saved jobs persist across server restarts", async (t) => {
  const savedPath = await createTempSavedPath(t);

  const server1 = createApp({ savedPath });
  await new Promise((resolve) => server1.listen(0, "127.0.0.1", resolve));
  const port1 = server1.address().port;

  await fetch(`http://127.0.0.1:${port1}/api/saved`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jobId: "j6" }),
  });
  await new Promise((resolve) => server1.close(resolve));

  const { baseUrl: baseUrl2 } = await startTestServer(t, savedPath);
  const res = await fetch(`${baseUrl2}/api/saved`);
  assert.equal(res.status, 200);
  const savedJobs = await res.json();
  assert.deepEqual(savedJobs.map((j) => j.id), ["j6"]);
  assert.equal(savedJobs[0].title, "Backend Developer Intern");
});

test("DELETE /api/saved removes all saved jobs in one call while keeping jobs in /api/jobs", async (t) => {
  const savedPath = await createTempSavedPath(t);
  const { baseUrl } = await startTestServer(t, savedPath);

  for (const jobId of ["j1", "j4", "j7"]) {
    await fetch(`${baseUrl}/api/saved`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jobId }),
    });
  }

  const clearRes = await fetch(`${baseUrl}/api/saved`, { method: "DELETE" });
  assert.equal(clearRes.status, 200);
  const clearBody = await clearRes.json();
  assert.deepEqual(clearBody, { removedAll: true, removedCount: 3 });

  const savedRes = await fetch(`${baseUrl}/api/saved`);
  assert.deepEqual(await savedRes.json(), []);

  const emptyClearRes = await fetch(`${baseUrl}/api/saved`, { method: "DELETE" });
  assert.equal(emptyClearRes.status, 200);
  assert.deepEqual(await emptyClearRes.json(), { removedAll: true, removedCount: 0 });

  const jobsRes = await fetch(`${baseUrl}/api/jobs`);
  const allJobs = await jobsRes.json();
  assert.equal(allJobs.length, 8);
});

test("existing routes GET /, GET /app.js, and GET /api/jobs continue to work", async (t) => {
  const savedPath = await createTempSavedPath(t);
  const { baseUrl } = await startTestServer(t, savedPath);

  const htmlRes = await fetch(`${baseUrl}/`);
  assert.equal(htmlRes.status, 200);
  const html = await htmlRes.text();
  assert.match(html, /Saved Jobs/);
  assert.match(html, /id="remove-all"/);

  const jsRes = await fetch(`${baseUrl}/app.js`);
  assert.equal(jsRes.status, 200);

  const jobsRes = await fetch(`${baseUrl}/api/jobs?q=remote`);
  assert.equal(jobsRes.status, 200);
  const jobs = await jobsRes.json();
  assert.deepEqual(jobs.map((j) => j.id), ["j1", "j3", "j6", "j8"]);
});

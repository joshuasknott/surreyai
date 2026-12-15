// Explicit, bounded synthetic rehearsal on the existing Studio. No real CVs or
// provider keys. Public test portfolios are removed in finally, even on failure.
import { mkdir, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";

if (!process.argv.includes("--live")) throw new Error("Pass --live to run the production rehearsal.");
const origin = "https://portfolio-studio-1uu.pages.dev";
const count = Math.max(1, Math.min(70, Number(process.argv.find((x) => x.startsWith("--users="))?.split("=")[1]) || 70));
const run = randomUUID();
const records = [], failures = [], metrics = {};
const output = `output/workshop-readiness/live-${run}`;
await mkdir(output, { recursive: true });
const fixture = {
  version: 1, name: `Workshop check ${run.slice(0, 8)}`, templateId: "cobalt",
  profile: { name: "Workshop reliability check", headline: "Synthetic test portfolio", bio: "Temporary automated verification. This is not a student's portfolio." },
  theme: { background: "#ffffff", surface: "#ffffff", color: "#111111", muted: "#555555", accent: "#ff4a00", border: "#dddddd", headingFont: "inter", bodyFont: "inter" },
  sections: [{ id: "hero", type: "hero", title: "Synthetic workshop check", body: "Temporary verification of publishing; removed after this test.", layout: "split", visible: true, style: {}, items: [] }],
  seo: { title: "Temporary workshop check", description: "Synthetic verification, not a real portfolio." },
};
async function api(path, record, method = "GET", body) {
  const response = await fetch(`${origin}/api${path}`, {
    method, signal: AbortSignal.timeout(path.startsWith("/ai/") ? 105_000 : 35_000),
    headers: { Origin: origin, ...(body ? { "Content-Type": "application/json" } : {}),
      ...(record?.cookie ? { Cookie: record.cookie, "X-Portfolio-CSRF": record.csrf } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${data.code || "request_failed"}`);
  return { response, data };
}
function session(response, record) {
  const cookies = response.headers.getSetCookie();
  record.cookie = cookies.map((x) => x.split(";")[0]).join("; ");
  record.csrf = decodeURIComponent(record.cookie.match(/ps_csrf=([^;]+)/)?.[1] || "");
}
async function burst(name, fn) {
  const start = performance.now();
  const results = await Promise.allSettled(records.map(async (record) => {
    const at = performance.now(); await fn(record); return performance.now() - at;
  }));
  const times = results.filter((x) => x.status === "fulfilled").map((x) => x.value).sort((a,b) => a-b);
  const failed = results.filter((x) => x.status === "rejected");
  failures.push(...failed.map((x) => ({ stage: name, error: x.reason.message })));
  metrics[name] = { passed: times.length, failed: failed.length, p95Ms: Math.round(times[Math.ceil(times.length * .95) - 1] || 0), totalMs: Math.round(performance.now() - start) };
  console.log(name, JSON.stringify(metrics[name]));
  if (failed.length) throw new Error(`${name}: ${failed.length} failed`);
}
try {
  for (let i=0; i<count; i++) records.push({});
  await burst("accountSignup", async (record) => {
    record.email = `workshop-check-${run}-${records.indexOf(record)}@example.test`;
    record.password = `Workshop-${randomUUID()}`;
    const { response, data } = await api("/auth/signup", null, "POST", {name:"Workshop reliability check",email:record.email,password:record.password});
    record.userId = data.user.id; session(response, record);
  });
  await burst("accountReturn", async (record) => {
    await api("/auth/logout", record, "POST");
    const {response,data} = await api("/auth/login", null, "POST", {email:record.email,password:record.password});
    if(data.user.id !== record.userId) throw new Error("Login changed account identity");
    session(response,record);
    delete record.password;
  });
  if (process.argv.includes("--ai-check")) {
    const start = performance.now();
    const result = await api("/ai/generate", records[0], "POST", {document:fixture, prompt:"Change only theme.accent to #0055aa. Keep the rest of this synthetic test portfolio unchanged."});
    if (result.data.document?.theme?.accent?.toLowerCase() !== "#0055aa") throw new Error("Live AI edit did not return the requested accent");
    metrics.aiCheck = {passed:1, totalMs: Math.round(performance.now()-start)};
    console.log("aiCheck",JSON.stringify(metrics.aiCheck));
  }
  await burst("create", async (record) => {
    record.project = (await api("/projects", record, "POST", { document: fixture })).data.project;
  });
  await burst("save", async (record) => {
    const data = { document: { ...record.project.document, profile: { ...record.project.document.profile, bio: `Saved synthetic check ${run}` } }, expectedRevision: record.project.revision };
    const first = (await api(`/projects/${record.project.id}`, record, "PATCH", data)).data.project;
    const replay = (await api(`/projects/${record.project.id}`, record, "PATCH", data)).data.project;
    if (first.revision !== replay.revision) throw new Error("Save replay incremented revision");
    record.project = first;
  });
  await burst("publish", async (record) => {
    const body = { expectedRevision: record.project.revision };
    const first = (await api(`/projects/${record.project.id}/publish`, record, "POST", body)).data;
    const replay = (await api(`/projects/${record.project.id}/publish`, record, "POST", body)).data;
    if (first.publicUrl !== replay.publicUrl || first.project.revision !== replay.project.revision) throw new Error("Publish replay changed URL/revision");
    record.project = first.project; record.publicUrl = first.publicUrl;
  });
  if (new Set(records.map((r) => r.publicUrl)).size !== count) throw new Error("Duplicate public URLs");
  await burst("publicRead", async (record) => {
    const response = await fetch(record.publicUrl, { signal: AbortSignal.timeout(20_000) });
    if (!response.ok || !(await response.text()).includes("Synthetic workshop check")) throw new Error("Public page could not be verified");
  });
  await burst("republish", async (record) => {
    const result = (await api(`/projects/${record.project.id}/publish`, record, "POST", { expectedRevision: record.project.revision })).data;
    if (result.publicUrl !== record.publicUrl) throw new Error("Republish moved the URL");
    record.project = result.project;
  });
} catch (error) {
  failures.push({ stage: "run", error: error.message });
  process.exitCode = 1;
} finally {
  const cleaned = await Promise.allSettled(records.map(async (record) => {
    if (record.project) await api(`/projects/${record.project.id}`, record, "DELETE");
    if (record.cookie) await api("/auth/logout", record, "POST");
  }));
  metrics.cleanup = { passed: cleaned.filter((x) => x.status === "fulfilled").length, failed: cleaned.filter((x) => x.status === "rejected").length };
  if (metrics.cleanup.failed) process.exitCode = 1;
  // Only known IDs from this run; no cookies, passwords, CVs or access keys.
  await writeFile(`${output}/results.json`, JSON.stringify({ run, origin, count, metrics, failures,
    testRecords: records.map((r) => ({ userId: r.userId, projectId: r.project?.id, publicUrl: r.publicUrl })) }, null, 2));
  console.log("cleanup", JSON.stringify(metrics.cleanup));
  console.log(`Evidence: ${output}/results.json`);
}

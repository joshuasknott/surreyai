import { test, expect, request as requestFactory } from "@playwright/test";
import { templates } from "../../src/data/templates";
import { createPersonalizedPortfolio, studentFromDocument } from "../../src/data/personalize";

const origin = `http://127.0.0.1:${process.env.PORTFOLIO_TEST_PORT || "8788"}`;
const authHeaders = { Origin: origin, "Content-Type": "application/json" };

async function mapBounded<T, R>(
  items: T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<Array<PromiseSettledResult<R>>> {
  const results: Array<PromiseSettledResult<R>> = Array(items.length);
  let cursor = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (true) {
        const index = cursor++;
        if (index >= items.length) return;
        try {
          results[index] = {
            status: "fulfilled",
            value: await worker(items[index], index),
          };
        } catch (reason) {
          results[index] = { status: "rejected", reason };
        }
      }
    }),
  );
  return results;
}

test("70 same-network users sign up, save, publish and republish concurrently", async () => {
  test.setTimeout(180_000);
  const indexes = Array.from({ length: 70 }, (_, index) => index);
  type Session = {
    context: Awaited<ReturnType<typeof requestFactory.newContext>>;
    projectId: string;
    csrf: string;
  };
  const sessions: Session[] = [];
  const setup = await mapBounded(indexes, 70, async (index) => {
    const context = await requestFactory.newContext({ baseURL: origin });
    try {
      const email = `load-qa-${Date.now()}-${index}@example.com`;
      const password = "Load QA password 2026!";
      const signup = await context.post("/api/auth/signup", {
        headers: authHeaders,
        data: { name: `Load QA ${index}`, email, password },
      });
      expect(signup.ok()).toBeTruthy();
      const state = await context.storageState();
      const csrf = decodeURIComponent(
        state.cookies.find((cookie) => cookie.name === "ps_csrf")?.value || "",
      );
      expect(csrf).toBeTruthy();
      const document = createPersonalizedPortfolio(templates[0].id, {
        ...studentFromDocument(templates[0].document), name: "Workshop Student",
      });
      document.name = `Load QA portfolio ${index}`;
      // All students share a name to exercise automatic address collisions.
      document.profile.name = "Workshop Student";
      const created = await context.post("/api/projects", {
        headers: { ...authHeaders, "X-Portfolio-CSRF": csrf },
        data: { name: document.name, document, aiMode: "society" },
      });
      expect(created.ok()).toBeTruthy();
      const projectId = ((await created.json()) as { project: { id: string } })
        .project.id;
      return { context, projectId, csrf };
    } catch (error) {
      await context.dispose();
      throw error;
    }
  });
  const setupFailures = setup.filter(
    (result): result is PromiseRejectedResult => result.status === "rejected",
  );
  sessions.push(
    ...setup
      .filter(
        (result): result is PromiseFulfilledResult<Session> =>
          result.status === "fulfilled",
      )
      .map((result) => result.value),
  );
  try {
    expect(
      setupFailures,
      setupFailures.map((failure) => String(failure.reason)).join("\n"),
    ).toHaveLength(0);

    const readStarted = performance.now();
    const reads = await Promise.all(
      sessions.map(async (session) => {
        const at = performance.now();
        const response = await session.context.get(
          `/api/projects/${session.projectId}`,
          { headers: { Origin: origin } },
        );
        return { ok: response.ok(), ms: performance.now() - at };
      }),
    );
    const readElapsed = performance.now() - readStarted;
    const readDurations = reads
      .map((result) => result.ms)
      .sort((a, b) => a - b);
    const readP95 = readDurations[Math.ceil(readDurations.length * 0.95) - 1];
    const readFailures = reads.filter((result) => !result.ok).length;

    const saveStarted = performance.now();
    const saves = await Promise.all(
      sessions.map(async (session, index) => {
        const projectResponse = await session.context.get(
          `/api/projects/${session.projectId}`,
          { headers: { Origin: origin } },
        );
        const project = (
          (await projectResponse.json()) as {
            project: {
              revision: number;
              document: (typeof templates)[number]["document"];
              name: string;
              aiMode: string;
            };
          }
        ).project;
        const document = {
          ...project.document,
          name: `Load QA saved ${index}`,
          profile: {
            ...project.document.profile,
            name: `Load QA saved ${index}`,
          },
        };
        const response = await session.context.patch(
          `/api/projects/${session.projectId}`,
          {
            headers: { ...authHeaders, "X-Portfolio-CSRF": session.csrf },
            data: {
              name: document.name,
              document,
              aiMode: project.aiMode,
              expectedRevision: project.revision,
            },
          },
        );
        return response.ok();
      }),
    );
    const saveElapsed = performance.now() - saveStarted;
    const saveFailures = saves.filter((ok) => !ok).length;
    console.log(
      `70-user-load users=${sessions.length} readFailures=${readFailures} readP95=${readP95.toFixed(1)}ms readTotal=${readElapsed.toFixed(1)}ms saveFailures=${saveFailures} saveTotal=${saveElapsed.toFixed(1)}ms`,
    );
    expect(readFailures).toBe(0);
    expect(saveFailures).toBe(0);
    expect(readP95).toBeLessThan(5_000);
    const urls = await Promise.all(
      sessions.map(async (session) => {
        const headers = { ...authHeaders, "X-Portfolio-CSRF": session.csrf };
        const current = await session.context.get(
          `/api/projects/${session.projectId}`,
        );
        let project = (await current.json()).project;
        // Same display name intentionally retained at publication time.
        project.document.profile.name = "Workshop Student";
        const save = await session.context.patch(
          `/api/projects/${session.projectId}`,
          {
            headers,
            data: {
              document: project.document,
              expectedRevision: project.revision,
            },
          },
        );
        expect(save.ok()).toBeTruthy();
        project = (await save.json()).project;
        const data = { expectedRevision: project.revision };
        const published = await session.context.post(
          `/api/projects/${session.projectId}/publish`,
          { headers, data },
        );
        expect(published.ok(), await published.text()).toBeTruthy();
        const first = await published.json();
        const replay = await session.context.post(
          `/api/projects/${session.projectId}/publish`,
          { headers, data },
        );
        expect(replay.ok()).toBeTruthy();
        expect((await replay.json()).project.revision).toBe(
          first.project.revision,
        );
        const publicPage = await fetch(first.publicUrl);
        expect(publicPage.ok).toBeTruthy();
        expect(await publicPage.text()).toContain("Workshop Student");
        const republished = await session.context.post(
          `/api/projects/${session.projectId}/publish`,
          {
            headers,
            data: { expectedRevision: first.project.revision },
          },
        );
        expect(republished.ok()).toBeTruthy();
        expect((await republished.json()).publicUrl).toBe(first.publicUrl);
        return first.publicUrl;
      }),
    );
    expect(new Set(urls).size).toBe(70);
    console.log(
      "70-user-workshop signup=70 save=70 publish=70 replay=70 republish=70 uniqueUrls=70",
    );
  } finally {
    await mapBounded(sessions, 5, async (session) => {
      await session.context
        .delete(`/api/projects/${session.projectId}`, {
          headers: { ...authHeaders, "X-Portfolio-CSRF": session.csrf },
        })
        .catch(() => {});
      await session.context
        .post("/api/auth/logout", {
          headers: { ...authHeaders, "X-Portfolio-CSRF": session.csrf },
        })
        .catch(() => {});
      await session.context.dispose();
    });
  }
});

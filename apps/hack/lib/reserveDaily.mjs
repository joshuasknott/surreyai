import { get, put } from "@vercel/blob";

// One private, non-personal counter per operation. Conditional updates ensure
// overlapping functions cannot both reserve the last available slot.
export async function reserveDaily(
  name, rawLimit, token, store = { get, put },
  now = Date.now()
) {
  if (!token || !/^\d{1,5}$/.test(rawLimit) || !Number(rawLimit)) return false;
  const day = new Date(now).toISOString().slice(0, 10);
  const key = "usage-v1/" + name + ".json";
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const current = await store.get(key, {
        access: "private", token, useCache: false, abortSignal: AbortSignal.timeout(3000),
      });
      let count = 0;
      if (current) {
        if (current.statusCode !== 200 || !current.blob.etag) return false;
        const data = await new Response(current.stream).json();
        if (!Number.isSafeInteger(data.count) || data.count < 0 ||
            typeof data.day !== "string" || data.day > day) return false;
        if (data.day === day) count = data.count;
      }
      if (count >= Number(rawLimit)) return false;
      await store.put(key, JSON.stringify({ day, count: count + 1 }), {
        access: "private", token, addRandomSuffix: false, contentType: "application/json",
        abortSignal: AbortSignal.timeout(3000),
        ...(current ? { allowOverwrite: true, ifMatch: current.blob.etag } : { allowOverwrite: false }),
      });
      return true;
    } catch (error) {
      if (!(error instanceof Error) || !/precondition|already exists|etag|conflict/i.test(error.message)) return false;
    }
  }
  return false;
}

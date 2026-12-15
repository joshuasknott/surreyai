import { AsyncLocalStorage } from "node:async_hooks";
import type { APIRoute } from "astro";

const visitors = new AsyncLocalStorage<string>();
export const visitorKey = () => visitors.getStore();

// Keep streamed workflow steps tied to their originating request.
export function withVisitor(handler: APIRoute): APIRoute {
  return context => {
    const address = context.request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim()
      || context.clientAddress || "unknown";
    return visitors.run("ai:" + address, () => handler(context));
  };
}

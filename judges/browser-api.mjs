import { createDesk } from "./desk.js";

const desk = createDesk({ mode: "browser" });
const pageSession = new Map();

export const sessionStorage = {
  getItem(key) {
    return pageSession.get(key) ?? null;
  },
  setItem(key, value) {
    pageSession.set(key, value);
  },
};

const endpoints = {
  "/api/status": async () => {
    await desk.ready();
    return { mode: "browser", model: desk.model, ready: true };
  },
  "/api/tickets": () => ({ tickets: desk.tickets() }),
  "/api/resolve": ({ ticketId, agent }) => desk.resolve(ticketId, agent),
  "/api/approve": ({ runId }) => desk.approve(runId),
  "/api/benchmark": () => desk.benchmark(),
};

export async function browserFetch(path, options) {
  try {
    if (!Object.hasOwn(endpoints, path)) {
      return Response.json({ error: "That sandbox action is unavailable." }, { status: 404 });
    }
    const body = options?.body ? JSON.parse(options.body) : {};
    return Response.json(await endpoints[path](body));
  } catch (error) {
    return Response.json({ error: error.message }, { status: error.status ?? 500 });
  }
}

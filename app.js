import { browserFetch, sessionStorage } from "./browser-api.js";

const $ = (id) => document.getElementById(id);
const queue = $("ticket-select");
const buttons = {
  resolve: $("resolve"),
  approve: $("approve"),
  benchmark: $("run-benchmark"),
  followup: $("followup-button"),
};

const storageKey = "fixrelay.trace.v1";
const modeLabels = {
  browser: "Browser sandbox",
  local: "Local sandbox",
  "meko-local": "Meko · local engine",
  meko: "Meko · cloud",
};
const modelLabels = { rules: "Rules mode", ollama: "Ollama" };
const number = new Intl.NumberFormat("en", { maximumFractionDigits: 2 });
const dateTime = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" });
let connection = null;
let tickets = [];
let runs = new Map();
let approvals = new Map();
let pending = null;
let followupId = null;

async function request(path, body) {
  const options = body === undefined ? {} : {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
  const response = await browserFetch(path, options);
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("json")) {
    throw new Error(`Server returned an unexpected response (${response.status}).`);
  }
  const data = await response.json();
  if (!response.ok) {
    const message = typeof data.error === "string" ? data.error : data.error?.message;
    throw new Error(message ?? data.message ?? `Request failed (${response.status}).`);
  }
  return data;
}

function setText(id, value) {
  $(id).textContent = value;
}

function tell(message, error = false) {
  const announcement = $("announcement");
  announcement.textContent = message;
  announcement.hidden = !message;
  announcement.toggleAttribute("data-error", error);
}

function agentName(value) {
  const label = String(value ?? "Agent");
  return /^[a-z]$/i.test(label) ? `Agent ${label.toUpperCase()}` : label;
}

function initial(value) {
  return agentName(value).replace(/^agent\s+/i, "").charAt(0).toUpperCase();
}

function formatNumber(value) {
  return Number.isFinite(value) ? number.format(value) : "Not measured";
}

function milliseconds(value) {
  return Number.isFinite(value) ? `${number.format(value)} ms` : "Not measured";
}

function approvedTime(value) {
  const timestamp = typeof value === "string" ? Date.parse(value) : NaN;
  return Number.isFinite(timestamp) ? ` · ${dateTime.format(timestamp)} UTC` : "";
}

function modeName(mode) {
  return modeLabels[mode] ?? "Unknown mode";
}

function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

function selectedTicket() {
  return tickets.find((ticket) => String(ticket.id) === queue.value);
}

function loadTraces() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey) ?? "null");
    if (saved?.mode === connection?.mode) {
      runs = new Map(saved.runs);
      approvals = new Map(saved.approvals);
    }
  } catch {
    runs = new Map();
    approvals = new Map();
  }
}

function saveTraces() {
  try {
    sessionStorage.setItem(storageKey, JSON.stringify({
      mode: connection?.mode,
      runs: [...runs],
      approvals: [...approvals],
    }));
  } catch {
    // The current tab can still display its in-memory traces.
  }
}

function renderConnection() {
  const label = connection?.ready
    ? `${modeName(connection.mode)} · ${modelLabels[connection.model] ?? "Model unknown"}`
    : connection ? `${modeName(connection.mode)} · not ready` : "Disconnected";
  $("connection").dataset.state = connection?.ready
    ? connection.mode === "browser" || connection.mode === "local" ? "local" : "live"
    : "offline";
  setText("connection-label", label);
}

function renderControls() {
  const ready = connection?.ready && tickets.length > 0;
  queue.disabled = !tickets.length || Boolean(pending);
  buttons.resolve.disabled = !ready || Boolean(pending);
  buttons.approve.disabled = !ready || Boolean(pending);
  buttons.benchmark.disabled = !ready || Boolean(pending);
  buttons.followup.disabled = Boolean(pending);
  buttons.resolve.textContent = pending === "resolve" ? "Running triage…" : "Run triage ↗";
  buttons.approve.textContent = pending === "approve" ? "Saving…" : "Approve & share";
  buttons.benchmark.textContent = pending === "benchmark" ? "Running benchmark…" : "Run benchmark ↗";
}

function renderTicket() {
  const ticket = selectedTicket();
  $("ticket").hidden = !ticket;
  $("queue-empty").hidden = Boolean(ticket);
  if (!ticket) {
    setText("queue-empty", "No tickets loaded.");
    renderRun();
    return;
  }

  setText("ticket-id", ticket.id);
  setText("ticket-product", ticket.product ?? "Support");
  setText("ticket-summary", ticket.summary);
  setText("ticket-body", ticket.body);
  setText("ticket-agent", agentName(ticket.agent));
  setText("ticket-avatar", initial(ticket.agent));
  $("ticket-avatar").classList.toggle("avatar-b", initial(ticket.agent) === "B");
  renderRun(runs.get(String(ticket.id)));
}

function chooseFollowup(run) {
  const ticket = selectedTicket();
  if (!ticket || !approvals.has(run.id)) return null;
  const candidates = tickets.filter((item) =>
    item.id !== ticket.id && item.agent !== ticket.agent && item.product === ticket.product);
  return candidates.find((item) => item.demoOrder === ticket.demoOrder + 1) ?? candidates[0];
}

function renderFollowup(run) {
  const related = run && chooseFollowup(run);
  followupId = related ? String(related.id) : null;
  $("followup").hidden = !related;
  if (related) {
    setText("followup-ticket", `${agentName(related.agent)} · ${related.id} · ${related.summary}`);
  }
}

function renderTrace(steps) {
  const rows = (steps ?? []).map(({ label, detail }) => {
    const row = document.createElement("li");
    row.append(element("strong", label), element("span", detail ?? ""));
    return row;
  });
  $("trace-steps").replaceChildren(...rows);
  setText("trace-count", `${rows.length} ${rows.length === 1 ? "step" : "steps"}`);
}

function renderRun(run) {
  $("run-empty").hidden = Boolean(run);
  $("run-content").hidden = !run;
  const outcome = $("run-outcome");
  outcome.hidden = !run;
  renderFollowup(run);
  if (!run) return;

  outcome.dataset.outcome = run.outcome;
  outcome.textContent = run.outcome === "reuse" ? "Approved fix found" : "Human review required";
  setText("run-agent", agentName(run.agent));
  setText("run-mode", modeName(run.mode ?? connection?.mode));
  setText("run-resolution", run.resolution ?? "No resolution was returned.");
  $("canonical").hidden = !run.proposedFix || run.proposedFix === run.resolution;
  if (!$("canonical").hidden) setText("canonical-fix", run.proposedFix);

  $("citation").hidden = !run.source;
  if (run.source) {
    setText("citation-avatar", initial(run.source.agent));
    setText("citation-summary", run.source.summary ?? "Previously approved fix");
    setText("citation-meta", `${agentName(run.source.agent)} · ${run.source.ticketId}${approvedTime(run.source.approvedAt)}`);
  }

  const warnings = $("run-warnings");
  warnings.hidden = !run.warnings?.length;
  warnings.replaceChildren(...(run.warnings ?? []).map((warning) => element("li", warning)));
  const memoryId = approvals.get(run.id);
  $("approval").hidden = !run.canApprove || Boolean(memoryId);
  $("approval-result").hidden = !memoryId;
  if (memoryId) setText("approval-result", `Saved to shared memory · ${memoryId}`);

  renderTrace(run.steps);
  $("trace-ref").hidden = !run.traceId;
  if (run.traceId) setText("trace-ref", `Meko conversation · ${run.traceId}`);
  setText("metric-time", milliseconds(run.metrics?.elapsedMs));
  setText("metric-tokens", formatNumber(run.metrics?.tokens));
  setText("metric-steps", formatNumber(run.metrics?.steps));
}

async function operate(kind, action) {
  if (pending) return;
  pending = kind;
  tell("");
  renderControls();
  try {
    await action();
  } catch (error) {
    tell(error.message, true);
  } finally {
    pending = null;
    renderControls();
  }
}

function renderBenchmark(result) {
  const buckets = [
    ["First pass", result.first],
    ["Repeat", result.repeat],
  ];
  if (result.guard) buckets.push(["No-match guard", result.guard]);
  const rows = buckets.map(([label, values]) => {
    const row = document.createElement("tr");
    const heading = element("th", label);
    heading.scope = "row";
    const correct = Number.isFinite(values?.correct) && Number.isFinite(values?.count)
      ? `${values.correct} / ${values.count}`
      : "Not measured";
    const tokenCell = element("td", formatNumber(values?.tokens));
    if (Number.isFinite(values?.tokens) && Number.isFinite(values?.tokenSamples)) {
      const sample = element("span", `${values.tokenSamples} of ${values.count} cases`);
      sample.className = "sample-count";
      tokenCell.append(sample);
    }
    row.append(
      heading,
      element("td", formatNumber(values?.count)),
      element("td", milliseconds(values?.elapsedMs)),
      tokenCell,
      element("td", formatNumber(values?.steps)),
      element("td", correct)
    );
    return row;
  });
  $("benchmark-rows").replaceChildren(...rows);
  $("benchmark-output").hidden = false;
  const cases = Array.isArray(result.cases) ? result.cases.length : result.cases;
  const scope = Number.isFinite(cases) ? `${cases} synthetic cases · ` : "";
  const paired = Number.isFinite(result.compared) ? `${result.compared} paired comparisons · ` : "";
  setText("benchmark-note", `${scope}${paired}${modeName(result.mode ?? connection?.mode)} · Totals for each scenario.`);
}

queue.addEventListener("change", () => {
  tell("");
  renderTicket();
});

buttons.followup.addEventListener("click", () => {
  if (!followupId) return;
  queue.value = followupId;
  tell("Follow-up ticket loaded. Run triage to check shared memory.");
  renderTicket();
  buttons.resolve.focus();
});

buttons.resolve.addEventListener("click", () => {
  const ticket = selectedTicket();
  if (!ticket) return;
  operate("resolve", async () => {
    const run = await request("/api/resolve", { ticketId: ticket.id, agent: ticket.agent });
    runs.set(String(ticket.id), run);
    saveTraces();
    renderRun(run);
    tell(run.outcome === "reuse" ? "Triage complete. An approved fix is available." : "Triage complete. A human review is needed.");
  });
});

buttons.approve.addEventListener("click", () => {
  const ticket = selectedTicket();
  const run = ticket && runs.get(String(ticket.id));
  if (!run) return;
  operate("approve", async () => {
    const result = await request("/api/approve", { runId: run.id });
    if (!result.saved || !result.memoryId) throw new Error("The server did not confirm that memory was saved.");
    approvals.set(run.id, result.memoryId);
    const updated = result.run ?? run;
    approvals.set(updated.id, result.memoryId);
    runs.set(String(ticket.id), updated);
    saveTraces();
    renderRun(updated);
    tell("Fix approved and saved to shared memory.");
  });
});

buttons.benchmark.addEventListener("click", () => {
  operate("benchmark", async () => {
    $("benchmark-output").hidden = true;
    const result = await request("/api/benchmark", {});
    renderBenchmark(result);
    tell("Benchmark results are ready.");
  });
});

async function start() {
  const [status, loaded] = await Promise.allSettled([request("/api/status"), request("/api/tickets")]);
  if (status.status === "fulfilled") {
    connection = status.value;
    loadTraces();
  }
  renderConnection();
  if (loaded.status === "fulfilled") {
    tickets = [...(loaded.value.tickets ?? [])].sort((a, b) =>
      (a.demoOrder ?? Infinity) - (b.demoOrder ?? Infinity) || String(a.id).localeCompare(String(b.id), undefined, { numeric: true }));
  } else {
    tell(`Could not load the ticket queue. ${loaded.reason.message}`, true);
  }

  if (tickets.length) {
    queue.replaceChildren(...tickets.map((ticket) => {
      const option = element("option", `${ticket.id} · ${ticket.summary}`);
      option.value = String(ticket.id);
      return option;
    }));
    setText("ticket-count", `${tickets.length} tickets`);
    $("ticket-count").hidden = false;
  } else {
    queue.replaceChildren(element("option", "No tickets available"));
  }

  if (status.status === "rejected") tell(`Could not reach the FixRelay service. ${status.reason.message}`, true);
  else if (!connection.ready) tell(`${modeName(connection.mode)} is not ready. Check the server connection settings.`, true);
  renderTicket();
  renderControls();
}

start();

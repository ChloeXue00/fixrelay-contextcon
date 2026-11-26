# FixRelay

FixRelay is a ContextCon Agentic Support prototype. A support agent works a new issue, a reviewer approves the verified fix, and another agent can reuse it in a new session with the original ticket, agent, approval timestamp and memory trace.

All products, tickets and policies in the repository are synthetic. The workbench suggests support actions for review. It cannot change a customer account or send a message.

[Try the browser sandbox](https://chloexue00.github.io/fixrelay-contextcon/) · [Watch the 36-second Meko Local walkthrough](https://github.com/ChloeXue00/fixrelay-contextcon/releases/tag/v0.1.0).

## Start the workbench

Use Node.js 22 or newer. There are no npm dependencies.

```sh
npm test
npm start
```

Open [http://127.0.0.1:4178](http://127.0.0.1:4178). The default is a standalone sandbox with fixture routes and in-process memory. A server restart clears those approvals.

1. Run triage on **FR-001** with Agent A.
2. Read the canonical fix and click **Approve & share**.
3. Run **FR-002** with Agent B. The proposed fix cites FR-001 and the earlier approval.
4. Try the export-permission ticket and an ambiguous report ticket. The same product can have a different problem, and ambiguity requires human review.

## Connect Meko

### Meko Local

On macOS Apple silicon or supported Linux, run the versioned setup script. It starts an isolated Meko instance with project-local state, bound to the local machine. See the [Meko Local documentation](https://docs.mekodata.ai/reference/meko/).

```sh
./tools/setup-meko.sh
MEKO_MODE=local node tools/verify-live.mjs
MEKO_MODE=local FIXRELAY_NAMESPACE=demo npm start
```

The local edition uses SQLite. The verification script uploads the synthetic playbook, runs two independent agent sessions and checks the memory ID, cross-desk citation and ambiguity guards. Knowledge file uploads, decisions and approved memories are stored in the configured datapack.

### Hosted Meko with YugabyteDB

Create a dedicated datapack for synthetic FixRelay data in the [Meko console](https://cloud.mekodata.ai/). Set the following environment variables locally using a key with access to that datapack. Keep the token in the environment or a token file and out of the repo. [Meko MCP setup](https://docs.mekodata.ai/reference/mcp-server/)

```sh
export MEKO_MODE=cloud
export MEKO_DATAPACK_ID=YOUR_DEMO_DATAPACK_ID
export MEKO_TOKEN_FILE=/absolute/path/to/local-token-file
node tools/verify-live.mjs
npm start
```

The hosted adapter needs a working user datapack and key. See [current verification evidence](evidence/) for which runtime was exercised.

### Run the Ollama classifier

Install a local model such as `qwen3.5:9b`, start Ollama, and set `OLLAMA_MODEL=qwen3.5:9b` on the command above. Two model operations are available. The first classifies the synthetic ticket into a restricted vocabulary. Cold paths can draft a reply from the canonical playbook. Warm paths reuse the verified steps verbatim. Reviewer approval publishes the canonical fix, even when a draft uses different wording. Drafts and tickets carry no authority to change the permitted routes.

## How it works

1. Each agent starts a distinct request. Its product route scopes the shared-memory lookup.
2. Meko searches earlier memories and indexed knowledge. The app reuses only a prior approval for the exact product and route. The review panel shows the origin, trace, and whether a Meko policy matched.
3. A cold case goes to the reviewer. An ambiguous case requests more information and cannot publish a fix.
4. Approval writes the known repair as shared memory. The next agent can find it and cite the precise source, while Meko logs the synthetic conversation.

## Evaluation

The fixture set contains 36 tickets over six repeating symptom families, eight initial or distinct cases, and four ambiguous cases. The benchmark pairs the same 24 repeating tickets in two conditions. The first starts without a learned fix and consults the playbook. The second searches shared memory populated by preapproved synthetic fixtures in a separate test namespace. Six distinct or ambiguous controls check unsafe reuse. The Ollama UI benchmark caps the paired slice at six due to inference time.

- **Outcome:** A cold case must reach the correct playbook in review. A warm case must cite the correct originating ticket and exactly match the approved fix. Controls must reach review without memory reuse.
- **Time:** The server measures elapsed run time. The interactive flow additionally attempts conversation logging. Benchmark timings exclude both reviewer time and conversation logging.
- **Steps:** Count workflow trace stages, including review or escalation. Human waiting time is excluded.
- **Tokens:** The optional model reports prompt and generated token counts. Unavailable counts remain unmeasured. Meko's reported token savings are not substituted for measured model usage.

Synthetic fixtures and the set of demo routes cover the defined cases. They cannot establish quality or savings on operational customer data.

[ContextCon challenge and submission rules](https://www.hackerearth.com/lp/challenges/contextcon#challenge-2)

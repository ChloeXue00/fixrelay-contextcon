# Verification

Run `npm test` for the deterministic contract and failure cases. Use `node tools/verify-live.mjs` with the environment described in the root README to capture a fresh report from an actual Meko datapack.

Each live report records the context mode, model, source ticket and agent, memory ID, Meko trace IDs, measured stages, elapsed time, and available model tokens. The rules-mode benchmark is a workflow check over fixture routes. Ollama runs exercise model classification and record usage on synthetic cases. Hosted Meko requires its own run, since the local edition stores the datapack in SQLite.

## Observed runs

- [Meko Local, fixture routes](meko-local.json) covered all 36 fixtures, including 24/24 correct repeated-ticket reuses and 6/6 correct no-match review cases. It used 72 run stages for the repeat path versus 96 for the cold path over the same repeat cases. The real MCP retrieval added wall-clock time versus the in-process policy-only baseline.
- [Meko Local with Qwen 3.5 9B](meko-local-ollama.json) is an earlier six-pair inference run. The classifier abstained on one invitation variant. The cold and warm condition each met 5/6 expectations; all 10 no-match cases went to review. Prompt and output token counts totalled 1,675 cold and 778 warm. This is a small synthetic slice, with four cases from one issue family and two from another.
- [Walkthrough](https://github.com/ChloeXue00/fixrelay-contextcon/releases/tag/v0.1.0) shows an earlier browser run with 23/24 correct repeat reuses and 6/6 no-match reviews. Two subsequent runs using route-specific lookup returned 24/24 repeats.

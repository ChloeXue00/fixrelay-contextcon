# Verification

Run `npm test` for the deterministic contract and failure cases. Use `node tools/verify-live.mjs` with the environment described in the root README to capture a fresh report from an actual Meko datapack.

Each live report records the context mode, model, source ticket and agent, memory ID, Meko trace IDs, measured stages, elapsed time, and available model tokens. The rules-mode benchmark is a workflow check over fixture routes. Ollama runs exercise model classification and record usage on synthetic cases. Hosted Meko requires its own run, since the local edition stores the datapack in SQLite.

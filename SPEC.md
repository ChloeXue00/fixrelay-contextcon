# FixRelay acceptance criteria

The two desks start independent runs. Desk A identifies a new support issue and puts a synthetic, verified playbook in front of the reviewer. Only reviewer approval creates reusable memory. Desk B resolves a differently worded ticket using that memory and cites the exact originating ticket, desk, timestamp and available context trace.

- A cold run must end in review. Rejecting the approval or seeing an ambiguous ticket must leave shared memory unchanged.
- A warm run may suggest reuse only for an approved fix with the same product and route. Similar text from a different route must not be reused. Show a trace and the suggested remedy. The demo does not send customer messages or execute account changes.
- Optional Ollama mode classifies the ticket using a restricted route vocabulary. Low-confidence or invalid output abstains. Context or model failures remain visible, with a review path. Rules mode uses the fixture's suggested issue label, clearly identified in the UI.
- Compare the same repeated tickets in separate cold and warm conditions. Count recorded workflow steps, wall time, and Ollama-reported prompt plus generated tokens. Treat missing token usage as unmeasured. Mark fixture auto-approvals as benchmark setup, and never silently promote during routine use.
- Verify with 36 synthetic tickets and real Meko over MCP. Local Meko and hosted Meko/YugabyteDB are distinct modes. Include the actual observed integration mode in every result.

# FixRelay browser prototype

Run `node judges/build.mjs` from the repository root. It produces the static site in `judges/dist/` using the same workbench, synthetic tickets, decision logic and benchmark as the Node demo. The build replaces the UI's HTTP transport with a browser-local adapter. No dependencies or keys are required.

Serve the directory over HTTPS on a static host, or run `python3 -m http.server 4189 --bind 127.0.0.1 --directory judges/dist` to preview locally. For GitHub Pages, publish the contents of `judges/dist/` as the deployment root. All application URLs resolve relative to the published directory.

1. Run triage on FR-001 and approve the fix.
2. Open the follow-up and run Agent B on FR-002. Its trace cites Agent A's approved resolution.
3. Run the benchmark for the 36-ticket suite. It shows 24 paired first-pass and repeat comparisons and 6 no-match guard cases.

Approval and traces reset when the page reloads. The browser sandbox runs the rules mode with no model-token measurement. The menu links to the public repository, instructions to run against Meko, and a 36-second recording of the actual Meko Local workflow.

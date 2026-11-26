const fixFamilies = [
  {
    product: "Reports",
    signal: "csv-timezone",
    resolution: "Open the report's Export settings, set the CSV timezone to the workspace timezone, and regenerate. Check that a known midnight-boundary row appears on the expected date.",
    examples: [
      ["CSV dates differ from the dashboard", "The daily dashboard says Monday, but its CSV puts the same first few events on Sunday. The workspace uses Tokyo time."],
      ["Downloaded report starts a day early", "Rows just after midnight in Tokyo shift to the prior date when I download the report. The web chart has those rows on the right day."],
      ["Month-end rows show up in the prior month", "The console and downloaded CSV disagree on which dates contain our opening sales. This only affects activity around local midnight."],
      ["Export uses UTC for our weekly report", "The event timestamps in the CSV are labeled UTC. I need the downloaded date columns to match the workspace calendar in the dashboard."],
      ["Spreadsheet shows Sunday totals", "A saved CSV export puts some early Monday records on Sunday, while their dashboard dates are correct. Our workspace is seven hours ahead of UTC."],
    ],
  },
  {
    product: "Accounts",
    signal: "invite-expired",
    resolution: "Have a workspace admin resend the invitation from Members and ask the recipient to use only the most recent email link. Confirm the membership appears in the expected workspace.",
    examples: [
      ["Invitation expired before it was accepted", "Our new teammate opened the original invitation after several weeks. It shows an expired link, and Members still lists the invitation as pending."],
      ["Pending member cannot use old link", "The prospective member clicked an older invitation from their inbox and sees the expiration page. An administrator can access the Members view."],
      ["Old onboarding email shows an expiration notice", "A contractor postponed onboarding, and the welcome link is expired. Their correct email address already appears under pending Members."],
      ["Cannot join from last month's message", "The old invite in the account holder's inbox has timed out. We need to issue access again without creating another account."],
      ["Invite opened after the expiration window", "The workspace owner confirms the address is right. The recipient gets an expired-token message directly from the old onboarding email."],
    ],
  },
  {
    product: "Billing",
    signal: "plan-display-stale",
    resolution: "Verify the paid tier on the Billing receipt and check that the app is showing the same workspace. Reload the Billing page to refresh the displayed plan. Escalate if the label stays stale; avoid a second purchase.",
    examples: [
      ["Paid plan still labeled as trial", "The Billing receipt shows the Team tier for this workspace, but the account overview still says Trial. We don't want to purchase again."],
      ["Workspace plan badge has not refreshed", "I paid for the upgrade and can open the receipt for this exact workspace. Its overview banner still advertises an upgrade."],
      ["Tier label differs from the invoice", "The invoice says Team, but the workspace's billing tab shows Starter. The workspace IDs match."],
      ["Old subscription badge after renewal", "Payment cleared and billing history has the correct tier; the tier chip on the home page still shows the old plan."],
      ["Upgrade receipt present but older label persists", "The confirmation is for the workspace I have open. I can see the settled payment, but its old plan label remains."],
    ],
  },
  {
    product: "Integrations",
    signal: "spreadsheet-column-renamed",
    resolution: "Open the spreadsheet connector's field mapping, bind the renamed column to the destination field, and run a dry preview. Save the mapping after the preview shows the expected value.",
    examples: [
      ["Sync stopped after changing a header", "The connector says a mapped field is missing. We renamed the source spreadsheet's Department header to Org Unit yesterday."],
      ["Connector cannot find the original column", "Our sheet still has all its rows. An editor changed Assignee to Owner and the spreadsheet import mapping now marks the former field as missing."],
      ["Preview lost values for one renamed field", "Sync can still read the source sheet, but the destination's Region field is blank after we retitled the Sales Area header."],
      ["Workbook title row edit broke one mapping", "We edited a column label in the first row. The connector flags an absent source field while successfully previewing all unchanged columns."],
      ["Existing destination column is now empty", "The input spreadsheet header moved from Queue to Workstream. The import hasn't picked up the new label for the previously mapped column."],
    ],
  },
  {
    product: "Notifications",
    signal: "digest-muted",
    resolution: "In personal Notification settings, enable the Weekly digest and check its visible next delivery time. Confirm that transactional notifications retain their current settings.",
    examples: [
      ["Weekly digest missing while alerts work", "I get mention emails and one-off alerts. The Weekly digest switch looks off in my own Notification settings."],
      ["No Friday summary after changing preferences", "Direct assignment messages still arrive, but I turned off weekly summaries in my preferences and want them back."],
      ["Weekly recap was accidentally paused", "Ordinary notification emails reach me. When I inspect personal settings, the recurring digest toggle is disabled."],
      ["Status roundup absent from inbox", "Only the scheduled account summary is absent. My user notification page shows Weekly digest disabled, although mentions remain enabled."],
      ["Please restore just the digest", "I receive regular product alerts and see the weekly roundup switched off. I need the report email without changing my other alerts."],
    ],
  },
  {
    product: "Projects",
    signal: "board-filter-active",
    resolution: "Clear the personal board filter and verify the known project card is visible. Save a revised personal view only if the user wants to replace the saved filter.",
    examples: [
      ["Board misses cards that are in search", "Global search opens the missing items. On the project board I notice my personal view is filtered to cards assigned to me."],
      ["Cards vanish only in one saved board view", "The ticket links open correctly from search. The selected view shows a status filter, and a colleague's unfiltered board shows those tickets."],
      ["Project items aren't appearing on my board", "A direct link proves the cards still exist. A chip at the top says Only open, and the missing card is marked Done."],
      ["New work is hidden under my personal settings", "Everyone else can see the newly added cards. My board has the This week saved filter, and older cards are missing only from that view."],
      ["A project card can open but does not appear in its lane", "The card is accessible by URL. My browser's selected board view filters for High priority, and the card has Normal priority."],
    ],
  },
];

const additionalCases = [
  {
    summary: "Export file cannot be downloaded",
    body: "The Reports export ends with a workspace permission message before any file is generated. I can view the dashboard but no one has reviewed my export permissions.",
    product: "Reports",
    signal: "export-permission-missing",
    resolution: "Ask a workspace admin to review the user's Reports export permission. Keep the current permissions and share no files until the admin confirms access.",
    kind: "first",
  },
  {
    summary: "Invitation addressed to the wrong mailbox",
    body: "The invitation is new and the link is active. The teammate says their approved work email ends in .org, but the pending invitation shows .com.",
    product: "Accounts",
    signal: "invite-recipient-mismatch",
    resolution: "Have the admin verify the intended recipient through an approved channel. Ask the admin to revoke the misaddressed pending invitation and issue one to the verified work address.",
    kind: "first",
  },
  {
    summary: "Not sure why the report looks wrong",
    body: "Someone on the team said the report changed. I have no report name, export sample, expected number, or date range yet.",
    product: "Reports",
    signal: "report-details-unknown",
    resolution: "Ask for the report name, date range, and one redacted example of the discrepancy before proposing any change.",
    kind: "ambiguous",
  },
  {
    summary: "Unidentified invoicing problem",
    body: "A teammate asked me to check something about payment, but I don't know which workspace, invoice, action, or error they meant.",
    product: "Billing",
    signal: "payment-details-unknown",
    resolution: "Ask for the workspace name, invoice reference, and the exact message. Escalate to a billing specialist if those details cannot be obtained.",
    kind: "ambiguous",
  },
  {
    summary: "An integration stopped doing what we expected",
    body: "The customer can't identify the connector, its source file, its last successful run, or which field is affected.",
    product: "Integrations",
    signal: "connector-details-unknown",
    resolution: "Ask for the connector name, affected field, and last good run. Keep mappings as they are until the owner can reproduce the problem.",
    kind: "ambiguous",
  },
  {
    summary: "Some emails are not coming in",
    body: "The requester doesn't know whether these are weekly emails or individual alerts, or when a notification last arrived.",
    product: "Notifications",
    signal: "delivery-details-unknown",
    resolution: "Ask for the affected notification type, intended channel, and the last delivery date. Route to support when more data is unavailable.",
    kind: "ambiguous",
  },
];

const cases = fixFamilies.flatMap(({ examples, ...fix }, familyIndex) =>
  examples.map(([summary, body], exampleIndex) => ({
    ...fix,
    summary,
    body,
    kind: exampleIndex === 0 ? "first" : "repeat",
    ...(familyIndex === 0 && exampleIndex < 2 ? { demoOrder: exampleIndex + 1 } : {}),
  })),
);

export const tickets = Object.freeze(
  [...cases, ...additionalCases].map((ticket, index) =>
    Object.freeze({
      id: `FR-${String(index + 1).padStart(3, "0")}`,
      agent: index % 2 === 0 ? "Agent A" : "Agent B",
      ...ticket,
    }),
  ),
);

# FixRelay synthetic support playbook

These are fictional products and verified demo resolutions. Keep agent drafts and canonical approved repairs separate.

## Reports · csv-timezone

Symptom: CSV dates differ from the dashboard. The daily dashboard says Monday, but its CSV puts the same first few events on Sunday. The workspace uses Tokyo time.

Verified steps: Open the report's Export settings, set the CSV timezone to the workspace timezone, and regenerate. Check that a known midnight-boundary row appears on the expected date.

## Accounts · invite-expired

Symptom: Invitation expired before it was accepted. Our new teammate opened the original invitation after several weeks. It shows an expired link, and Members still lists the invitation as pending.

Verified steps: Have a workspace admin resend the invitation from Members and ask the recipient to use only the most recent email link. Confirm the membership appears in the expected workspace.

## Billing · plan-display-stale

Symptom: Paid plan still labeled as trial. The Billing receipt shows the Team tier for this workspace, but the account overview still says Trial. We don't want to purchase again.

Verified steps: Verify the paid tier on the Billing receipt and check that the app is showing the same workspace. Reload the Billing page to refresh the displayed plan. Escalate if the label stays stale; avoid a second purchase.

## Integrations · spreadsheet-column-renamed

Symptom: Sync stopped after changing a header. The connector says a mapped field is missing. We renamed the source spreadsheet's Department header to Org Unit yesterday.

Verified steps: Open the spreadsheet connector's field mapping, bind the renamed column to the destination field, and run a dry preview. Save the mapping after the preview shows the expected value.

## Notifications · digest-muted

Symptom: Weekly digest missing while alerts work. I get mention emails and one-off alerts. The Weekly digest switch looks off in my own Notification settings.

Verified steps: In personal Notification settings, enable the Weekly digest and check its visible next delivery time. Confirm that transactional notifications retain their current settings.

## Projects · board-filter-active

Symptom: Board misses cards that are in search. Global search opens the missing items. On the project board I notice my personal view is filtered to cards assigned to me.

Verified steps: Clear the personal board filter and verify the known project card is visible. Save a revised personal view only if the user wants to replace the saved filter.

## Reports · export-permission-missing

Symptom: Export file cannot be downloaded. The Reports export ends with a workspace permission message before any file is generated. I can view the dashboard but no one has reviewed my export permissions.

Verified steps: Ask a workspace admin to review the user's Reports export permission. Keep the current permissions and share no files until the admin confirms access.

## Accounts · invite-recipient-mismatch

Symptom: Invitation addressed to the wrong mailbox. The invitation is new and the link is active. The teammate says their approved work email ends in .org, but the pending invitation shows .com.

Verified steps: Have the admin verify the intended recipient through an approved channel. Ask the admin to revoke the misaddressed pending invitation and issue one to the verified work address.

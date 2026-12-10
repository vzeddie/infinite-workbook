# ExL project pause

Development is paused. This branch preserves the last local workbook improvements on top of the published v1.0.0 editions. The release on main serves the simulator at the Pages root and the story edition at /story/. The two editions use separate saves.

## Changes saved on this branch

- The worksheet scrolls within its own pane. Menus, formula bar, tabs, clock, and shift controls stay in view.
- The worksheet supports drag and Shift range selection and direct cell editing. The formula bar stays in sync.
- The inbox Close button dismisses the email window and returns focus to Emails. Unread mail pulses amber, with a static highlight under reduced motion.

## Ideas if development resumes

- Keep the standalone workbook for control over the interface and use it to teach spreadsheet skills through real work. A Google Sheets prototype could test economic rules.
- Try a turn-based day with a live forecast. Tune hours and client priorities while planning, then use a single **Close Day** action to commit deliveries, wages, and inbox updates. The current build still has **Dispatch** and a shift timer.
- Show what shipped, who's waiting, and which deadline is next. The current daily delivery target can report success while the backlog grows.
- Give players control over which clients get scarce capacity. Contrast an urgent, lower-margin job with a better-paying job that can wait.
- Show weekly wage cost, capacity gained, and signed recurring work before the player decides to hire.
- Teach functions as the business needs them. An Invoices sheet with different rates by client and service would give VLOOKUP a clear purpose.
- Revisit the endgame after the story has been developed.

The private story outline is kept separately from public Git history. Players can test the simulator edition without the story extension.

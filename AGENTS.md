# Infinite Workbook

## Development

- Use Node.js 24. Install test dependencies with `npm ci`, run `npx playwright install chromium`, then run `npm test`. The suite exercises formula and simulation rules and plays through onboarding in Chromium using the built HTML.
- Build the standalone HTML with `npm run build`. Keep CSS, game logic, and assets inlined in the shipped file. Run the offline browser test after changes to loading, persistence, or build output.
- Keep an isolated Cloud task in its existing checkout unless the user explicitly requests a worktree.
- Preserve existing browser saves and schema compatibility. Add a migration or preserve the incompatible data before launching a new workbook. Save exports identify the build version and commit.

## Gameplay and interface

- Let formulas allocate finite service-business resources. Keep simulation inputs read-only and enforce real constraints on control-cell outputs. Use deterministic conditions when practical.
- Validate tutorial outcomes across relevant conditions. Accept different formulas that solve the same problem. Introduce responsibilities as they become relevant and pause on promotion.
- Ship genuine spreadsheet syntax with clear unsupported-function and formula errors. Keep formula evaluation separate from unrestricted JavaScript execution.
- Keep the game runnable offline without telemetry, accounts, or remote collaborators. Use simulated workbook behavior and internal records for the fictional narrative.
- Preserve keyboard and touch access and use text as well as color to distinguish cell states.

## Releases

- Preserve `v0.3.0` for the first release. Future changes default to `release:minor`. Use `release:major` for substantial redesigns and expansions and `release:patch` for small fixes. State the selected bump and honor user overrides.
- The Release and deploy workflow handles version selection, testing, tagging and publication. A run for an already released commit reuses its artifact. GitHub Pages uses the same tested bytes.
- Keep the About metadata, credits, privacy disclosure, license, and recent release notes available offline. Keep the original commercial-use, attribution, notice, and no-endorsement terms in LICENSE.md.

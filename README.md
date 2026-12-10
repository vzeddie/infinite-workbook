# Infinite Workbook

Run a two-person service company in ExL. Assign employees to Processing or Review, use formulas to plan hours, and dispatch the workday. The Emails inbox carries dispatch instructions, client offers, and recaps. Close the day to save locally, and check Payroll before Friday settlement.

[Play the simulator](https://vzeddie.github.io/infinite-workbook/) · [Play the story edition](https://vzeddie.github.io/infinite-workbook/story/)

The simulator and story edition use separate saves. Pre-split ExL saves open in the story edition. The archived Meridian prototype is available through `?prototype=1`.

[Download a release for offline play](https://github.com/vzeddie/infinite-workbook/releases)

## Develop and test

With Node.js 24 and npm installed, run:

```sh
npm ci
npx playwright install chromium
npm test
```

On Linux, `npx playwright install --with-deps chromium` also installs required browser libraries. For managed Cloud Chromium, run `CHROMIUM_PATH=/usr/bin/chromium npm test` to test the artifact through a local browser route.

Run `npm run build` to generate `dist/infinite-workbook-v0.3.0.html` and `dist/infinite-workbook-story-v0.3.0.html`. Open either file in a browser, or serve `dist` with a local static server. Only the story edition bundles the story extension. To produce a different local version, run `node build.js vX.Y.Z`. Builds record the checked-out Git commit. The published artifact is self-contained and can be downloaded and played offline.

## Releases

Changes to the game, build, tests, or release tooling on `main` trigger the **Release and deploy** workflow. The first release is `v0.3.0`. Later releases use the merged pull request’s `release:major`, `release:minor`, or `release:patch` label, with minor as the default. Use **Run workflow** on `main` to retry deployment or supply a bump or exact version for a new commit. Set the repository Pages source to **GitHub Actions**.

See [LICENSE.md](LICENSE.md) for reuse and attribution terms.

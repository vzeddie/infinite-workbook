# Infinite Workbook

Manage a service team through formulas in a spreadsheet. Learn the workbook at Meridian Business Services, allocate staff hours, and earn promotions by building plans that keep working as conditions change.

[Play on GitHub Pages](https://vzeddie.github.io/infinite-workbook/) · [Download a release for offline play](https://github.com/vzeddie/infinite-workbook/releases)

## Develop and test

With Node.js 24 and npm installed, run:

```sh
npm ci
npx playwright install chromium
npm test
```

On Linux, `npx playwright install --with-deps chromium` also installs required browser libraries. For managed Cloud Chromium, run `CHROMIUM_PATH=/usr/bin/chromium npm test` to test the artifact through a local browser route.

Run `npm run build` to generate `dist/infinite-workbook-v0.3.0.html`. Open the generated file in a browser, or serve `dist` with a local static server. To produce a different local version, run `node build.js vX.Y.Z`. Builds record the checked-out Git commit. The published artifact is self-contained and can be downloaded and played offline.

## Releases

Changes to the game, build, tests, or release tooling on `main` trigger the **Release and deploy** workflow. The first release is `v0.3.0`. Later releases use the merged pull request’s `release:major`, `release:minor`, or `release:patch` label, with minor as the default. Use **Run workflow** on `main` to retry deployment or supply a bump or exact version for a new commit. Set the repository Pages source to **GitHub Actions**.

See [LICENSE.md](LICENSE.md) for reuse and attribution terms.

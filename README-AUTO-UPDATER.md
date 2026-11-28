# MAUNN TRACK CUE — GitHub Auto-Updater

Repository: https://github.com/maunnmusic/MAUNN-TRACK-CUE

The Windows NSIS app checks public GitHub Releases using `electron-updater`. The source, app assets, release workflow, and animated blue counter-border fix are committed on `main`.

## Publish the blue counter-border fix (v1.0.2)

The blue theme counter boxes now use the same moving conic border as the burgundy theme, with a blue glow pulse. This change is included in version **1.0.2**.

1. Open the repository's **Actions** tab.
2. Select **Build and publish MAUNN TRACK CUE (Windows)**.
3. Click **Run workflow**, keep branch **main**, and start it.
4. The workflow builds the Windows installer and publishes the artifacts to a draft GitHub release for `v1.0.2`.
5. Open **Releases**, edit the `v1.0.2` draft, and click **Publish release**.
6. Existing updater-enabled `1.0.1` installs will detect `1.0.2`, download it, and show **INSTALL & RESTART**.

The first updater-enabled installer, version `1.0.1`, is already available on the `v1.0.1` release. Older `1.0.0` installs did not contain the updater, so they must first install `1.0.1` manually.

## Future updates

1. Make the app changes and increase `version` in `package.json` (for example, `1.0.2` → `1.0.3`).
2. Commit the changes to `main`.
3. Create and publish a matching release tag (for example, `v1.0.3`), or run the workflow manually to have electron-builder create a draft release from the package version.
4. Publish the release. Installed copies check on launch, download the update, and show **INSTALL & RESTART**.

No GitHub access token is embedded in the app. Public releases are used for update downloads; the workflow uses GitHub Actions' temporary repository token to publish.

## Local development

`npm start` opens the app in development mode. Automatic update checks run only in the packaged app.

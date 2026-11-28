# MAUNN TRACK CUE — GitHub Auto-Updater

Repository: https://github.com/maunnmusic/MAUNN-TRACK-CUE

The Windows NSIS app checks public GitHub Releases using `electron-updater`.

## Version 1.0.4 — counter theme polish

- The SVG chase overlay is now hidden by default and only enabled in the blue theme. This prevents stray black SVG boxes from appearing beside the counters in the original theme.
- The blue perimeter chase is slower and more subtle, with a fine blue trail, a softer halo, and a restrained leading highlight.

## Publish this update

1. Open the repository's **Actions** tab.
2. Select **Build and publish MAUNN TRACK CUE (Windows)**.
3. Click **Run workflow**, keep branch **main**, and start it.
4. Wait for the Windows build to finish successfully.
5. GitHub Actions publishes the `v1.0.4` release with `MAUNN-TRACK-CUE-Setup-1.0.4.exe`, `latest.yml`, and the blockmap.
6. Existing updater-enabled installations will detect 1.0.4, download it, and show **INSTALL & RESTART**.

Older 1.0.0 installs did not include the updater. They must first install the 1.0.1 bootstrap version manually.

## Future updates

1. Make app changes and increase `version` in `package.json` (for example, `1.0.4` → `1.0.5`).
2. Commit the changes to `main`.
3. Publish a matching release tag (for example, `v1.0.5`) to start the workflow automatically, or run the workflow manually.
4. Installed copies check for updates on launch, download the release, and show **INSTALL & RESTART**.

No GitHub access token is embedded in the app. The workflow uses GitHub Actions' temporary repository token to publish release assets.

## Local development

`npm start` opens the app in development mode. Automatic update checks run only in the packaged app.

# MAUNN TRACK CUE — GitHub Auto-Updater

Repository: https://github.com/maunnmusic/MAUNN-TRACK-CUE

The Windows NSIS app checks public GitHub Releases using `electron-updater`.

## Version 1.0.3 — blue counter outline chase

The blue-theme **TRACKS IN CUE** and **REVIEWED TRACKS** counters now use an SVG rounded-rectangle outline. A bright blue dash and soft glow travel around the actual box perimeter, with a white highlight at the leading edge. The previous rotating conic-gradient/pseudo-element effects are disabled for these counters.

## Publish this update

1. Open the repository's **Actions** tab.
2. Select **Build and publish MAUNN TRACK CUE (Windows)**.
3. Click **Run workflow**, keep branch **main**, and start it.
4. Wait for the Windows build to finish successfully.
5. The workflow publishes the `v1.0.3` release with `MAUNN-TRACK-CUE-Setup-1.0.3.exe`, `latest.yml`, and the blockmap.
6. Existing updater-enabled installations on 1.0.1 or 1.0.2 will detect 1.0.3, download it, and show **INSTALL & RESTART**.

Older 1.0.0 installs did not include the updater. They must first install the 1.0.1 bootstrap version manually.

## Future updates

1. Make the app changes and increase `version` in `package.json` (for example, `1.0.3` → `1.0.4`).
2. Commit the changes to `main`.
3. Publish a matching `v1.0.4` release tag to start the workflow automatically, or run the workflow manually to publish the version in `package.json`.
4. Installed copies check for updates on launch, download the new release, and show **INSTALL & RESTART**.

No GitHub access token is embedded in the app. The workflow uses GitHub Actions' temporary repository token to publish release assets.

## Local development

`npm start` opens the app in development mode. Automatic update checks run only in the packaged app.

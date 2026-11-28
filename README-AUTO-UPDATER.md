# MAUNN TRACK CUE — GitHub Auto-Updater

Repository: https://github.com/maunnmusic/MAUNN-TRACK-CUE

The Windows NSIS app is configured to check public GitHub Releases using `electron-updater`. The source, app assets, and release workflow are now committed on `main`.

## First updater-enabled build (one time)

The release tag `v1.0.1` was created before the source and workflow were uploaded, so pushing the files did not start a build. The workflow now also supports a manual run:

1. Open the repository's **Actions** tab.
2. Select **Build and publish MAUNN TRACK CUE (Windows)**.
3. Click **Run workflow**, keep branch **main**, and click **Run workflow** again.
4. Open the run and wait for the Windows job to finish successfully.
5. Open **Releases → v1.0.1** and download `MAUNN-TRACK-CUE-Setup-1.0.1.exe`. The workflow publishes the installer and updater metadata to the matching GitHub release.
6. Install this build once. Existing 1.0.0 installs did not contain the updater and cannot update themselves to the first updater-enabled version.

Do not create tag `v1.0.1` again; it already exists. A manual workflow run builds the current `main` source and uses the app version from `package.json`.

## Future updates

1. Make the app changes and increase `version` in `package.json` (for example, `1.0.1` → `1.0.2`).
2. Commit all changes to `main`.
3. Create and publish a new release tag that matches the package version exactly (for example, `v1.0.2`).
4. The tag starts the Windows workflow automatically. It builds and uploads the installer plus update metadata.
5. Installed copies check for updates on launch. After an update downloads, the app shows **INSTALL & RESTART**.

No GitHub access token is embedded in the app. Public releases are used for update downloads; the workflow uses GitHub Actions' temporary repository token to publish.

## Local development

`npm start` opens the app in development mode. Automatic update checks run only in the packaged app.

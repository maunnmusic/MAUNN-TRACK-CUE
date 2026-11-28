# MAUNN TRACK CUE — GitHub Auto-Updater

Repository: https://github.com/maunnmusic/MAUNN-TRACK-CUE

This project is configured for Windows NSIS auto-updates through public GitHub Releases using `electron-updater`.

## First setup (one time)

1. Upload the contents of this folder to the **root** of `maunnmusic/MAUNN-TRACK-CUE` (not inside an extra nested folder).
2. Commit the files to the default branch.
3. Open **Releases → Draft a new release** in GitHub.
4. Create/select tag **v1.0.1** and publish the release.
5. Publishing the tag starts the Windows GitHub Actions workflow. It builds the installer and attaches the installer, `.blockmap`, and `latest.yml` update metadata to the release.
6. When the workflow finishes successfully, download `MAUNN-TRACK-CUE-Setup-1.0.1.exe` from the release and install it once. This is the updater-enabled bootstrap version.

The previous installed version did not include an updater, so it must be replaced once with this first updater-enabled installer.

## Future updates

1. Edit `package.json` in GitHub and increase `version` (for example `1.0.1` → `1.0.2`).
2. Commit your app changes.
3. Create and publish a release tag that exactly matches the package version (for example **v1.0.2**).
4. GitHub Actions builds and uploads the Windows release automatically.
5. The installed MAUNN TRACK CUE checks for updates on launch. It downloads a new release and then shows **INSTALL & RESTART**.

No GitHub access token is embedded in the app. Public releases are used for update downloads; the workflow uses GitHub's temporary Actions token to publish assets.

## Local development

`npm start` opens the app in development mode. Update checks are only active in the packaged Windows app.

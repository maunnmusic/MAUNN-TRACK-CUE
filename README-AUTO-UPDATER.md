# MAUNN APP SUITE — GitHub Auto-Updater

Repository: https://github.com/maunnmusic/MAUNN-TRACK-CUE

The Windows app now opens at the MAUNN workspace chooser. Select **MAUNN TRACK CUE** or **MAUNN PRODUCTION TOOLS**.

## Included in version 1.0.5

### MAUNN TRACK CUE
The existing music cue and review app remains available from the launch chooser. It retains the SoundCloud cue list, reviewed tracks, Discord import, Twitch chat and its existing themes.

### MAUNN PRODUCTION TOOLS
- **MIDI Generator:** BPM, key, length in bars, genre and optional artist mood reference. Exports an original four-track MIDI file containing chords, bass, melody and drums.
- **WAV / MP3 to MIDI:** Offline pitch detection and MIDI export for a best-effort monophonic lead line. It is not polyphonic stem separation; dense mixes, chords and drums will not be split into separate notes. The first 45 seconds are analysed.
- **FL Studio Shortcuts:** Searchable categories based on Image-Line's published Keyboard & Mouse Shortcuts reference. FL Studio shortcuts are context-dependent and the official page itself notes it is not exhaustive. See the source at https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/basics_shortcuts.htm.

The Production Tools workspace uses its own green, purple and grey theme and the supplied MAUNN PRODUCTION TOOLS logo.

## Publish the Windows installer

1. Open the repository's **Actions** tab.
2. Select **Build and publish MAUNN TRACK CUE (Windows)**.
3. Click **Run workflow**, keep branch **main**, and start it.
4. Wait for the Windows build to complete.
5. GitHub Actions publishes release **v1.0.5**, including `MAUNN-TRACK-CUE-Setup-1.0.5.exe`, `latest.yml` and the blockmap.
6. Existing updater-enabled installs will detect 1.0.5, download it and show **INSTALL & RESTART**.

Older 1.0.0 installs did not include the updater. They must first install the 1.0.1 bootstrap version manually.

## Future updates

1. Make the app changes and increase `version` in `package.json` (for example, `1.0.5` → `1.0.6`).
2. Commit changes to `main`.
3. Publish a matching release tag, or run the workflow manually to build the version in `package.json`.
4. Installed copies check for updates on launch.

No GitHub access token is embedded in the app. The workflow uses GitHub Actions' temporary repository token to publish release assets.

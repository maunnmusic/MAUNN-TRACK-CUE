# MAUNN TRACK CUE 1.3.4

## Villain 4.7.8 theme source integration
- Extract the original IPSFocus Villain 4.7.8 base stylesheet and theme stylesheet directly from the uploaded XML export without rewriting their CSS contents.
- Load the original theme stylesheets before the MAUNN-native forum adaptation layer.
- Retain the native Electron forum markup and existing admin-only security; IPS PHP templates are not executable in MAUNN's Electron workspace.
- Package and validate both exact source CSS files with the Windows build.

## Release
- Version: 1.3.4
- Windows installer: MAUNN-TRACK-CUE-Setup-1.3.4.exe

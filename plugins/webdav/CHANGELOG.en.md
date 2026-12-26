# Changelog

## 1.0.4

- Now available in Traditional Chinese and English. Settings and messages follow your display language.

## 1.0.3

- Some services report 0 bytes for a few seconds right after an upload or rename. Such files used to be deleted as broken. The plugin now checks again every 3 seconds for up to 30 seconds, and only then treats 0 bytes as a failure.

## 1.0.2

- Checks the file size again after renaming. Some services report a successful rename but leave an empty file. It used to count as a new backup, and older good backups could be cleaned up.
- Empty files are no longer listed as backups.

## 1.0.1

- Added an icon. Nothing else changed.

## 1.0.0

- First version: upload, list, download and delete backups.

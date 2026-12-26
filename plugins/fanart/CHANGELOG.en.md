# Changelog

## 1.0.2

- Now available in Traditional Chinese and English. Settings and messages follow your display language.

## 1.0.1

- Added an icon. Nothing else changed.

## 1.0.0

- First version. This used to be built into FYMS. If you had entered a key, the plugin is installed automatically and the key and proxy are moved over from the scraping settings.
- Test connection fetches an image for real, so a wrong key is detected.
- The old values in the scraping settings are kept for 30 days in case you go back to an older image. After 30 days they are deleted the next time the primary node starts, and can’t be restored. Older images then use the defaults. They are not deleted if the plugin isn’t installed properly or its settings or secrets can’t be read.

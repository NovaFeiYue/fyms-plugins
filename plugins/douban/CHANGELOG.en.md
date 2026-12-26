# Changelog

## 1.1.4

- Now available in Traditional Chinese and English. Names, settings and messages follow your display language.

## 1.1.3

- Added an icon. Nothing else changed.

## 1.1.2

- Scraping a single title by hand now gets an overview too. The main API had just been used for the search, so details used to fall back to the web API, which has no overview. The plugin now waits a few seconds and asks the main API, without extra requests.

## 1.1.1

- When several titles are scraped at once, those using the web API also get all countries and the poster. In 1.1.0 a later search overwrote an earlier one.

## 1.1.0

- Includes the countries of production, with all of them listed for co-productions. FYMS needs country filters to show them. Older versions ignore them and keep working.
- When the main API is out of quota and the web API is used for details, posters, genres, countries, ratings, directors and cast are filled in without extra requests. The web API still has no overview.
- When the original title is in Traditional Chinese, the two names are no longer joined together in web API results.

## 1.0.2

- When the main API is out of quota and the web API is used, the plugin says that aliases are missing. FYMS checks again later instead of asking you to confirm right away.

## 1.0.1

- When Douban lists only a year and country, “2024(mainland China)” is no longer taken as a release date.

## 1.0.0

- First version. This used to be built into FYMS. The cookie, User-Agent, request methods, client API secrets and proxy are moved over from the scraping settings automatically.
- How long to pause after Douban refuses is remembered after a restart.
- Detects when search suggestions are silently limited, and no longer treats those titles as not found.
- When a page asks for verification, search suggestions are no longer paused along with it.
- When every method is paused, getting details reports an error and tries again later instead of saying the title doesn’t exist.
- The old values in the scraping settings are kept for 30 days in case you go back to an older image. After 30 days they are deleted the next time the primary node starts, and can’t be restored. Older images then use the defaults. They are not deleted if the plugin isn’t installed properly or its settings or secrets can’t be read.

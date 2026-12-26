# Bangumi

Gets Chinese titles, overviews, ratings, tags and posters from [Bangumi](https://bgm.tv) when scraping anime. It installs with FYMS and needs no account.

## Where to set it up

- Whether it is used and in what order: Metadata → Scraping settings.
- User-Agent and proxy: on this page.

## How it works

- Used only for anime series. By default it comes after TMDB and before Douban.
- Once a title is identified, FYMS checks TMDB again with the Chinese title. If that matches, TMDB takes over and episode details can be fetched too.
- One request per search and one per set of details.
- Bangumi can be slow. Details for a less popular anime may take tens of seconds. If it doesn’t answer in time, FYMS tries again in a few minutes and doesn’t record the title as not found.
- At most one request every 0.5 seconds on average.

## If you turn it off

- Disabled or uninstalled on the Plugins page: scraping works as if this source didn’t exist.
- If the plugin itself fails: titles that need it wait and continue when it recovers. They are not recorded as not found.

## Sites it connects to

Only `api.bgm.tv`. It sends titles and Bangumi IDs, never file paths or user information.

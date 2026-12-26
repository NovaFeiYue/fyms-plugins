# Douban

Gets Chinese titles, aliases, overviews, countries, genres, ratings, cast and posters from [Douban](https://movie.douban.com) when scraping. It installs with FYMS and needs no account.

## Where to set it up

- Whether it is used and in what order: Metadata → Scraping settings.
- Cookie, request methods and proxy: on this page.

## How it works

- Once a title is identified, FYMS checks TMDB again with the original title. If that matches, TMDB takes over and episode details can be fetched for TV shows.
- Douban is strict. After about 20 requests in a row it refuses, and takes more than ten minutes to recover. So the mobile web API is used only once every 30 seconds on average.
- When that quota is used up, the plugin switches to search suggestions instead of waiting. If only a few seconds are missing when getting details, it waits. Suggestions find less, so titles that weren’t identified are tried again later with the mobile web API.
- Details fetched this way have no overview. The web API doesn’t provide one, and the page itself asks for verification, which the plugin doesn’t bypass. If the title matches on TMDB, the TMDB overview is used.
- When search suggestions are limited they just return an empty list. After five empty lists in a row, the plugin checks with a title that certainly exists. If requests are limited, it pauses this method and doesn’t treat those titles as not found.
- If Douban refuses one method, only that one is paused, starting at 10 minutes and doubling up to 1 hour. This is remembered after a restart.
- When only filling in details for another source, it uses search suggestions and leaves the identification quota alone.

## If you turn it off

- Disabled or uninstalled on the Plugins page: scraping works as if this source didn’t exist.
- If the plugin itself fails: titles that need it wait and continue when it recovers. They are not recorded as not found.

## Sites it connects to

`m.douban.com` and `movie.douban.com`, plus `sec.douban.com` when verification is requested. `frodo.douban.com` is used only if you enter the client API ID and secret. It sends titles, Douban IDs and the cookie you entered, never file paths or user information.

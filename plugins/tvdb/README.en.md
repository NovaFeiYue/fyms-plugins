# TVDB

Gets details, posters, backdrops and season posters from [TheTVDB](https://thetvdb.com) when scraping TV shows. Enter your own API key first.

## Where to set it up

- Key, PIN and proxy: on this page. After filling them in, select Test connection to sign in once for real.
- Whether it is used and in what order: Metadata → Scraping settings.

## How it works

- Used only for TV shows. By default it comes after TMDB and Douban.
- If the TMDB or IMDb ID is already known, it is converted to a TVDB ID without another search.
- At most one request every 0.1 seconds on average.

## If you turn it off

- Disabled, uninstalled or with the key cleared: scraping works as if this source didn’t exist.
- If the plugin itself fails: titles that need it wait and continue when it recovers. They are not recorded as not found.

## Sites it connects to

Only `api4.thetvdb.com`. It sends your key, titles and IDs, never file paths or user information.

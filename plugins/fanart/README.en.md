# Fanart

Adds posters, backdrops and season posters from [Fanart.tv](https://fanart.tv). It only provides images and isn’t used to identify titles. Enter your own API key first.

## Where to set it up

- Key and proxy: on this page. After filling them in, select Test connection to fetch an image for real.
- Whether it is used and whose images come first: Metadata → Scraping settings.

## How it works

- Movies are looked up by TMDB ID and TV shows by TVDB ID. Titles without one have no images here.
- At most one request every 0.2 seconds on average.

## If you turn it off

If it is disabled, uninstalled or the key is cleared, only images from other sources are used. Identification isn’t affected.

## Sites it connects to

Only `webservice.fanart.tv`. It sends your key and IDs, never titles, file paths or user information.

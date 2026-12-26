# Danmaku (dandanplay API)

Finds danmaku automatically during playback. If nothing is found or it’s the wrong title, you can choose by hand in the player.

## Two kinds of sources

| Source | What to enter |
| --- | --- |
| dandanplay (official) | App ID and app secret. Register at [dev.dandanplay.com](https://dev.dandanplay.com), create an app and wait for approval |
| Compatible server | Server URL, for example your own [danmu_api](https://github.com/huangxd-/danmu_api) or [misaka_danmu_server](https://github.com/l429609201/misaka_danmu_server) |

You can set up both. They are asked in the order you added them. There is no default source, so nothing is looked up until you fill one in.

## Terms of use

- Data from the official source comes from the **dandanplay Open Danmaku Network** ([www.dandanplay.com](https://www.dandanplay.com)). This plugin isn’t made by dandanplay.
- **Commercial use of the official source without permission from dandanplay is prohibited**, including services that charge users. Danmaku can’t be a paid feature either. Contact dandanplay for permission first.
- The official source has daily and monthly quotas and pauses for a while when they run out. Each FYMS uses its own app ID. Don’t share yours.
- Compatible servers may take danmaku from other video sites. Whether that’s acceptable is up to you.
- If a compatible server in turn uses dandanplay (such as the `dandan` source in danmu_api), the limits above apply too. Turn that source off for commercial use.
- Danmaku is only fetched when someone opens the player, never in bulk.

## How titles are matched

- By title, season and episode number. Danmaku is used automatically only if the title and season match and exactly one episode has that number.
- dandanplay treats each season as a separate title. From season 2 on, a match is made only if the name shows it’s the same season.
- Titles with the same name are told apart by year. A difference of two years or more counts as another title.
- If a compatible server lists the same episode from several platforms, they become one entry and are tried in turn until one has danmaku.
- When unsure, nothing is shown rather than something wrong. An administrator can choose by hand under Playback settings → Danmaku. One choice applies to the whole season.
- Specials and extras are numbered differently everywhere, so they can only be chosen by hand.

## Sites it connects to

- Official source: `api.dandanplay.net` and its subdomains. When getting danmaku, dandanplay redirects to its own accelerated addresses.
- Compatible server: only the URL you enter. For local addresses, turn on Allow local network access first.

Titles, season and episode numbers and TMDB IDs are sent to the source you choose. File names, file paths and user information are never sent.

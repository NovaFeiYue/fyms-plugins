# Navidrome (Subsonic)

Adds your own music server to Music in FYMS, next to local songs and other sources. Works with Navidrome, Gonic, Airsonic and other servers that have a Subsonic or OpenSubsonic API.

FYMS needs plugin API 1.3 or later. If the plugin won’t install, update FYMS first.

## How to use it

1. Enter the server URL, the one you normally open in your browser, such as `http://192.168.1.10:4533`.
2. Enter a username and password, or an API key, and save. In Navidrome, create the key per player under Players in its own settings.
3. If the address is on your local network, turn on Allow local network access under Permissions.
4. Select Test connection, then look under Music.

If you have several servers, add one profile for each and give it a name. Each one appears separately in Music and doesn’t affect the others.

**To switch to a different server, add a new profile. Don’t change the URL of the existing one.** Favorites and playlists are stored per profile and won’t match on another server. If the same server just has a new address, you can change it.

## What it can do

- Search songs, albums, artists and playlists.
- Browse albums by recently added, recently played, most played, random, favorites, rating and genre, and all artists and playlists.
- Plain and synced lyrics. Newer versions of Navidrome (tested with 0.66) also provide word-by-word lyrics, translations and romanization if your lyrics files contain them.
- Original file, 320k, 192k and 96k. The server converts the lower ones. Under Advanced you can switch to Opus or turn this off.
- Similar songs. If the server has no recommendation service, songs of the same genre or by the same artist are used.

Favorites, playlists and play counts you create in FYMS stay in FYMS and aren’t written back to the server. Songs marked as favorites on the server are under Songs → Favorites.

## Who can see it

At first only administrators can use it. After you turn on Show to viewers, everyone can see everything the user you entered can see, including favorites, playlists and recently played. If you don’t want to share those, create a separate user for FYMS on the music server.

## How the password is stored

- The password and API key are stored encrypted in FYMS and only sent to the server you enter.
- The plugin normally signs in with a token derived from the password instead of sending the password itself. Some servers don’t accept tokens, and only then is the password sent. Use an `https` address over the internet.

## If something won’t play

- **Local network access was blocked**: turn on Allow local network access under Permissions.
- **The original plays but lower quality doesn’t**: the server has no converter installed. Under Advanced, choose the original file.
- **The username and password are right but sign-in fails**: some servers have password sign-in turned off. Use an API key.

## Sites it connects to

Only the server URL you enter. It sends search terms, song IDs and sign-in details, never file paths or FYMS user information.

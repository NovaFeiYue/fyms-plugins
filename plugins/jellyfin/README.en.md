# Jellyfin and Emby

Connects your own music library to FYMS. Search songs, albums, artists and playlists, see covers and lyrics, and play the original audio. Add one profile per server.

Tested with Jellyfin 12.4.0. Emby has only been checked with a simulated server, not a real one.

1. Create an API key in the server’s dashboard and note the username you want to use. An existing personal access token also works.
2. On the plugin’s page in FYMS, enter the server URL, key and username. Leave the username empty with a personal token. If the address is at home or on your local network, turn on Allow local network access. Keep the subpath if you use a reverse proxy. Some versions of Emby need `/emby` at the end.
3. Select Test connection and check that songs are visible, then decide on the music admin page whether viewers can use it.

## What is shared

All viewers use this one profile. First make sure this user’s music and playlists may be shared. An API key may carry administrator rights, so keep it safe and prefer a personal token with a suitable scope. The plugin only reads details and audio. It never changes playlists or play history on the server.

## Playback and lyrics

Original files are read and converted by FYMS when needed. FYMS fetches covers and audio for you. Lyrics come from the server’s lyrics API first, then from the song details and Emby’s lyrics subtitle streams. Some server versions provide no lyrics, and the lyrics page stays empty.

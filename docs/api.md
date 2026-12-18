# API Reference

This document provides detailed information about the Jellyfin CLI commands and their options.

## Related Documentation

| Document | Description |
|----------|-------------|
| [README.md](README.md) | Documentation index and quick start |
| [toon-format.md](toon-format.md) | Output format specification |
| [agent-integration.md](agent-integration.md) | LLM/agent integration guide |
| [security.md](security.md) | Security best practices |
| [troubleshooting.md](troubleshooting.md) | Common issues and solutions |

## Global Options

| Option | Description |
|--------|-------------|
| `-f, --format <format>` | Output format (toon, json, table, raw, yaml, markdown) |
| `-s, --server <name>` | Server name from config |
| `-V, --version` | Show version number |
| `--explain` | Print resolved request metadata to stderr |
| `--read-only` | Block mutating commands |
| `-h, --help` | Show help |

## Authentication

The CLI sends API keys and session tokens in the `Authorization: MediaBrowser`
header with client and device metadata. Local OpenAPI probes can use a configured
API key or obtain a session token when a protected endpoint challenges the probe.
File and download URL printers use `ApiKey` in the query string. Both transports
work with legacy authorization disabled in Jellyfin 10.11.11 and 12.4.0.
[10.11.11 authorization parser](https://github.com/jellyfin/jellyfin/blob/v10.11.11/Jellyfin.Server.Implementations/Security/AuthorizationContext.cs#L84-L111)
· [12.4.0 authorization parser](https://github.com/jellyfin/jellyfin/blob/v12.4/Jellyfin.Server.Implementations/Security/AuthorizationContext.cs#L84-L111)

## Output Types

Every command outputs structured data with a `type` field. Use `jf schema <type>` to get the JSON schema for any output type.

Common output types:
- `message` - Success/error messages
- `error` - Error responses
- `items` - List of media items
- `item` - Single item details
- `users` - List of users
- `user` - Single user details
- `sessions` - Active sessions
- `libraries` - Media libraries
- `tasks` - Scheduled tasks

## setup

Interactive setup wizard for configuring the CLI.

Ctrl+C, stdin EOF (Ctrl+D on an empty line), or a terminal hangup at any setup
prompt exits with status 130. Setup reports `Setup cancelled.` in the selected
output format if stderr is still available. Setup sends requests and saves settings
after all prompts complete.

### setup

Configure the CLI with server URL and credentials.

```bash
jf setup [options]
```

| Option | Description |
|--------|-------------|
| `--server <url>` | Jellyfin server URL |
| `--api-key <key>` | API key |
| `--username <username>` | Username |
| `--password <password>` | Password |
| `--name <name>` | Server name for this config |
| `--default` | Set as default server |
| `--non-interactive` | Do not prompt for missing values |
| `--timeout <ms>` | Persist request timeout |
| `-o, --output-format <format>` | Persist default output format |

Password setup sends one `POST /Users/AuthenticateByName` with Jellyfin's
`MediaBrowser` client-identification header. The setup client then uses the
returned token in the `Authorization` header for user lookup. The saved
profile contains the configured credentials and resolved user ID. The session
token stays in memory. For CI and other ephemeral automation, prefer
`JELLYFIN_USERNAME` and `JELLYFIN_PASSWORD`. Avoid putting passwords on command
lines or in tracked files. API keys remain the recommended non-interactive
credential.

### setup wizard

Explicit alias of `setup` that runs the same setup flow and options.

```bash
jf setup wizard [options]
```

### setup status

Check current setup status.

```bash
jf setup status
```

Output type: `setup_status`

### setup validate

Validate setup readiness (local config + read-only live checks for connectivity/auth/OpenAPI and
optional formatter validation).

```bash
jf setup validate [--name <name>] [--require-all] [--validate-formats] [--format <format>]
```

Output type: `setup_validate`

### setup env

Export environment variables from current configuration.

```bash
jf setup env
```

```bash
# POSIX shell exports (masked secrets by default)
jf setup env --shell

# Structured output for agents/pipelines
jf setup env --format json

# Include raw secret values when needed for local automation
jf setup env --show-secrets

# Write rendered env output to a file (mode 0600)
jf setup env --write-file ./.jellyfin.env --format json
```

### setup startup

Inspect Jellyfin startup wizard state using read-only startup endpoints.

```bash
jf setup startup [--name <name>] [--format <format>]
```

Output type: `setup_startup`

### setup configuration

Alias of `setup startup` for endpoint-aligned startup diagnostics.

```bash
jf setup configuration [--name <name>] [--format <format>]
```

Output type: `setup_startup`

### setup update-configuration

Update startup wizard configuration (`POST /Startup/Configuration`).

```bash
jf setup update-configuration [--name <name>] [--ui-culture <culture>] [--metadata-country-code <code>] [--preferred-metadata-language <language>] [--format <format>]
```

Output type: `setup_startup_configuration_updated`

## config

Manage CLI configuration. With username and password authentication, `jf config doctor` uses one
login for its credential check and any authenticated requests to the configured OpenAPI endpoint.
Requests for the official fallback document carry no Jellyfin credentials.

### config set

Set configuration values.

```bash
jf config set [options]
```

| Option | Description |
|--------|-------------|
| `-s, --server <url>` | Jellyfin server URL |
| `-k, --api-key <key>` | API key |
| `-u, --username <username>` | Username |
| `-p, --password <password>` | Password |
| `--user-id <id>` | User ID |
| `-o, --output-format <format>` | Default output format (toon, json, table, raw, yaml, markdown) |
| `--timeout <ms>` | Request timeout |
| `--name <name>` | Server name |
| `--default` | Set as default server |

### config get

Display current configuration.

```bash
jf config get [--name <name>]
```

### config path

Show configuration file path.

```bash
jf config path
```

### config list

List all configured servers.

```bash
jf config list
```

### config use

Switch to a named server configuration.

```bash
jf config use <name> [-f format]
```

### config delete

Delete a server configuration.

```bash
jf config delete <name> --force [-f format]
```

### config reset

Reset all configuration (clear settings file).

```bash
jf config reset --force [-f format]
```

### config test

Query public system information for the configured Jellyfin server.

```bash
jf config test [--name <name>] [-s <name>] [-f <format>]
```

| Option | Description |
|--------|-------------|
| `-s, --server <name>` | Select a configured server by name |
| `-f, --format <format>` | Output format for this invocation |
| `--name <name>` | Select a configured server by name, taking precedence over `--server` |

Configure the URL, credentials, timeout, and persistent defaults with `jf config set`.

## system

System administration commands.

### system info

Get system information.

```bash
jf system info [-f format]
```

Output type: `system_info`

### system health

Check server health.

```bash
jf system health [-f format]
```

### system restart

Restart the Jellyfin server.

```bash
jf system restart --force [-f format]
```

### system shutdown

Shutdown the Jellyfin server.

```bash
jf system shutdown --force [-f format]
```

### system activity

Get activity log.

```bash
jf system activity [options]
```

| Option | Description |
|--------|-------------|
| `--limit <number>` | Number of entries (default: 50) |
| `--start <number>` | Start index (default: 0) |
| `--min-date <date>` | Minimum date (ISO format) |
| `--max-date <date>` | Maximum date (Jellyfin 12+) |
| `--has-user` | Only show entries with user ID |
| `--name <value>` | Filter by activity name (Jellyfin 12+) |
| `--overview <value>` | Filter by overview text (Jellyfin 12+) |
| `--short-overview <value>` | Filter by short overview (Jellyfin 12+) |
| `--type <value>` | Filter by activity type (Jellyfin 12+) |
| `--item <id>` | Filter by item ID (Jellyfin 12+) |
| `--username <value>` | Filter by username (Jellyfin 12+) |
| `--severity <level>` | Filter by log severity (Jellyfin 12+) |
| `--sort <fields>` | ActivityLogSortBy fields, comma-separated (Jellyfin 12+) |
| `--order <directions>` | `Ascending` or `Descending`, comma-separated (Jellyfin 12+) |

Output type: `activity_log`

Accepted activity sort fields are `Name`, `Overiew`, `ShortOverview`, `Type`, `DateCreated`,
`Username`, and `LogSeverity`. `Overiew` preserves the spelling in Jellyfin 12's published wire
contract.

### system time

Get the server's current UTC time (useful for time synchronization).

```bash
jf system time [-f format]
```

Output type: `server_time`

### system config

Get the complete server configuration.

```bash
jf system config [-f format]
```

Output type: `server_config`

### system config-section

Get a named server configuration section.

```bash
jf system config-section <key> [-f format]
```

Output type: `config_section`

### system bitrate-test

Test server-to-client bitrate by downloading a payload and measuring throughput.

```bash
jf system bitrate-test [--size <bytes>]
```

| Option | Description | Default |
|--------|-------------|---------|
| `--size <bytes>` | Test payload size in bytes | `1000000` |

Output type: `bitrate_test`

Fields: `size_bytes`, `elapsed_ms`, `bitrate_bps`, `bitrate_mbps`

## users

User management commands.

### users list

List all users.

```bash
jf users list [-f format]
```

Output type: `users`

### users get

Get user by ID.

```bash
jf users get <userId> [-f format]
```

Output type: `user`

### users me

Get current user info.

```bash
jf users me [-f format]
```

Output type: `user`

### users by-name

Get user by username.

```bash
jf users by-name <username> [-f format]
```

Output type: `user`

### users views

Get the library views for the current (or specified) user.

```bash
jf users views [--user <userId>] [-f format]
```

Output type: `user_views`

### users display-prefs

Get display preferences by preference ID.

```bash
jf users display-prefs <prefsId> [--user <userId>] [-f format]
```

Common preference IDs: `usersettings`, `movies`, `tvshows`

Output type: `display_prefs`

## items

Item commands.

### items list

List items.

```bash
jf items list [options]
```

| Option | Description |
|--------|-------------|
| `--parent <id>` | Parent ID |
| `--types <types>` | Item types (comma-separated) |
| `--genres <genres>` | Genres (comma-separated) |
| `--years <years>` | Years (comma-separated) |
| `--audio-languages <codes>` | Audio languages (comma-separated; Jellyfin 12+) |
| `--subtitle-languages <codes>` | Subtitle languages (comma-separated; Jellyfin 12+) |
| `--search <term>` | Search term |
| `--limit <number>` | Limit (default: 50) |
| `--offset <number>` | Offset (default: 0) |
| `--sort <field>` | Sort field |
| `--order <direction>` | Sort order |
| `--recursive` | Recursive search |
| `--favorites` | Show only favorites |
| `--played` | Show only played items |
| `--unplayed` | Show only unplayed items |

Output type: `items`

### items get

Get item by ID.

```bash
jf items get <itemId> [-f format]
```

Output type: `item`

All dedicated item reads use the canonical user-as-query routes published by both Jellyfin
10.11.11 and 12.0. This avoids legacy `/Users/{userId}/Items...` aliases removed in Jellyfin 12.

### items collections

List the collections that contain an item. This endpoint is available in Jellyfin 12 and later.

```bash
jf items collections <itemId> [--user <id>] [--limit <number>] [--offset <number>] [--fields <fields>]
```

Output type: `query_result`

### items latest

Get latest items.

```bash
jf items latest [--parent <id>] [--limit <number>]
```

Output type: `items`

### items resume

Get resume items.

```bash
jf items resume [--parent <id>] [--limit <number>]
```

Output type: `items`

### items search

Search for items.

```bash
jf items search <term> [options]
```

| Option | Description |
|--------|-------------|
| `--limit <number>` | Limit (default: 20) |
| `--types <types>` | Item types (comma-separated) |

Output type: `search_result`

### items similar

Get similar items.

```bash
jf items similar <itemId> [--limit <number>]
```

Output type: `items`

### items intros

Get intro videos for an item.

```bash
jf items intros <itemId>
```

Output type: `items`

### items chapters

Get chapters for an item.

```bash
jf items chapters <itemId>
```

Output type: `chapters`

### items special-features

Get special features for an item.

```bash
jf items special-features <itemId>
```

Output type: `items`

### items trailers

Get local trailers for an item.

```bash
jf items trailers <itemId>
```

Output type: `items`

### items ancestors

Get parent items (ancestors) for an item.

```bash
jf items ancestors <itemId>
```

Output type: `items`

### items parts

Get additional parts for a video.

```bash
jf items parts <itemId>
```

Output type: `items`

### items playback-info

Get playback information for an item.

```bash
jf items playback-info <itemId>
```

Output type: `playback_info`

### items stream-url

Print the video stream URL from configuration. `--max-bitrate` sets `videoBitRate`.

```bash
jf items stream-url <itemId> [options]
```

| Option | Description |
|--------|-------------|
| `--media-source <id>` | Media source ID |
| `--audio-stream <index>` | Audio stream index |
| `--subtitle-stream <index>` | Subtitle stream index |
| `--max-bitrate <bps>` | Max streaming bitrate |

Output type: `stream_url`

### items audio-url

Print the audio stream URL from configuration. `--max-bitrate` sets `audioBitRate`.

```bash
jf items audio-url <itemId> [options]
```

| Option | Description |
|--------|-------------|
| `--media-source <id>` | Media source ID |
| `--audio-stream <index>` | Audio stream index |
| `--max-bitrate <bps>` | Max streaming bitrate |

Output type: `audio_url`

### items image-url

Print an item image URL from configuration.

```bash
jf items image-url <itemId> [options]
```

| Option | Description |
|--------|-------------|
| `--max-width <pixels>` | Max width |
| `--max-height <pixels>` | Max height |

Output type: `image_url`

### items subtitle-url

Print a subtitle URL from configuration. The route and the `index` query parameter carry the subtitle stream index.

```bash
jf items subtitle-url <itemId> <mediaSourceId> <streamIndex> [--format-type <format>]
```

| Option | Description |
|--------|-------------|
| `--format-type <format>` | Subtitle format (srt, vtt, ass) |

Output type: `subtitle_url`

### items refresh

Refresh item metadata.

```bash
jf items refresh <itemId> [options]
```

| Option | Description |
|--------|-------------|
| `--recursive` | Refresh recursively |
| `--replace-metadata` | Replace all metadata |
| `--replace-images` | Replace all images |

Output type: `message`

### items delete

Delete an item.

```bash
jf items delete <itemId> --force
```

Output type: `message`

### items update

Update item metadata.

```bash
jf items update <itemId> [options]
```

| Option | Description |
|--------|-------------|
| `--name <name>` | Item name |
| `--overview <text>` | Item overview/description |
| `--genres <genres>` | Genres (comma-separated) |
| `--tags <tags>` | Tags (comma-separated) |
| `--studios <studios>` | Studios (comma-separated) |
| `--year <year>` | Production year |
| `--rating <rating>` | Official rating (e.g., PG, R) |
| `--community-rating <rating>` | Community rating (0-10) |
| `--premiere-date <date>` | Premiere date (YYYY-MM-DD) |
| `--sort-name <name>` | Sort name |
| `--trailer-url <url>` | Trailer URL |

Output type: `message`

### items filters

Get available query filters for a library.

```bash
jf items filters [options]
```

| Option | Description |
|--------|-------------|
| `--parent <id>` | Parent ID (library) |
| `--types <types>` | Item types (comma-separated) |

Output type: `filters`

### items filters2

Get advanced query filters (Filters2 endpoint — includes richer metadata).

```bash
jf items filters2 [options]
```

| Option | Description |
|--------|-------------|
| `--parent <id>` | Parent ID (library) |
| `--types <types>` | Item types (comma-separated) |

Output type: `filters`

### items identify

Search remote metadata providers for matches for an item. Read-only — does not modify any data.

```bash
jf items identify <itemId> [options]
```

| Option | Description |
|--------|-------------|
| `--type <type>` | Item type override (Movie, Series, MusicAlbum, MusicArtist, Person, Trailer) |
| `--name <name>` | Name override for search |
| `--year <year>` | Production year override |
| `--provider <name>` | Specific metadata provider |

Each match includes a `result` field containing the complete Jellyfin
`RemoteSearchResult` in JSON and TOON output. Select this field to apply the
match.

Output type: `identify_results`

### items apply-match

Apply a remote metadata search result to an item.

```bash
jf items apply-match <itemId> --body-json <json> [--replace-images]
```

| Option | Description |
|--------|-------------|
| `--body-json <json>` | Required. The `result` object from one identify match, as JSON |
| `--replace-images` | Explicitly request replacing all images. Omit to use the server default |

Choose the match you want from the `identify` output. This example applies the
first match:

```bash
jf items identify "$itemId" --format json > matches.json &&
jq -e '.[0].result' matches.json > match.json &&
jf items apply-match "$itemId" --body-json "$(cat match.json)"
```

Jellyfin reads the provider name and provider IDs from the selected result.
The provider can be selected during `identify` with `--provider <name>`.

Output type: `message`

## sessions

Session and playback commands.

### sessions list

List all active sessions.

```bash
jf sessions list [-f format]
```

Output type: `sessions`

The requested global or command-local format is honored. JSON, YAML, table, raw, and Markdown
retain the Jellyfin session fields and add `isPlaying`, derived from the presence of
`NowPlayingItem`. Toon emits the equivalent compact `is_playing` field plus current item and
play-state details. Both flag positions are supported:

```bash
jf --format json sessions list
jf sessions list --format json
```

### sessions get

Get session by ID.

```bash
jf sessions get <sessionId> [-f format]
```

Output type: `session`

### sessions play

Send play command to session.

```bash
jf sessions play <sessionId> <itemIds...> [options]
```

| Option | Description |
|--------|-------------|
| `--next` | Add to play next |
| `--last` | Add to play last |
| `--shuffle` | Shuffle and play |
| `--position <ticks>` | Start position in ticks |

### sessions pause

Pause playback.

```bash
jf sessions pause <sessionId>
```

### sessions unpause

Resume playback.

```bash
jf sessions unpause <sessionId>
```

### sessions stop

Stop playback.

```bash
jf sessions stop <sessionId>
```

### sessions next

Skip to next track.

```bash
jf sessions next <sessionId>
```

### sessions previous

Go to previous track.

```bash
jf sessions previous <sessionId>
```

### sessions seek

Seek to position.

```bash
jf sessions seek <sessionId> <ticks>
```

### sessions mute

Mute audio.

```bash
jf sessions mute <sessionId>
```

### sessions unmute

Unmute audio.

```bash
jf sessions unmute <sessionId>
```

### sessions volume

Set volume level.

```bash
jf sessions volume <sessionId> <level>
```

### sessions message

Send a MessageCommand JSON body to a session. The optional timeout controls when the client dismisses the message.

```bash
jf sessions message <sessionId> --header <text> --text <text> [--timeout <ms>]
```

Output type: `message`

### sessions logout

Log out the current API session.

```bash
jf sessions logout
```

### sessions report-capabilities

Report this client's playback capabilities to the server.

```bash
jf sessions report-capabilities [--media-types <types>] [--commands <cmds>] [--media-control]
```

| Option | Description | Default |
|--------|-------------|---------|
| `--media-types <types>` | Playable media types (comma-separated) | `Video,Audio` |
| `--commands <cmds>` | Supported commands (comma-separated) | None |
| `--media-control` | Flag as supporting media control | `false` |

### sessions report-full-capabilities

Report full session capabilities using the Capabilities/Full endpoint (includes sync and content uploading flags).

```bash
jf sessions report-full-capabilities [--media-types <types>] [--commands <cmds>] [--media-control] [--content-uploading] [--sync]
```

| Option | Description | Default |
|--------|-------------|---------|
| `--media-types <types>` | Playable media types (comma-separated) | `Video,Audio` |
| `--commands <cmds>` | Supported commands (comma-separated) | None |
| `--media-control` | Supports media control | `false` |
| `--content-uploading` | Supports content uploading | `false` |
| `--sync` | Supports sync | `false` |

## library

Library commands.

### library list

List all libraries.

```bash
jf library list [-f format]
```

Output type: `libraries`

### library refresh

Refresh all libraries.

```bash
jf library refresh [options]
```

| Option | Description |
|--------|-------------|
| `--recursive` | Refresh recursively |
| `--replace-metadata` | Replace all metadata |
| `--replace-images` | Replace all images |

### library genres

List all genres.

```bash
jf library genres [--parent <id>]
```

Output type: `items`

### library studios

List all studios.

```bash
jf library studios [--parent <id>]
```

Output type: `items`

### library persons

List all persons.

```bash
jf library persons [--parent <id>] [--limit <number>]
```

Output type: `items`

### library artists

List all artists.

```bash
jf library artists [--parent <id>] [--limit <number>]
```

Output type: `items`

### library album-artists

List all album artists.

```bash
jf library album-artists [--parent <id>] [--limit <number>]
```

Output type: `items`

### library get-genre

Get a genre by exact name.

```bash
jf library get-genre <name>
```

Output type: `item`

### library get-person

Get a person (actor, director, etc.) by exact name.

```bash
jf library get-person <name>
```

Output type: `item`

### library get-studio

Get a studio by exact name.

```bash
jf library get-studio <name>
```

Output type: `item`

### library virtual-folders

List all virtual folders (library sources) with their configured media paths.

```bash
jf library virtual-folders [-f format]
```

Output type: `virtual_folders`

### library add-folder

Add a new virtual folder (library source).

```bash
jf library add-folder [options]
```

| Option | Description |
|--------|-------------|
| `--name <name>` | Folder name (required) |
| `--type <type>` | Collection type (movies, tvshows, music, books, mixed) |
| `--paths <paths>` | Comma-separated media paths |
| `--refresh` | Refresh library after adding |

Output type: `message`

### library remove-folder

Remove a virtual folder.

```bash
jf library remove-folder <name> --force [--refresh] [-f format]
```

Output type: `message`

### library rename-folder

Rename a virtual folder.

```bash
jf library rename-folder <name> <newName> [--refresh] [-f format]
```

Output type: `message`

### library add-path

Add a media path to a virtual folder using a filesystem path visible to the Jellyfin server.

```bash
jf library add-path <folderName> <path> [--refresh] [-f format]
```

Output type: `message`

### library remove-path

Remove a media path from a virtual folder.

```bash
jf library remove-path <folderName> <path> [--refresh] [-f format]
```

Output type: `message`

## userdata

User data commands.

### userdata favorite

Mark item as favorite.

```bash
jf userdata favorite <itemId> [--user <userId>]
```

### userdata unfavorite

Remove item from favorites.

```bash
jf userdata unfavorite <itemId> [--user <userId>]
```

### userdata played

Mark item as played.

```bash
jf userdata played <itemId> [--user <userId>] [--date <date>]
```

### userdata unplayed

Mark item as unplayed.

```bash
jf userdata unplayed <itemId> [--user <userId>]
```

### userdata like

Like an item.

```bash
jf userdata like <itemId> [--user <userId>]
```

### userdata dislike

Dislike an item.

```bash
jf userdata dislike <itemId> [--user <userId>]
```

### userdata unrate

Remove rating from item.

```bash
jf userdata unrate <itemId> [--user <userId>]
```

### userdata played-items

List items marked as played by the current user.

```bash
jf userdata played-items [--limit <number>] [--types <types>] [--recursive]
```

| Option | Description | Default |
|--------|-------------|---------|
| `--limit <number>` | Maximum items to return | `20` |
| `--types <types>` | Item types filter (comma-separated) | All types |
| `--recursive` | Recursive search | `true` |

Output type: `items` (sorted by `DatePlayed` descending)

## favorites

Favorites commands.

### favorites list

List favorite items.

```bash
jf favorites list [options]
```

| Option | Description |
|--------|-------------|
| `--types <types>` | Item types (comma-separated) |
| `--limit <number>` | Limit (default: 50) |
| `--offset <number>` | Offset (default: 0) |

Output type: `items`

### favorites add

Add item to favorites.

```bash
jf favorites add <itemId> [--user <userId>]
```

### favorites remove

Remove item from favorites.

```bash
jf favorites remove <itemId> [--user <userId>]
```

## collections

Collection commands.

### collections list

List all collections (box sets).

```bash
jf collections list [--limit <number>]
```

Output type: `items`

### collections get

Get collection details.

```bash
jf collections get <collectionId>
```

Output type: `item`

### collections items

List items in a collection.

```bash
jf collections items <collectionId> [--limit <number>]
```

Output type: `items`

## tasks

Scheduled task commands.

### tasks list

List all scheduled tasks.

```bash
jf tasks list [--hidden]
```

Output type: `tasks`

### tasks get

Get task by ID.

```bash
jf tasks get <taskId>
```

Output type: `task`

### tasks run

Start a scheduled task.

```bash
jf tasks run <taskId>
```

### tasks running

Alias of `tasks run`.

```bash
jf tasks running <taskId>
```

### tasks stop

Stop a running task.

```bash
jf tasks stop <taskId>
```

## playlists

Playlist commands.

### playlists create

Create a new playlist.

```bash
jf playlists create <name> [--items <ids>] [--media-type <type>]
```

### playlists add

Add items to a playlist.

```bash
jf playlists add <playlistId> <itemIds...> [--position <index>]
```

### playlists remove

Remove items from a playlist.

```bash
jf playlists remove <playlistId> <entryIds...>
```

### playlists items

List items in a playlist.

```bash
jf playlists items <playlistId> [--limit <number>] [--offset <number>]
```

Output type: `items`

## livetv

Live TV commands.

### livetv info

Get Live TV info.

```bash
jf livetv info [-f format]
```

Output type: `live_tv_info`

### livetv channels

List Live TV channels.

```bash
jf livetv channels [--limit <number>] [--offset <number>]
```

Output type: `items`

### livetv channel

Get a Live TV channel by ID.

```bash
jf livetv channel <channelId>
```

Output type: `item`

### livetv programs

List Live TV programs.

```bash
jf livetv programs [options]
```

| Option | Description |
|--------|-------------|
| `--channel <id>` | Channel ID |
| `--limit <number>` | Limit |
| `--offset <number>` | Offset |
| `--min-date <date>` | Minimum start date |
| `--max-date <date>` | Maximum start date |
| `--aired` | Only show programs that have aired |

Output type: `items`

### livetv program

Get a Live TV program by ID.

```bash
jf livetv program <programId>
```

Output type: `item`

### livetv recordings

List Live TV recordings.

```bash
jf livetv recordings [--limit <number>] [--offset <number>]
```

Output type: `items`

### livetv timers

List Live TV timers.

```bash
jf livetv timers [--channel <id>]
```

Output type: `items`

### livetv timer

Get Live TV timer by ID.

```bash
jf livetv timer <timerId>
```

Output type: `item`

### livetv schedules-direct-countries

List Schedules Direct countries and postal code patterns.

```bash
jf livetv schedules-direct-countries
```

Output type: `schedules_direct_countries`

## discover

Discovery commands.

### discover recommendations

Get recommendations.

```bash
jf discover recommendations [--categories <number>] [--items <number>]
```

Output type: `recommendations`

### discover mix

Get instant mix for an item.

```bash
jf discover mix <itemId> [--limit <number>]
```

Output type: `items`

## plugins

Plugin management commands.

### plugins list

List all installed plugins.

```bash
jf plugins list
```

Output type: `plugins`

### plugins get

Get plugin details.

```bash
jf plugins get <pluginId>
```

Output type: `plugin`

### plugins config

Get plugin configuration.

```bash
jf plugins config <pluginId>
```

Output type: `plugin_config`

### plugins uninstall

Uninstall a plugin.

```bash
jf plugins uninstall <pluginId> --force
```

## devices

Device management commands.

### devices list

List all devices.

```bash
jf devices list
```

Output type: `devices`

### devices info

Get device info by ID (or auto-resolve from first device entry).

```bash
jf devices info [deviceId]
```

Output type: `device`

### devices get

Get device details.

```bash
jf devices get <deviceId>
```

Output type: `device`

### devices rename

Set custom device name.

```bash
jf devices rename <deviceId> <name>
```

### devices delete

Delete a device.

```bash
jf devices delete <deviceId> --force
```

## branding

Branding commands.

### branding get

Get branding configuration.

```bash
jf branding get
```

Output type: `branding`

### branding css

Get the server's custom CSS string.

```bash
jf branding css
jf branding css --format raw   # raw CSS output
```

Output type: `branding_css`

### branding splashscreen-url

Print the public server splashscreen URL from configuration.

```bash
jf branding splashscreen-url
```

Output type: `splashscreen`

### branding delete-splashscreen

Delete the server splashscreen image. Requires `--force` to prevent accidental deletion.

```bash
jf branding delete-splashscreen --force
```

### branding update-config

Update branding configuration (login disclaimer, custom CSS, splashscreen setting).

```bash
jf branding update-config --disclaimer "Please agree to terms"
jf branding update-config --custom-css "body { color: red; }"
jf branding update-config --splashscreen-enabled true
jf branding update-config --data '{"LoginDisclaimer":"Welcome","SplashscreenEnabled":false}'
```

## stats

Statistics commands.

### stats counts

Get library item counts.

```bash
jf stats counts
```

Output type: `item_counts`

## apikeys

API key management commands.

### apikeys list

List all API keys.

```bash
jf apikeys list
```

Output type: `api_keys`

### apikeys create

Create a new API key.

```bash
jf apikeys create <app>
```

Output type: `api_key`

### apikeys delete

Delete an API key.

```bash
jf apikeys delete <key> --force
```

## notifications

Optional notification compatibility commands. Jellyfin 10.11.11 does not publish these routes in
its core OpenAPI document; availability depends on the server/plugin combination. Read commands
honor `toon`, `json`, `yaml`, `markdown`, `table`, and `raw` output.

### notifications types

List notification types. When the optional route is absent, the command succeeds with a structured
`available: false` diagnostic.

```bash
jf notifications types
```

Output type: `notification_types`

### notifications list

List user notifications.

```bash
jf notifications list [--user <userId>]
```

Output type: `notifications`

### notifications send

Send admin notification.

```bash
jf notifications send --name <name> [--description <text>] [--url <url>] [--level <level>]
```

## syncplay

SyncPlay commands for synchronized playback.

### syncplay list

List SyncPlay groups.

```bash
jf syncplay list
```

Output type: `syncplay_groups`

### syncplay groups

Alias of `syncplay list`.

```bash
jf syncplay groups
```

Output type: `syncplay_groups`

### syncplay join

Join a SyncPlay group.

```bash
jf syncplay join <groupId>
```

### syncplay leave

Leave current SyncPlay group.

```bash
jf syncplay leave
```

### syncplay pause

Pause SyncPlay group playback.

```bash
jf syncplay pause
```

### syncplay unpause

Resume SyncPlay group playback.

```bash
jf syncplay unpause
```

### syncplay stop

Stop SyncPlay group playback.

```bash
jf syncplay stop
```

## quickconnect

Quick Connect authentication commands.

### quickconnect status

Check if Quick Connect is enabled.

```bash
jf quickconnect status
```

Output type: `quickconnect_status`

### quickconnect init

Initialize Quick Connect.

```bash
jf quickconnect init
```

Output type: `quickconnect_init`

### quickconnect check

Check Quick Connect status.

```bash
jf quickconnect check <secret>
```

Output type: `quickconnect_status`

### quickconnect authorize

Authorize Quick Connect request.

```bash
jf quickconnect authorize <code> [--user <userId>]
```

## backup

Backup management commands.

### backup list

List available backups.

```bash
jf backup list
```

Output type: `backups`

### backup create

Create a backup.

```bash
jf backup create
```

### backup restore

Restore from a backup.

```bash
jf backup restore <backupPath>
```

### backup delete

Delete a backup.

```bash
jf backup delete <backupPath> --force
```

## subtitles

Subtitle management commands.

### subtitles search

Search for remote subtitles.

```bash
jf subtitles search <itemId> <language> [--perfect]
```

Output type: `subtitles`

### subtitles download

Download a remote subtitle.

```bash
jf subtitles download <itemId> <subtitleId>
```

### subtitles delete

Delete a subtitle track.

```bash
jf subtitles delete <itemId> <index> --force
```

### subtitles providers

List subtitle providers.

```bash
jf subtitles providers
```

Output type: `subtitle_providers`

## media

Media commands for segments, lyrics, and more.

### media segments

Get media segments for an item.

```bash
jf media segments <itemId>
```

Output type: `media_segments`

### media lyrics

Get lyrics for an audio item.

```bash
jf media lyrics <itemId>
```

Output type: `lyrics`

### media lyrics-upload

Upload lyrics to an audio item (LRC or plain text format).

```bash
jf media lyrics-upload <itemId> --data <text> [--language <lang>] [--synced]
```

| Option | Description | Default |
|--------|-------------|---------|
| `--data <text>` | Lyrics data (LRC or plain text) | Required |
| `--language <lang>` | Language code | `en` |
| `--synced` | Mark as synced (timestamped) lyrics | `false` |

Output type: `lyrics`

### media lyrics-delete

Delete lyrics from an audio item.

```bash
jf media lyrics-delete <itemId>
```

### media lyrics-remote-search

Search for remote lyrics providers for an audio item.

```bash
jf media lyrics-remote-search <itemId> [-f format]
```

Output type: `remote_lyrics`

Fields per result: `id`, `name`, `provider`, `language`, `format`, `is_synced`

### media lyrics-remote-download

Download and apply remote lyrics to an audio item (use ID from `lyrics-remote-search`).

```bash
jf media lyrics-remote-download <itemId> <lyricId> [-f format]
```

Output type: `lyrics`

### media theme-songs

Get theme songs for an item.

```bash
jf media theme-songs <itemId> [--inherit]
```

Output type: `theme_songs`

### media theme-videos

Get theme videos for an item.

```bash
jf media theme-videos <itemId> [--inherit]
```

Output type: `theme_videos`

### media external-ids

Get external ID info for an item.

```bash
jf media external-ids <itemId>
```

Output type: `external_ids`

### media external-id-infos

Alias for `media external-ids`.

```bash
jf media external-id-infos <itemId>
```

Output type: `external_ids`

### media remote-images

Get available remote images for an item.

```bash
jf media remote-images <itemId> [--type <type>] [--limit <number>]
```

Output type: `remote_images`

### media download-image

Download a remote image to an item.

```bash
jf media download-image <itemId> [--type <type>] [--url <url>]
```

### HLS URL compatibility

These commands print URLs using the configured server address. The player supplies any
required authentication. Use the media source ID from PlaybackInfo for an alternate source.
The two master builders use the item ID as the media source ID by default.

| Command | Jellyfin 10.11.11 controller | Jellyfin 12.4.0 stable OpenAPI |
| --- | --- | --- |
| `media hls-url` | `/Videos/{itemId}/master.m3u8`, requires `mediaSourceId` | Omitted |
| `media audio-hls-master-url` | `/Audio/{itemId}/master.m3u8`, requires `mediaSourceId` | Omitted |
| `media audio-hls-variant-url` | `/Audio/{itemId}/main.m3u8`, accepts optional `mediaSourceId` | Omitted |
| `media hls-legacy-url` | `/Videos/{itemId}/hls/{playlistId}/stream.m3u8` is registered, but the handler rejects the `.m3u8` extension with HTTP 400 | Omitted |
| `media hls-audio-segment-url` | `/Audio/{itemId}/hls/{segmentId}/stream.mp3` serves an existing legacy MP3 segment | Omitted |

The CLI preserves these URL shapes for compatibility. Playback on Jellyfin 12.4.0
is unverified for all five shapes. The stable schema's trickplay and subtitle
playlists serve different resources. The legacy builders take IDs for existing
transcode output and expose no media-source or bitrate controls.

[Jellyfin 10.11.11 dynamic HLS controller](https://github.com/jellyfin/jellyfin/blob/v10.11.11/Jellyfin.Api/Controllers/DynamicHlsController.cs)
· [Jellyfin 10.11.11 legacy HLS controller](https://github.com/jellyfin/jellyfin/blob/v10.11.11/Jellyfin.Api/Controllers/HlsSegmentController.cs)
· [Jellyfin 12.4.0 stable OpenAPI](https://api.jellyfin.org/openapi/jellyfin-openapi-stable.json)

### media hls-url

Print a video HLS master playlist URL. `--max-bitrate` sets the requested `videoBitRate` in bps.

```bash
jf media hls-url <itemId> [--media-source <id>] [--audio-stream <index>] [--subtitle-stream <index>] [--max-bitrate <bps>]
```

Output type: `hls_url`

### URL printer authentication

URL printers use the selected server profile and preserve their JSON and TOON
payloads. Only `media item-file-url` and `items download-url` can log in, to
embed a token when a configured key is unavailable. URL printers never
discover users. The commands that print links without an embedded token leave
any authentication required for fetching the link to the caller.

The stream, file, branding, and trickplay contracts were checked against
[Jellyfin 10.11.11 controllers](https://github.com/jellyfin/jellyfin/tree/v10.11.11/Jellyfin.Api/Controllers)
and the [Jellyfin 12.4.0 stable OpenAPI](https://api.jellyfin.org/openapi/jellyfin-openapi-stable.json).

### media video-stream-url

Print a direct video stream URL from configuration, optionally for a specific
container. `--max-bitrate` sets `videoBitRate`. The stream controllers have no
`userId` query parameter.

```bash
jf media video-stream-url <itemId> [--container <container>] [--media-source <id>] [--audio-stream <index>] [--subtitle-stream <index>] [--max-bitrate <bps>]
```

Output type: `video_stream_url`

### media audio-stream-url

Print a direct or universal audio stream URL from configuration. Direct audio
sets `audioBitRate` for `--max-bitrate` and supports `--audio-stream`. Universal
audio accepts `maxStreamingBitrate` and an optional configured `userId`. With
no configured user ID, Jellyfin uses the authenticated caller when the URL is
fetched. Universal audio requires authentication when fetched and has no
`audioStreamIndex` query parameter.

```bash
jf media audio-stream-url <itemId> [--container <container>] [--universal] [--media-source <id>] [--audio-stream <index>] [--max-bitrate <bps>]
```

Output type: `audio_stream_url`

### media audio-hls-master-url

Print an audio HLS master playlist URL. `--max-bitrate` sets `maxStreamingBitrate` in bps.

```bash
jf media audio-hls-master-url <itemId> [--media-source <id>] [--audio-stream <index>] [--max-bitrate <bps>]
```

Output type: `audio_hls_master_url`

### media audio-hls-variant-url

Print an audio HLS variant playlist URL. `--max-bitrate` sets `maxStreamingBitrate` in bps.

```bash
jf media audio-hls-variant-url <itemId> [--media-source <id>] [--audio-stream <index>] [--max-bitrate <bps>]
```

Output type: `audio_hls_variant_url`

### media hls-legacy-url

Print the historical video HLS playlist URL. Jellyfin 10.11.11 returns HTTP 400 for this shape.

```bash
jf media hls-legacy-url <itemId> <playlistId>
```

Output type: `hls_legacy_url`

### media hls-audio-segment-url

Print the URL of an existing legacy MP3 segment on Jellyfin 10.11.

```bash
jf media hls-audio-segment-url <itemId> <segmentId>
```

Output type: `hls_audio_segment_url`

### media item-file-url

Print a direct item file URL with an `ApiKey` query credential. The CLI uses
the configured API key, or requires a username and password and sends one
login request to obtain a token. Jellyfin derives the user from the credential.
Jellyfin 10.11.11 and 12.4.0 accept `ApiKey` with legacy authorization disabled.

```bash
jf media item-file-url <itemId>
```

Output type: `item_file_url`

### media kodi-strm-url

Print the historical Kodi `.strm` route from configuration. The server must
provide this route. It is absent from Jellyfin 10.11.11 core and the 12.4.0
stable OpenAPI.

```bash
jf media kodi-strm-url <type> <id> [--parent-id <parentId>]
```

Output type: `kodi_strm_url`

### media branding-css-url

Print the public static branding CSS URL from configuration.

```bash
jf media branding-css-url
```

Output type: `branding_css_url`

## dashboard

Dashboard configuration commands.

### dashboard pages

List dashboard configuration pages.

```bash
jf dashboard pages [--main-menu true|false]
```

Output type: `dashboard_pages`

### dashboard page

Get dashboard configuration page source.

```bash
jf dashboard page <name>
```

Output type: `dashboard_page`

## localization

Localization commands.

### localization options

Get localization options.

```bash
jf localization options
```

Output type: `localization_options`

### localization countries

Get available countries.

```bash
jf localization countries
```

Output type: `countries`

### localization cultures

Get available cultures/languages.

```bash
jf localization cultures
```

Output type: `cultures`

### localization ratings

Get parental rating systems.

```bash
jf localization ratings
```

Output type: `rating_systems`

## environment

Environment and system info commands.

### environment drives

Get available drives.

```bash
jf environment drives
```

Output type: `drives`

### environment logs

Get list of log files.

```bash
jf environment logs
```

Output type: `log_files`

### environment log

Get log file content.

```bash
jf environment log <name> [--lines <number>]
```

Output type: `log_content`

### environment storage

Get system storage info.

```bash
jf environment storage
```

Output type: `storage_info`

## tvshows

TV Shows commands.

### tvshows episodes

Get episodes for a TV series.

```bash
jf tvshows episodes <seriesId> [options]
```

| Option | Description |
|--------|-------------|
| `--season <number>` | Filter by season number |
| `--season-id <id>` | Filter by season ID |
| `--limit <number>` | Limit (default: 50) |
| `--offset <number>` | Offset (default: 0) |
| `--missing` | Include missing episodes |
| `--sort <field>` | Sort field |

Output type: `items`

### tvshows seasons

Get seasons for a TV series.

```bash
jf tvshows seasons <seriesId> [--specials]
```

Output type: `seasons`

### tvshows next-up

Get next up episodes.

```bash
jf tvshows next-up [options]
```

| Option | Description |
|--------|-------------|
| `--series <id>` | Filter by series ID |
| `--parent <id>` | Parent ID |
| `--limit <number>` | Limit (default: 25) |

Output type: `items`

### tvshows upcoming

Get upcoming episodes.

```bash
jf tvshows upcoming [--parent <id>] [--limit <number>]
```

Output type: `items`

### tvshows similar

Get similar shows for a series or episode.

```bash
jf tvshows similar <itemId> [--limit <number>]
```

Output type: `items`

## packages

Package management commands.

### packages list

List available packages (plugins).

```bash
jf packages list
```

Output type: `packages`

### packages get

Get package details.

```bash
jf packages get <packageId>
```

Output type: `package`

### packages install

Install a package.

```bash
jf packages install <packageId> [--version <version>] [--repository <url>]
```

### packages cancel

Cancel a package installation.

```bash
jf packages cancel <installationId>
```

### packages installing

List currently installing packages.

```bash
jf packages installing
```

Output type: `installing_packages`

### packages repositories

List plugin repositories.

```bash
jf packages repositories
```

Output type: `repositories`

### packages set-repositories

Replace the list of plugin repositories. Accepts a JSON array via `--data` or stdin.

```bash
# From --data flag
jf packages set-repositories --data '[{"Name":"Official","Url":"https://repo.jellyfin.org/releases/plugin/manifest-stable.json","Enabled":true}]'

# From stdin (pipe)
echo '[{"Name":"Official","Url":"https://repo.example.com","Enabled":true}]' | jf packages set-repositories
```

Output type: `message`

> **Note**: This replaces the entire list. First run `jf packages repositories` to get the current list, modify it, then set it back.

## images

Image management commands. The URL printers use configuration alone.

### images list

List images for an item.

```bash
jf images list <itemId>
```

Output type: `item_images`

### images url

Get item image URL.

```bash
jf images url <itemId> <imageType> [options]
```

| Option | Description |
|--------|-------------|
| `--max-width <pixels>` | Max width |
| `--max-height <pixels>` | Max height |
| `--quality <number>` | Quality (0-100) |
| `--index <number>` | Image index |

Output type: `image_url`

### images artist-url

Get artist image URL by artist name.

```bash
jf images artist-url <artistName> <imageType> [--max-width <pixels>] [--max-height <pixels>] [--index <number>]
```

Output type: `artist_image_url`

### images genre-url

Get genre image URL by genre name.

```bash
jf images genre-url <genreName> <imageType> [--max-width <pixels>] [--max-height <pixels>] [--index <number>]
```

Output type: `genre_image_url`

### images music-genre-url

Get music genre image URL by music genre name.

```bash
jf images music-genre-url <genreName> <imageType> [--max-width <pixels>] [--max-height <pixels>] [--index <number>]
```

Output type: `music_genre_image_url`

### images person-url

Get person image URL by person name.

```bash
jf images person-url <personName> <imageType> [--max-width <pixels>] [--max-height <pixels>] [--index <number>]
```

Output type: `person_image_url`

### images studio-url

Get studio image URL by studio name.

```bash
jf images studio-url <studioName> <imageType> [--max-width <pixels>] [--max-height <pixels>] [--index <number>]
```

Output type: `studio_image_url`

### images delete

Delete an image from an item.

```bash
jf images delete <itemId> <imageType> [--index <number>] --force
```

### images user

Get user profile image URL.

```bash
jf images user <userId> [--max-width <pixels>] [--max-height <pixels>]
```

Supports optional `--index <number>`.

Output type: `user_image_url`

### images delete-user

Delete user profile image.

```bash
jf images delete-user <userId> --force
```

## suggestions

Content suggestions commands.

### suggestions get

Get content suggestions.

```bash
jf suggestions get [--parent <id>] [--limit <number>]
```

Output type: `items`

## years

Browse content by year.

### years list

List all years.

```bash
jf years list [--parent <id>] [--limit <number>] [--sort <field>] [--order <direction>]
```

Output type: `years`

### years get

Get items for a specific year.

```bash
jf years get <year>
```

Output type: `item`

## music-genres

Music genre commands.

### music-genres list

List all music genres.

```bash
jf music-genres list [--parent <id>] [--limit <number>]
```

Output type: `items`

### music-genres get

Get music genre by name.

```bash
jf music-genres get <name>
```

Output type: `item`

## trickplay

Trickplay (video scrubbing preview) commands.

### trickplay hls-url

Print a trickplay HLS playlist URL from configuration. Width appears in the
route and `mediaSourceId` is the optional query parameter. Authenticate when
fetching the URL.

```bash
jf trickplay hls-url <itemId> <width> [--media-source <id>]
```

Output type: `trickplay_hls_url`

### trickplay tile-url

Print a trickplay tile image URL from configuration. Authenticate when
fetching the URL.

```bash
jf trickplay tile-url <itemId> <width> <index> [--media-source <id>]
```

Output type: `trickplay_tile_url`

## channels

Channel commands.

### channels list

List all channels.

```bash
jf channels list [--limit <number>] [--supports-latest]
```

Output type: `items`

### channels features

Get channel features (all or for specific channel).

```bash
jf channels features [channelId]
```

Output type: `channel_features`

### channels items

Get items from a channel.

```bash
jf channels items <channelId> [--folder <id>] [--limit <number>] [--offset <number>] [--sort <field>] [--order <direction>]
```

Output type: `items`

### channels latest

Get latest items from a channel.

```bash
jf channels latest <channelId> [--limit <number>]
```

Output type: `items`

## collections

Collection commands.

### collections list

List all collections (box sets).

```bash
jf collections list [--limit <number>]
```

Output type: `items`

### collections get

Get collection details.

```bash
jf collections get <collectionId>
```

Output type: `item`

### collections items

List items in a collection.

```bash
jf collections items <collectionId> [--limit <number>]
```

Output type: `items`

### collections create

Create a new collection.

```bash
jf collections create <name> [--items <ids>] [--parent <id>]
```

| Option | Description |
|--------|-------------|
| `--items <ids>` | Item IDs to add (comma-separated) |
| `--parent <id>` | Parent folder ID |

Output type: `message`

### collections add

Add items to a collection.

```bash
jf collections add <collectionId> <itemIds...>
```

Output type: `message`

### collections remove

Remove items from a collection.

```bash
jf collections remove <collectionId> <itemIds...>
```

Output type: `message`

## livetv

Live TV commands.

### livetv info

Get Live TV info.

```bash
jf livetv info
```

Output type: `live_tv_info`

### livetv channels

List Live TV channels.

```bash
jf livetv channels [--limit <number>] [--offset <number>]
```

Output type: `items`

### livetv channel

Get a Live TV channel by ID.

```bash
jf livetv channel <channelId>
```

Output type: `item`

### livetv programs

List Live TV programs.

```bash
jf livetv programs [options]
```

| Option | Description |
|--------|-------------|
| `--channel <id>` | Channel ID |
| `--limit <number>` | Limit |
| `--offset <number>` | Offset |
| `--min-date <date>` | Minimum start date |
| `--max-date <date>` | Maximum start date |
| `--aired` | Only show programs that have aired |

Output type: `items`

### livetv recordings

List Live TV recordings.

```bash
jf livetv recordings [--limit <number>] [--offset <number>]
```

Output type: `items`

### livetv timers

List Live TV timers.

```bash
jf livetv timers [--channel <id>]
```

Output type: `items`

### livetv timer

Get Live TV timer by ID.

```bash
jf livetv timer <timerId>
```

Output type: `item`

### livetv create-timer

Create a Live TV timer.

```bash
jf livetv create-timer --channel <id> --name <name> --start <date> --end <date> [--program <id>] [--pre-padding <seconds>] [--post-padding <seconds>]
```

| Option | Description |
|--------|-------------|
| `--channel <id>` | Channel ID (required) |
| `--name <name>` | Timer name (required) |
| `--start <date>` | Start date in ISO format (required) |
| `--end <date>` | End date in ISO format (required) |
| `--program <id>` | Program ID |
| `--pre-padding <seconds>` | Pre-padding seconds (default: 60) |
| `--post-padding <seconds>` | Post-padding seconds (default: 300) |

Output type: `message`

### livetv delete-timer

Delete a Live TV timer.

```bash
jf livetv delete-timer <timerId>
```

Output type: `message`

### livetv series-timers

List Live TV series timers.

```bash
jf livetv series-timers
```

Output type: `items`

### livetv series-timer

Get Live TV series timer by ID.

```bash
jf livetv series-timer <id>
```

Output type: `item`

### livetv delete-series-timer

Delete a Live TV series timer.

```bash
jf livetv delete-series-timer <id>
```

Output type: `message`

## playlists

Playlist commands.

### playlists create

Create a new playlist.

```bash
jf playlists create <name> [--items <ids>] [--media-type <type>]
```

| Option | Description |
|--------|-------------|
| `--items <ids>` | Initial item IDs (comma-separated) |
| `--media-type <type>` | Media type |

Output type: `message`

### playlists add

Add items to a playlist.

```bash
jf playlists add <playlistId> <itemIds...> [--position <index>]
```

`--position` inserts at a zero-based index on Jellyfin 12 and later. Omitting it preserves the
stable append behavior.

Output type: `message`

### playlists remove

Remove items from a playlist.

```bash
jf playlists remove <playlistId> <entryIds...>
```

Output type: `message`

### playlists items

List items in a playlist.

```bash
jf playlists items <playlistId> [--limit <number>] [--offset <number>]
```

Output type: `items`

### playlists delete

Verify the playlist is accessible, then delete it using the Jellyfin item deletion endpoint.

```bash
jf playlists delete <playlistId>
```

Output type: `message`

## tasks

Scheduled task commands.

### tasks list

List all scheduled tasks.

```bash
jf tasks list [--hidden]
```

Output type: `tasks`

### tasks get

Get task by ID.

```bash
jf tasks get <taskId>
```

Output type: `task`

### tasks run

Start a scheduled task.

```bash
jf tasks run <taskId>
```

Output type: `message`

### tasks stop

Stop a running task.

```bash
jf tasks stop <taskId>
```

Output type: `message`

### tasks triggers

List task triggers.

```bash
jf tasks triggers <taskId>
```

Output type: `task_triggers`

### tasks add-trigger

Add a task trigger.

```bash
jf tasks add-trigger <taskId> --type <type> [--interval <ticks>] [--time <ticks>] [--days <days>]
```

| Option | Description |
|--------|-------------|
| `--type <type>` | Trigger type (DailyTrigger, WeeklyTrigger, IntervalTrigger, StartupTrigger) |
| `--interval <ticks>` | Interval in ticks (for IntervalTrigger) |
| `--time <ticks>` | Time of day in ticks (for DailyTrigger/WeeklyTrigger) |
| `--days <days>` | Days of week (comma-separated, for WeeklyTrigger) |

Output type: `message`

### tasks delete-trigger

Delete a task trigger.

```bash
jf tasks delete-trigger <taskId> <triggerId>
```

Output type: `message`

## artists

Commands for browsing music artists.

### artists list

List music artists.

```bash
jf artists list [options]
```

| Option | Description |
|--------|-------------|
| `--parent <id>` | Parent library ID |
| `--limit <number>` | Limit (default: 50) |
| `--sort <field>` | Sort field (e.g. SortName) |
| `--order <direction>` | Sort order (Ascending/Descending) |

Output type: `items`

### artists album-artists

List album artists.

```bash
jf artists album-artists [options]
```

Same options as `artists list`.

Output type: `items`

### artists get

Get an artist by name.

```bash
jf artists get <name> [-f format]
```

Output type: `item`

## videos

Commands for managing video versions.

### videos parts

List all parts/versions of a video item.

```bash
jf videos parts <itemId> [-f format]
```

Output type: `items`

### videos merge-versions

Merge multiple versions of a video into one item (admin, non-destructive metadata merge).

```bash
jf videos merge-versions <itemId1> <itemId2> [...] [-f format]
```

Output type: `message`

### videos delete-alternates

Delete all alternate sources (non-primary versions) for a video item.

```bash
jf videos delete-alternates <itemId> --force [-f format]
```

| Option | Description |
|--------|-------------|
| `--force` | Required to confirm deletion |

Output type: `message`

## system time

Get the server's current UTC time.

```bash
jf system time [-f format]
```

Output type: `server_time`

## system config

Get the server configuration.

```bash
jf system config [-f format]
```

Output type: `server_config`

## system config-section

Get a named configuration section.

```bash
jf system config-section <key> [-f format]
```

Output type: `config_section`

## users views

Get the library views for the current user.

```bash
jf users views [--user <userId>] [-f format]
```

Output type: `user_views`

## users display-prefs

Get display preferences by preference ID (e.g. usersettings).

```bash
jf users display-prefs <prefsId> [--user <userId>] [-f format]
```

Output type: `display_prefs`

## items identify

Search remote metadata providers for matches for an item.

```bash
jf items identify <itemId> [options]
```

| Option | Description |
|--------|-------------|
| `--type <type>` | Item type (Movie, Series, MusicAlbum, MusicArtist, Person, Trailer) |
| `--name <name>` | Override item name for search |
| `--year <year>` | Override production year for search |
| `--provider <name>` | Specific metadata provider |

Each match includes a `result` field containing the complete Jellyfin
`RemoteSearchResult` in JSON and TOON output. Select this field to apply the
match.

Output type: `identify_results`

## items apply-match

Apply a remote metadata search result to an item.

```bash
jf items apply-match <itemId> --body-json <json> [--replace-images]
```

| Option | Description |
|--------|-------------|
| `--body-json <json>` | Required. The `result` object from one identify match, as JSON |
| `--replace-images` | Explicitly request replacing all images. Omit to use the server default |

Output type: `message`

## library virtual-folders

List all virtual folders (library sources) with their paths.

```bash
jf library virtual-folders [-f format]
```

Output type: `virtual_folders`

## library add-folder

Add a new virtual folder (library source).

```bash
jf library add-folder [options]
```

| Option | Description |
|--------|-------------|
| `--name <name>` | Folder name (required) |
| `--type <type>` | Collection type (movies, tvshows, music, books, mixed) |
| `--paths <paths>` | Media paths (comma-separated) |
| `--refresh` | Refresh library after adding |

Output type: `message`

## library remove-folder

Remove a virtual folder by name.

```bash
jf library remove-folder <name> --force [--refresh] [-f format]
```

Output type: `message`

## library rename-folder

Rename a virtual folder.

```bash
jf library rename-folder <name> <newName> [--refresh] [-f format]
```

Output type: `message`

## library add-path

Add a media path to an existing virtual folder using a filesystem path visible to the Jellyfin server.

```bash
jf library add-path <folderName> <path> [--refresh] [-f format]
```

Output type: `message`

## library remove-path

Remove a media path from a virtual folder.

```bash
jf library remove-path <folderName> <path> [--refresh] [-f format]
```

Output type: `message`

## api

Exact OpenAPI operation access for forward-compatible agent workflows. Prefer the typed command
groups elsewhere in this reference for routine use.

`api get`, `api mutate`, and executing `api batch` share one password session across protected
OpenAPI discovery and operation execution. An API key requires no password login. The official
fallback document is fetched without Jellyfin credentials.

### api inspect

Resolve an exact operation ID and report its HTTP method, path template, tags, safety
classification, typed parameter constraints, request-body schemas, response status/content types,
security alternatives, and deterministic `invocation.argv_template`. Recursive schemas are bounded
to four levels and 100 properties per object. No API operation is executed.

```bash
jf api inspect <operationId> [--endpoint <path>] [--format <format>]
```

Output type: `api_operation`

### api get

Execute an exact read-only operation. OpenAPI operations using `GET`, `HEAD`, or `OPTIONS` are
accepted unless their exact path is a known state-changing plugin contract.

```bash
jf api get <operationId> \
  [--path-param <key=value...>] \
  [--query <key=value...>] \
  [--max-bytes <bytes>] \
  [--format <format>]
```

All supplied names must be declared by OpenAPI, required parameters must be present, path values are
URL-encoded, and repeated query keys are preserved. Output type: `api_operation_response`.

### api batch

Preflight and execute a versioned JSON manifest of exact read-only operations:

```bash
jf api batch (--file <manifest.json> | --stdin) \
  [--dry-run] \
  [--max-operations <count>] \
  [--max-bytes <bytes>] \
  [--max-total-bytes <bytes>] \
  [--format <format>]
```

The manifest must contain `version: 1` and a non-empty `requests` array. Each request requires a
unique caller `id` and an exact `operation_id`; optional `path_params` and `query` objects use
OpenAPI-declared names. All requests are resolved and validated before execution. A non-read-only
method or known state-changing plugin `GET` rejects the entire manifest before an API request is
made.

`--dry-run` returns output type `api_batch_plan`. Execution returns `api_batch_response` with
ordered results, per-request status or structured error, byte counts, and aggregate success/failure
counts. The command returns nonzero when any request fails. Defaults are 25 requests, one MiB per
response, and ten MiB across responses; the hard request-count ceiling is 100.

### api mutate

Execute an exact non-read-only operation:

```bash
jf api mutate <operationId> --confirm \
  [--path-param <key=value...>] \
  [--query <key=value...>] \
  [--body-json <json> | --body-text <text> | --body-file <path>] \
  [--content-type <type>] \
  [--max-bytes <bytes>] \
  [--format <format>]
```

`--confirm` is mandatory. `JELLYFIN_READ_ONLY=1` or the global `--read-only` flag blocks the command
before network execution. `--body-file` requires an explicit `--content-type`; every request content
type must match the operation's OpenAPI declaration. Responses are size-bounded and binary data is
base64-encoded inside the structured output envelope.

## events

Authenticated, read-only access to Jellyfin's `/socket` WebSocket protocol. This protocol is
separate from the REST OpenAPI document.

### events types

List the Jellyfin 10.11.11 message catalog, semantic categories, and the three periodic read
subscriptions:

```bash
jf events types [--format <format>]
```

Output type: `event_types`.

### events watch

Watch a bounded event window:

```bash
jf events watch \
  [--type <messageType...>] \
  [--subscribe <activity|sessions|tasks...>] \
  [--include-control] \
  [--count <number>] \
  [--duration <seconds>] \
  [--connect-timeout <seconds>] \
  [--max-message-bytes <bytes>] \
  [--interval <milliseconds>] \
  [--stream --format json]
```

The default aggregate contract is TOON output type `event_watch`, capped at 10 emitted records and
30 seconds. Connections default to a 10-second timeout and periodic subscriptions default to a
1,000-millisecond interval. The hard limits are 1,000 records, one hour, and 16 MiB per message;
periodic intervals cannot be below 500 milliseconds. Messages are capped at one MiB by default.
Keepalive traffic is processed automatically and omitted unless `--include-control` is supplied.

`--subscribe` sends only Jellyfin's official periodic read requests: `SessionsStart`,
`ActivityLogEntryStart`, or `ScheduledTasksInfoStart`, followed by the matching stop message.
Playback and administrative control messages are never sent.

For incremental automation, `--stream --format json` emits one compact JSON object per line,
followed by a summary record. Validate each line against `jf schema event_stream_record`; aggregate
TOON output validates against `jf schema event_watch`.

## schema

JSON Schema commands for LLM/Agent integration.

### schema

Output JSON schema for all Toon format types.

```bash
jf schema [--format <format>]
```

Output type: `schema`

### schema list

List all available output types.

```bash
jf schema list
```

Output type: `output_types`

### schema <type>

Output JSON schema for a specific output type.

```bash
jf schema <type>
```

Available types: `message`, `error`, `system_info`, `users`, `user`, `items`, `item`, `sessions`, `session`, `libraries`, `tasks`, `search_result`, `plugins`, `config`

### schema validate [type]

Validate a TOON/JSON/YAML payload against one schema type (or auto-detect from payload `type`).

```bash
jf schema validate [type] [--from <sourceFormat>] [--input <payload>] [--format <format>]
```

Output type: `schema_validation`

Notes:
- Reads from stdin when `--input` is omitted.
- `--from` supports `auto` (default), `json`, `yaml`, and `toon`.
- Returns non-zero exit code and structured validation errors when invalid.

### schema openapi

Fetch and summarize the live Jellyfin OpenAPI document from your configured server.

```bash
jf schema openapi [--name <name>] [--include-paths] [--method <method>] [--path-prefix <prefix>] [--tag <tag>] [--search <text>] [--for-command <path>] [--limit <number>] [--format <format>]
```

Output type: `openapi_summary`

Notes:
- `--include-paths` now outputs structured operation entries (`method`, `path`, `operation_id`, `tags`, `read_only_safe`).
- `--for-command` performs intent matching against OpenAPI metadata and returns ranked inferred endpoint candidates.

### schema tools

Export command tool schemas for function-calling and LLM agent workflows.

```bash
jf schema tools [--command <prefix>] [--name <name>] [--endpoint <path>] [--openapi-match] [--openapi-match-limit <number>] [--min-score <number>] [--limit <number>] [--format <format>]
```

Output type: `tool_schemas`

Notes:
- `--openapi-match` enriches each exported tool entry with ranked endpoint candidates (`openapi_matches`) from the live Jellyfin OpenAPI document. Known wrapper commands use exact contracts marked by `matched_on: [explicit_contract]`; `--min-score` applies to inferred fallback candidates.
- `--name` / `--endpoint` use the same server resolution behavior as other schema OpenAPI commands.

### schema coverage

Estimate OpenAPI operation coverage using CLI command intent matching.

```bash
jf schema coverage [--name <name>] [--method <method>] [--tag <tag>] [--path-prefix <prefix>] [--read-only-ops] [--endpoint <path>] [--command-prefix <prefix>] [--min-score <number>] [--require-coverage <percent>] [--suggest-commands] [--limit <number>] [--format <format>]
```

Output type: `openapi_coverage`

Notes:
- Uses live OpenAPI from the configured Jellyfin server.
- Coverage is intent-based (heuristic) and intended for discovery prioritization.
- `unmatched_operations` provides a deterministic sample for roadmap planning.
- `unmatched_tools` provides a deterministic sample of CLI commands that did not map above the active `--min-score`, with `reason` metadata for agent automation.
- `local_only_tools` lists commands that intentionally operate only on local CLI state.
- `non_endpoint_tools` prevents one-to-many OpenAPI orchestration, WebSocket transports, optional plugin routes, and typed legacy REST routes omitted from the official schema from being counted as direct endpoint gaps. Reasons are `openapi_orchestration`, `websocket_transport`, `optional_plugin_api`, or `undocumented_rest_api`.
- `version_unavailable_tools` identifies direct commands whose required operation is absent from the inspected server contract. For example, Jellyfin 10.11 reports `jf items collections` with `server_version_unavailable`, while Jellyfin 12 maps it to `GET /Items/{itemId}/Collections`.

### schema suggest

Generate CLI command suggestions from live OpenAPI metadata.

```bash
jf schema suggest [--name <name>] [--for-command <path>] [--method <method>] [--tag <tag>] [--path-prefix <prefix>] [--search <text>] [--read-only-ops] [--endpoint <path>] [--min-score <number>] [--limit <number>] [--format <format>]
```

Output type: `openapi_command_suggestions`

Notes:
- With `--for-command`, runs intent mode and returns ranked endpoint matches with inferred command names.
- Without `--for-command`, runs coverage-gap mode and suggests candidate command names for uncovered operations.
- Supports the same OpenAPI filter flags used by `schema openapi`/`schema coverage`.

### schema research

Generate a consolidated API research snapshot (OpenAPI summary + full/read-only coverage blocks).

```bash
jf schema research [--name <name>] [--method <method>] [--tag <tag>] [--path-prefix <prefix>] [--endpoint <path>] [--command-prefix <prefix>] [--min-score <number>] [--require-coverage <percent>] [--include-unmatched] [--limit <number>] [--save <path>] [--format <format>]
```

Output type: `openapi_research`

Notes:
- Useful for one-shot API discovery reports in CI/agent workflows.
- Includes both `full_scope` and `read_only_scope` summaries in one payload.
- The read-only tool population contains only commands marked `read_only_safe`; mutating tools are outside that scope.
- Scope summaries separate unmatched operations, unmatched direct endpoint tools, local-only tools, and intentional non-endpoint tools. Their totals make the classification exhaustive and machine-checkable.
- `--save <path>` persists the same payload to a JSON file and returns `saved_to` in stdout output.

### schema versions

Discover the current official stable and preview releases and validate that each exact OpenAPI
artifact is available:

```bash
jf schema versions [--name <name>] [--format <format>]
```

Output type: `jellyfin_versions`

The configured server comparison calls only its public system-info endpoint and sends no
authentication. Official GitHub and OpenAPI requests likewise never receive Jellyfin credentials.
The output includes exact resolved versions and executable argv arrays for `latest-stable` and
`latest-preview` compatibility checks. Raw contracts remain in the owner-only OpenAPI cache.

### schema compatibility

Compare exact or current official Jellyfin API versions, or explicitly audit the live contract:

```bash
jf schema compatibility \
  [--name <name>] \
  [--endpoint <path>] \
  [--baseline official|live] \
  [--target-version <exact|latest-stable|latest-preview>] \
  [--allow-prerelease] \
  [--fail-on-breaking] \
  [--limit <number>] \
  [--format <format>]
```

The default `official` baseline uses the configured live server only to resolve its API version,
then compares trusted official artifacts without forwarding authentication. `--baseline live`
includes local plugin and server extensions. Preview artifacts and `latest-preview` require
`--allow-prerelease`. Moving selectors are resolved from Jellyfin's official GitHub releases and
validated against the corresponding exact official OpenAPI artifact.
`--fail-on-breaking` prints the structured `openapi_compatibility` result before exiting nonzero.

Findings cover operation additions/removals, operation ID changes, parameters, required request
bodies, request content types, response statuses, and component-schema additions/removals/changes.
Schema changes whose direction cannot be proven automatically are marked `review`, not silently
treated as compatible.

Output type: `openapi_compatibility`

---

## auth

Authentication provider management.

### auth providers

List all authentication providers configured on the server.

```bash
jf auth providers [-f format]
```

Output type: `auth_providers`

### auth password-reset-providers

List all password reset providers configured on the server.

```bash
jf auth password-reset-providers [-f format]
```

Output type: `password_reset_providers`

### auth keys

List API keys through the auth namespace (read-only alias).

```bash
jf auth keys [-f format]
```

Output type: `api_keys`

---

## reports

Reporting commands (requires the Reports plugin installed on server).

### reports activities

Get the activity log report.

```bash
jf reports activities [options]
```

| Option | Description |
|--------|-------------|
| `--limit <n>` | Max number of entries (default: 20) |
| `--offset <n>` | Start index (default: 0) |
| `--min-date <date>` | Minimum date (ISO format) |

Output type: `activity_report`

### reports items

Get an items report.

```bash
jf reports items [options]
```

| Option | Description |
|--------|-------------|
| `--view <view>` | Report view (ReportData or ReportActivities, default: ReportData) |
| `--display <type>` | Display type (Screen or Export, default: Screen) |
| `--limit <n>` | Max number of entries (default: 50) |
| `--offset <n>` | Start index (default: 0) |

Output type: `items_report`

### reports headers

Get report column headers.

```bash
jf reports headers [options]
```

| Option | Description |
|--------|-------------|
| `--view <view>` | Report view (default: ReportData) |

Output type: `report_headers`

---

## system endpoint

Get network endpoint information (is local, is in network).

```bash
jf system endpoint [-f format]
```

Output type: `endpoint`

---

## environment dir-contents

List directory contents on the server file system.

```bash
jf environment dir-contents <path> [options]
```

| Option | Description |
|--------|-------------|
| `--files` | Include files (default: directories only) |

Output type: `dir_contents`

## environment network-shares

List available network shares.

```bash
jf environment network-shares [-f format]
```

Output type: `network_shares`

---

## users public

List public users (no authentication required).

```bash
jf users public [-f format]
```

Output type: `users`

---

## userdata get

Get user-specific play data for an item.

```bash
jf userdata get <itemId> [--user <userId>] [-f format]
```

Output type: `user_data`

---

## items root

Get the root virtual folder for the current user.

```bash
jf items root [-f format]
```

Output type: `item`

## items critic-reviews

Get critic reviews for an item.

```bash
jf items critic-reviews <itemId> [-f format]
```

Output type: `items`

## items download-url

Print an item download URL with an `ApiKey` query credential. The CLI uses
the configured API key, or requires a username and password and sends one
login request to obtain a token. The credential needs download permission.
Jellyfin 10.11.11 and 12.4.0 accept `ApiKey` with legacy authorization disabled.

```bash
jf items download-url <itemId> [-f format]
```

Output type: `download_url`

## items set-content-type

Set the content type of an item.

```bash
jf items set-content-type <itemId> <contentType> [-f format]
```

Output type: `message`

---

## sessions user-add

Add a user to an active session.

```bash
jf sessions user-add <sessionId> <userId> [-f format]
```

Output type: `message`

## sessions user-remove

Remove a user from an active session.

```bash
jf sessions user-remove <sessionId> <userId> [-f format]
```

Output type: `message`

---

## videos cancel-transcoding

Cancel one transcode using `DELETE /Videos/ActiveEncodings` on Jellyfin 10.11.11.
Supply the device ID used to start playback and the `PlaySessionId` returned by
PlaybackInfo. The Jellyfin 12.4.0 stable OpenAPI omits this compatibility endpoint.

```bash
jf videos cancel-transcoding --device <id> --play-session-id <id> [-f format]
```

Output type: `message`

---

## playlists get

Get playlist details.

```bash
jf playlists get <playlistId> [-f format]
```

Output type: `item`

## playlists update

Update playlist metadata.

```bash
jf playlists update <playlistId> [options]
```

| Option | Description |
|--------|-------------|
| `--name <name>` | New playlist name |
| `--items <ids>` | Comma-separated item IDs |

Output type: `message`

## playlists users

List users with access to a playlist.

```bash
jf playlists users <playlistId> [-f format]
```

Output type: `playlist_users`

## playlists share

Grant a user read access by default, or edit access with `--can-edit`. The user ID goes in the URL and the body contains `CanEdit`.

```bash
jf playlists share <playlistId> <userId> [--can-edit] [-f format]
```

Output type: `message`

## playlists unshare

Revoke a user's access to a playlist.

```bash
jf playlists unshare <playlistId> <userId> [-f format]
```

Output type: `message`

## playlists move

Move a playlist item to a new position.

```bash
jf playlists move <playlistId> <itemId> <newIndex> [-f format]
```

Output type: `message`

---

## livetv guide-info

Get the Live TV guide date range.

```bash
jf livetv guide-info [-f format]
```

Output type: `guide_info`

## livetv recommended

Get recommended Live TV programs.

```bash
jf livetv recommended [options]
```

| Option | Description |
|--------|-------------|
| `--user-id <id>` | User ID |
| `--limit <n>` | Max results |
| `--is-airing` | Only currently airing |
| `--has-aired` | Only already aired |

Output type: `items`

## livetv recording-folders

Get recording folder list.

```bash
jf livetv recording-folders [--user-id <id>] [-f format]
```

Output type: `items`

## livetv recording

Get a single recording by ID.

```bash
jf livetv recording <id> [--user-id <id>] [-f format]
```

Output type: `item`

## livetv delete-recording

Delete a recording.

```bash
jf livetv delete-recording <id> [-f format]
```

Output type: `message`

## livetv discover-tuners

Discover available tuner devices on the network.

```bash
jf livetv discover-tuners [--new-devices-only] [-f format]
```

Output type: `tuners`

## livetv tuner-types

List available tuner host types.

```bash
jf livetv tuner-types [-f format]
```

Output type: `tuner_types`

---

## discover album-mix

Get an instant mix based on an album.

```bash
jf discover album-mix <albumId> [--limit <n>] [--user-id <id>] [-f format]
```

Output type: `items`

## discover song-mix

Get an instant mix based on a song.

```bash
jf discover song-mix <songId> [--limit <n>] [--user-id <id>] [-f format]
```

Output type: `items`

## discover trailers

List trailer items in the library.

```bash
jf discover trailers [--limit <n>] [--offset <n>] [--sort <field>] [--user-id <id>] [-f format]
```

Output type: `items`

---

## syncplay create

Create a new SyncPlay group.

```bash
jf syncplay create [--name <groupName>] [-f format]
```

Output type: `message`

## syncplay new

Alias of `syncplay create`.

```bash
jf syncplay new [--name <groupName>] [-f format]
```

Output type: `message`

## syncplay get

Get details of a SyncPlay group.

```bash
jf syncplay get <groupId> [-f format]
```

Output type: `syncplay_group`

## syncplay seek

Seek to a position in the current SyncPlay group.

```bash
jf syncplay seek <ticks> [-f format]
```

Output type: `message`

## syncplay next

Skip to the next item in the SyncPlay queue.

```bash
jf syncplay next [--playlist-item <id>] [-f format]
```

Output type: `message`

## syncplay previous

Go to the previous item in the SyncPlay queue.

```bash
jf syncplay previous [--playlist-item <id>] [-f format]
```

Output type: `message`

## syncplay set-repeat

Set the repeat mode for the SyncPlay group.

```bash
jf syncplay set-repeat <mode> [-f format]
```

`mode` values: `RepeatNone`, `RepeatOne`, `RepeatAll`

Output type: `message`

## syncplay set-shuffle

Set the shuffle mode for the SyncPlay group.

```bash
jf syncplay set-shuffle <mode> [-f format]
```

`mode` values: `Sorted`, `Shuffle`

Output type: `message`

## syncplay queue

Add items to the SyncPlay queue.

```bash
jf syncplay queue <itemIds...> [-f format]
```

Output type: `message`

## syncplay set-queue

Replace the SyncPlay queue with new items.

```bash
jf syncplay set-queue <itemIds...> [--start-ticks <n>] [-f format]
```

Output type: `message`

## syncplay remove

Remove items from the SyncPlay playlist by playlist item ID.

```bash
jf syncplay remove <playlistItemIds...> [-f format]
```

Output type: `message`

## syncplay move-item

Move a playlist item to a new position in the SyncPlay queue.

```bash
jf syncplay move-item <playlistItemId> <newIndex> [-f format]
```

Output type: `message`

## syncplay set-item

Jump to a specific item in the SyncPlay playlist.

```bash
jf syncplay set-item <playlistItemId> [-f format]
```

Output type: `message`

## syncplay ping

Report client network latency to the SyncPlay group.

```bash
jf syncplay ping <ms> [-f format]
```

Output type: `message`

## syncplay buffering

Report that the client is buffering to the SyncPlay group.

```bash
jf syncplay buffering [--position <ticks>] [--playing] [--playlist-item <id>] [-f format]
```

| Option | Description |
|--------|-------------|
| `--position <ticks>` | Current playback position in ticks |
| `--playing` | Indicate playback was active before buffering |
| `--playlist-item <id>` | Playlist item ID |

Output type: `message`

## syncplay ready

Report that the client has finished buffering and is ready to play.

```bash
jf syncplay ready [--position <ticks>] [--playing] [--playlist-item <id>] [-f format]
```

| Option | Description |
|--------|-------------|
| `--position <ticks>` | Current playback position in ticks |
| `--playing` | Indicate playback is active |
| `--playlist-item <id>` | Playlist item ID |

Output type: `message`

## syncplay set-ignore-wait

Control whether this client should be ignored when the group waits for all clients.

```bash
jf syncplay set-ignore-wait <value> [-f format]
```

`value`: `true` or `false`

Output type: `message`

---

## Merge Versions plugin prerequisites

Install a Merge Versions plugin build compatible with the target Jellyfin server and
use credentials accepted by the plugin. Plugin `10.11.0.1` (built for Jellyfin 10.11)
and `12.0.0` (built for the Jellyfin 12.0 prerelease) require authentication.
Plugin `12.0.1` (built against Jellyfin 12.1.0) requires elevated credentials.

All three versions accept bodyless POSTs to `/MergeVersions/MergeEpisodes`,
`/MergeVersions/MergeMovies`, `/MergeVersions/SplitEpisodes`, and
`/MergeVersions/SplitMovies`. Each action scans the whole library for eligible
items of its media type. Supply `--confirm` for every action. Use
`videos merge-versions <ids...>` for Jellyfin's separate item-scoped video merge.

[Plugin 10.11.0.1 controller](https://github.com/danieladov/jellyfin-plugin-mergeversions/blob/10.11.0.1/Jellyfin.Plugin.MergeVersions/Api/MergeVersionsController.cs)
· [Plugin 12.0.0 controller](https://github.com/danieladov/jellyfin-plugin-mergeversions/blob/12.0.0/Jellyfin.Plugin.MergeVersions/Api/MergeVersionsController.cs)
· [Plugin 12.0.1 controller](https://github.com/danieladov/jellyfin-plugin-mergeversions/blob/12.0.1/Jellyfin.Plugin.MergeVersions/Api/MergeVersionsController.cs)

## videos merge-episodes

Merge eligible episode versions across the entire library.

```bash
jf videos merge-episodes --confirm [-f format]
```

Output type: `message`

## videos merge-movies

Merge eligible movie versions across the entire library.

```bash
jf videos merge-movies --confirm [-f format]
```

Output type: `message`

## videos split-episodes

Split eligible merged episode versions across the entire library.

```bash
jf videos split-episodes --confirm [-f format]
```

Output type: `message`

## videos split-movies

Split eligible merged movie versions across the entire library.

```bash
jf videos split-movies --confirm [-f format]
```

Output type: `message`

---

## plugins enable

Enable a previously disabled plugin.

```bash
jf plugins enable <pluginId> <version> [-f format]
```

Output type: `message`

## plugins disable

Disable a plugin without uninstalling it.

```bash
jf plugins disable <pluginId> <version> [-f format]
```

Output type: `message`

---

## users forgot-password

Initiate the forgot password flow for a user. This generates a PIN file on the server that an admin can use.

```bash
jf users forgot-password <username> [-f format]
```

Output type: `forgot_password`

Fields: `action`, `pin_file`, `pin_expires`

## users redeem-pin

Redeem a forgot-password PIN to reset a user account.

```bash
jf users redeem-pin <pin> [-f format]
```

Output type: `pin_redeemed`

Fields: `success`, `users_reset`

---

## library media-folders

List media folders (top-level library items as seen by users).

```bash
jf library media-folders [--include-hidden] [-f format]
```

Output type: `items`

## library physical-paths

List the physical filesystem paths registered on the Jellyfin server.

```bash
jf library physical-paths [-f format]
```

Output type: `physical_paths`

---

## playlists instant-mix

Generate an instant mix based on the songs in a playlist.

```bash
jf playlists instant-mix <playlistId> [--limit <n>] [-f format]
```

| Option | Description |
|--------|-------------|
| `--limit <n>` | Max number of items to return (default: 50) |

Output type: `items`

---

## livetv-admin

Administrative commands for Live TV tuner management, recording schedules, and EPG provider configuration.

### livetv-admin timer-defaults

Get default values for creating a new timer (optionally for a specific program).

```bash
jf livetv-admin timer-defaults [--program <programId>] [-f format]
```

Output type: `item`

### livetv-admin update-timer

Update an existing timer.

```bash
jf livetv-admin update-timer <timerId> [--channel <id>] [--name <name>] [--start <date>] [--end <date>] [--pre-padding <secs>] [--post-padding <secs>] [-f format]
```

Output type: `message`

### livetv-admin create-series-timer

Create a series timer (recurring recording schedule).

```bash
jf livetv-admin create-series-timer --channel <id> --name <name> [--record-any-time] [--record-any-channel] [--record-new-only] [--pre-padding <secs>] [--post-padding <secs>] [-f format]
```

| Option | Description |
|--------|-------------|
| `--channel <id>` | Channel ID (required) |
| `--name <name>` | Timer name (required) |
| `--record-any-time` | Record at any time of day |
| `--record-any-channel` | Record on any channel |
| `--record-new-only` | Only record new episodes |
| `--pre-padding <secs>` | Pre-padding seconds (default: 60) |
| `--post-padding <secs>` | Post-padding seconds (default: 300) |

Output type: `message`

### livetv-admin add-tuner-host

Add a tuner host device (HDHomeRun, M3U, etc.).

```bash
jf livetv-admin add-tuner-host --url <url> --type <type> [--name <name>] [--tuner-count <n>] [--allow-hw-transcode] [-f format]
```

| Option | Description |
|--------|-------------|
| `--url <url>` | Tuner device URL (required) |
| `--type <type>` | Tuner type: `HdHomerun`, `M3U`, etc. (required) |
| `--name <name>` | Friendly display name |
| `--tuner-count <n>` | Number of tuners (default: 2) |
| `--allow-hw-transcode` | Allow hardware transcoding |

Output type: `tuner_host`

### livetv-admin delete-tuner-host

Delete a tuner host by ID.

```bash
jf livetv-admin delete-tuner-host <id> --force [-f format]
```

Output type: `message`

### livetv-admin reset-tuner

Reset a tuner device.

```bash
jf livetv-admin reset-tuner <tunerId> [-f format]
```

Output type: `message`

### livetv-admin add-listing-provider

Add an EPG/program guide listings provider (SchedulesDirect, XmlTV, etc.).

```bash
jf livetv-admin add-listing-provider --type <type> [--listings-id <id>] [--username <u>] [--password <p>] [--zip <zip>] [--country <code>] [--path <path>] [-f format]
```

| Option | Description |
|--------|-------------|
| `--type <type>` | Provider type: `SchedulesDirect`, `XmlTv` (required) |
| `--listings-id <id>` | Listings/headend ID |
| `--username <u>` | Provider username |
| `--password <p>` | Provider password |
| `--zip <zip>` | ZIP/postal code for SchedulesDirect |
| `--country <code>` | Country code |
| `--path <path>` | Local file path (for XmlTv) |

Output type: `listing_provider`

### livetv-admin delete-listing-provider

Delete a listings provider by ID.

```bash
jf livetv-admin delete-listing-provider <id> --force [-f format]
```

Output type: `message`

### livetv-admin channel-mapping-options

Get available channel mapping options for a listings provider.

```bash
jf livetv-admin channel-mapping-options [--provider <providerId>] [-f format]
```

Output type: `channel_mapping_options`

Fields: `provider_name`, `tuner_channels`, `provider_channels`, `mappings`

### livetv-admin set-channel-mappings

Configure channel mappings between tuner channels and provider channels.

```bash
jf livetv-admin set-channel-mappings --provider <id> --mappings '<json>' [-f format]
```

`--mappings` accepts a JSON array: `'[{"tunerChannelId":"ch1","providerChannelId":"pch1"}]'`

Output type: `message`

---

## usage-stats

Playback usage statistics from the **PlaybackReportingActivity plugin** (must be installed separately).

### usage-stats play-activity

Get playback activity stats over time (plays per user per day).

```bash
jf usage-stats play-activity [--days <number>] [--end-date <YYYY-MM-DD>] [--filter <userId>] [--data-type <type>]
```

Output type: `play_activity`

### usage-stats user-activity

Get per-user activity summary report.

```bash
jf usage-stats user-activity [--days <number>] [--end-date <YYYY-MM-DD>] [--filter <userId>]
```

Output type: `user_activity`

### usage-stats hourly

Get playback counts by hour of day.

```bash
jf usage-stats hourly [--days <number>] [--end-date <YYYY-MM-DD>] [--filter <userId>] [--data-type <type>]
```

Output type: `hourly_report`

### usage-stats breakdown

Get breakdown report by media attribute. Common types: `MediaType`, `AudioCodec`, `VideoCodec`, `VideoResolution`, `SubtitleCodec`, `StreamType`.

```bash
jf usage-stats breakdown <type> [--days <number>] [--end-date <YYYY-MM-DD>] [--filter <userId>]
```

Output type: `breakdown_<type>`

### usage-stats movies

Get most-played movies report.

```bash
jf usage-stats movies [--days <number>] [--end-date <YYYY-MM-DD>] [--filter <userId>]
```

Output type: `movies_report`

Fields: `label`, `count`, `time`

### usage-stats tv-shows

Get most-played TV shows report.

```bash
jf usage-stats tv-shows [--days <number>] [--end-date <YYYY-MM-DD>] [--filter <userId>]
```

Output type: `tv_shows_report`

### usage-stats duration-histogram

Get histogram of session durations.

```bash
jf usage-stats duration-histogram [--days <number>] [--end-date <YYYY-MM-DD>] [--filter <userId>] [--data-type <type>]
```

Output type: `duration_histogram`

### usage-stats users

List users tracked by the playback reporting plugin.

```bash
jf usage-stats users
```

Output type: `usage_users`

Fields: `name`, `id`, `in_list`

### usage-stats type-filters

List available media type filters for reports.

```bash
jf usage-stats type-filters
```

Output type: `type_filters`

### usage-stats user-items

Get individual playback items for a specific user on a specific date.

```bash
jf usage-stats user-items <userId> <date>
```

`<date>` format: `YYYY-MM-DD`

Output type: `user_items`

---

## New discover instant mix commands

### discover artist-mix

Get an instant mix queue based on an artist.

```bash
jf discover artist-mix <artistId> [--limit <number>]
```

Output type: `items`

### discover genre-mix

Get an instant mix queue based on a music genre name.

```bash
jf discover genre-mix <genreName> [--limit <number>]
```

Output type: `items`

### discover playlist-mix

Get an instant mix queue based on a playlist.

```bash
jf discover playlist-mix <playlistId> [--limit <number>]
```

Output type: `items`

---

## New sessions playback reporting commands

### sessions report-start

Report that a client has started playing an item (used for playback tracking).

```bash
jf sessions report-start <itemId> [--media-source <id>] [--audio-stream <index>] [--subtitle-stream <index>] [--position <ticks>]
```

Output type: `message`

### sessions report-progress

Report current playback position for an actively playing item.

```bash
jf sessions report-progress <itemId> [--media-source <id>] [--position <ticks>] [--paused] [--muted]
```

Output type: `message`

### sessions report-stopped

Report that a client has stopped playing an item.

```bash
jf sessions report-stopped <itemId> [--media-source <id>] [--position <ticks>]
```

Output type: `message`

### sessions ping-playback

Ping an active transcoding/playback session to prevent it from timing out.

```bash
jf sessions ping-playback <playSessionId>
```

Output type: `message`

---

## New users commands

### users update-display-prefs

Update display preferences for a library view (sort order, view type, etc.).

```bash
jf users update-display-prefs <prefsId> [--sort-by <field>] [--sort-order <order>] [--view-type <type>] [--index-by <field>] [--client <name>] [--user <userId>]
```

Options:
- `--sort-by` — Sort field: `SortName`, `DateCreated`, `PremiereDate`, `CommunityRating`, etc.
- `--sort-order` — `Ascending` or `Descending`
- `--view-type` — Display mode: `Poster`, `Thumb`, `List`, `Banner`
- `--index-by` — Index grouping: `None`, `ProductionYear`, `Genre`
- `--remember-sorting` / `--no-remember-sorting` — Persist sort preference
- `--remember-indexing` / `--no-remember-indexing` — Persist index preference

Output type: `message`

> Use `jf users views` to find view IDs, then `jf users display-prefs <id>` to inspect current settings.

---

## New v8 commands (metadata, fonts, live streams, alternate sources)

### items metadata-editor

Get metadata editor information for an item (external IDs, content type options, lock status).

```bash
jf items metadata-editor <itemId>
```

Output type: `metadata_editor`

Useful for inspecting which external ID providers are configured for an item, or checking whether metadata is locked.

---

### library available-options

Get all available options for creating and configuring libraries (supported metadata scrapers, image fetchers, subtitle downloaders, etc.).

```bash
jf library available-options
```

Output type: `library_options`

---

### system metadata-options

Get the default metadata options configured on the server (disabled metadata fetchers, disabled image fetchers, etc.).

```bash
jf system metadata-options
```

Output type: `metadata_options`

### system update-config

Replace the full server application configuration using `POST /System/Configuration`.
This requires elevated credentials. Export the current JSON, edit the intended fields,
and send back the whole object using `--data` or stdin. A partial object can reset omitted
values to server defaults.

```bash
jf system config --format json > server-config.json
# After editing server-config.json:
jf system update-config < server-config.json
```

The Jellyfin 10.11.11 model and the Jellyfin 12.4.0 stable schema declare
`MetadataPath`. Older saved JSON may also contain `MetadataNetworkPath`.
The CLI forwards all fields from supplied JSON, including that legacy field and
any other server-returned fields. Jellyfin interprets the submitted object.

[Jellyfin 10.11.11 configuration controller](https://github.com/jellyfin/jellyfin/blob/v10.11.11/Jellyfin.Api/Controllers/ConfigurationController.cs)
· [Jellyfin 10.11.11 configuration model](https://github.com/jellyfin/jellyfin/blob/v10.11.11/MediaBrowser.Model/Configuration/ServerConfiguration.cs)
· [Jellyfin 12.4.0 stable OpenAPI](https://api.jellyfin.org/openapi/jellyfin-openapi-stable.json)

### system update-config-section

Update a named server configuration section (POST /System/Configuration/{key}). Accepts JSON via `--data` or stdin.

```bash
jf system update-config-section network --data '{"EnableUpnP": false}'
jf system update-config-section encoding --data '{"HardwareAccelerationType": "nvenc"}'
```

> ⚠️ Admin only. Available section keys: `network`, `encoding`, `dlna`, `metadata`, `branding`, etc.

---

### fonts list

List all fallback subtitle fonts installed on the server.

```bash
jf fonts list
```

Output type: `fallback_fonts`

Fields: `name`, `filename`, `size` (bytes), `created` (date)

### fonts get

Download a fallback font file from the server.

```bash
jf fonts get <name> [--output <path>]
```

- `--output` — Save path (defaults to the font name)

Output type: `font_downloaded`

---

### live-streams open

Open a live media stream (direct media source). Returns the media source ID for use in playback.

```bash
jf live-streams open [--token <openToken>] [--item <itemId>] [--session <playSessionId>] [--bitrate <bps>] [--direct-play] [--direct-stream]
```

Output type: `live_stream_opened`

Fields: `media_source_id`, `media_source`

### live-streams close

Close an open live stream by its ID.

```bash
jf live-streams close <liveStreamId>
```

Output type: `message`

---

### sessions set-viewing

Tell a remote session what content it is currently viewing (for Now Playing overlays).

```bash
jf sessions set-viewing <sessionId> <itemId>
```

Output type: `message`

### sessions general-command

Send a general client command to a remote session. Common commands: `GoHome`, `GoToSettings`, `MoveUp`, `MoveDown`, `MoveLeft`, `MoveRight`, `Select`, `Back`, `DisplayContent`, `PlayState`, `TakeScreenshot`.

```bash
jf sessions general-command <sessionId> <command> [--args '{"key":"value"}']
```

- `--args` — JSON object of command arguments (e.g. `{"ItemId":"abc","ItemType":"Movie"}`)

Output type: `message`

---

### userdata update

Update user data for an item directly (position, play count, favorite state, rating).

```bash
jf userdata update <itemId> [--favorite true/false] [--played true/false] [--play-count <n>] [--position <ticks>] [--rating <0-10>] [--user <userId>]
```

Output type: `user_item_data`

---

### users view-grouping

Get the available library grouping/merging options for a user's views.

```bash
jf users view-grouping [--user <userId>]
```

Output type: `view_grouping_options`

Fields: `name`, `id`

## genres

Manage content genres.

### genres list

List all content genres.

```bash
jf genres list [--parent <id>] [--limit <number>] [--sort <field>] [--order <dir>]
```

| Option | Description |
|--------|-------------|
| `--parent <id>` | Filter to a parent library |
| `--limit <number>` | Maximum results (default: 100) |
| `--sort <field>` | Sort field (default: SortName) |
| `--order <dir>` | Sort order: Ascending or Descending (default: Ascending) |

Output type: `items`

### genres get

Get a genre by name.

```bash
jf genres get <name>
```

Output type: `item`

---

## studios

Manage production studios.

### studios list

List all studios.

```bash
jf studios list [--parent <id>] [--limit <number>]
```

| Option | Description |
|--------|-------------|
| `--parent <id>` | Filter to a parent library |
| `--limit <number>` | Maximum results (default: 100) |

Output type: `items`

### studios get

Get a studio by name.

```bash
jf studios get <name>
```

Output type: `item`

---

## persons

Manage persons (actors, directors, writers, etc.).

### persons list

List all persons.

```bash
jf persons list [--parent <id>] [--limit <number>] [--offset <number>] [--search <term>] [--name-starts-with <value>] [--name-less-than <value>] [--name-starts-with-or-greater <value>]
```

| Option | Description |
|--------|-------------|
| `--parent <id>` | Filter to a parent library |
| `--limit <number>` | Maximum results (default: 100) |
| `--offset <number>` | Start index (default: 0) |
| `--search <term>` | Search by name on the server |
| `--name-starts-with <value>` | Filter names by prefix (Jellyfin 12+) |
| `--name-less-than <value>` | Filter names before a value (Jellyfin 12+) |
| `--name-starts-with-or-greater <value>` | Filter names at or after a prefix (Jellyfin 12+) |

Output type: `items`

### persons get

Get a person by name.

```bash
jf persons get <name>
```

Output type: `item`

---

## clientlog

Send client-side log entries to the Jellyfin server.

### clientlog send

Send a log entry to the server.

```bash
jf clientlog send [--message <text>] [--level <level>] [--name <name>]
```

| Option | Description |
|--------|-------------|
| `--message <text>` | Log message (default: "jellyfin-cli log entry") |
| `--level <level>` | Log level: Debug, Information, Warning, Error (default: Information) |
| `--name <name>` | Logger name (default: "jellyfin-cli") |

Output type: `message`

---

## trailers

Browse trailers from a dedicated Trailers library (if configured on the server).

### trailers list

List trailers from the Trailers library.

```bash
jf trailers list [--limit <number>] [--offset <number>] [--sort <fields>] [--order <directions>] [--audio-languages <codes>] [--subtitle-languages <codes>]
```

| Option | Description |
|--------|-------------|
| `--limit <number>` | Maximum results (default: 50) |
| `--offset <number>` | Start index (default: 0) |
| `--sort <fields>` | ItemSortBy fields, comma-separated |
| `--order <directions>` | `Ascending` or `Descending`, comma-separated |
| `--audio-languages <codes>` | Audio languages (comma-separated; Jellyfin 12+) |
| `--subtitle-languages <codes>` | Subtitle languages (comma-separated; Jellyfin 12+) |

Output type: `items`

Accepted trailer sort fields are `Default`, `AiredEpisodeOrder`, `Album`, `AlbumArtist`, `Artist`,
`DateCreated`, `OfficialRating`, `DatePlayed`, `PremiereDate`, `StartDate`, `SortName`, `Name`,
`Random`, `Runtime`, `CommunityRating`, `ProductionYear`, `PlayCount`, `CriticRating`, `IsFolder`,
`IsUnplayed`, `IsPlayed`, `SeriesSortName`, `VideoBitRate`, `AirTime`, `Studio`,
`IsFavoriteOrLiked`, `DateLastContentAdded`, `SeriesDatePlayed`, `ParentIndexNumber`, and
`IndexNumber`.

### trailers similar

Get items similar to a trailer.

```bash
jf trailers similar <itemId> [--limit <number>]
```

Output type: `items`

---

## backup manifest

### backup manifest

Get the manifest of an existing backup archive (shows its contents/version).

```bash
jf backup manifest <backupPath>
```

| Argument | Description |
|----------|-------------|
| `backupPath` | Full path to the backup archive file on the server |

Output type: `backup_manifest`

---

## library-notify

Webhook-style notification commands that tell Jellyfin a file has changed on disk,
triggering a targeted rescan without a full library scan. Useful in CI/CD pipelines.

### library-notify media-updated

Notify that a media file has been modified.

```bash
jf library-notify media-updated [--path <path>]
```

### library-notify movies-added

Notify that new movie files have been added.

```bash
jf library-notify movies-added [--path <path>]
```

### library-notify movies-updated

Notify that existing movie files have changed.

```bash
jf library-notify movies-updated [--path <path>]
```

### library-notify series-added

Notify that a new TV series directory has been added.

```bash
jf library-notify series-added [--path <path>]
```

### library-notify series-updated

Notify that an existing TV series directory has changed.

```bash
jf library-notify series-updated [--path <path>]
```

All `library-notify` commands output type: `message`

---

## plugins-ext

Commands for optional Jellyfin plugins. Commands will return an error if the
corresponding plugin is not installed on the server.

### Meilisearch plugin

```bash
jf plugins-ext meilisearch status        # Get plugin status
jf plugins-ext meilisearch reconnect     # Reconnect to Meilisearch
jf plugins-ext meilisearch reindex       # Trigger full reindex
```

### TMDb plugin

```bash
jf plugins-ext tmdb config               # Get TMDb client configuration
jf plugins-ext tmdb refresh-boxsets      # Refresh TMDb box set collections
```

### Telegram notifier plugin

```bash
jf plugins-ext telegram test             # Send a test Telegram notification
```

### InfuseSync plugin (Infuse iOS/tvOS client)

```bash
jf plugins-ext infusesync checkpoint-create              # Create checkpoint
jf plugins-ext infusesync checkpoint-sync <id>           # Start sync
jf plugins-ext infusesync checkpoint-removed <id>        # Get removed items
jf plugins-ext infusesync checkpoint-updated <id>        # Get updated items
jf plugins-ext infusesync checkpoint-userdata <id>       # Get user data
jf plugins-ext infusesync user-folders [userId]          # Get user folders
```

All `plugins-ext` commands output type: `message` or plugin-specific toon output.

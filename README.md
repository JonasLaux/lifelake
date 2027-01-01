# LifeLake

LifeLake is a local MCP gateway. Give your agent one server and choose which accounts it can read.

When your agent calls `hevy.list_workouts`, LifeLake starts the Hevy connector. The connector fetches one page from Hevy and returns it to the agent. Ask again and you get a fresh request. If Hevy is offline, you get an error.

LifeLake saves connector settings only. It has no database, response cache or background sync.

![LifeLake showing the Hevy connector and its two MCP tools](docs/admin.png)

## Connectors

| Connector | What your agent can read | Environment variable |
| --- | --- | --- |
| [Bluesky](connectors/bluesky/) | Public profiles and author feeds | None |
| [Garmin](connectors/garmin/) | Activities, individual activity details and daily summaries | [`GARMIN_ACCESS_TOKEN`](https://developer.garmin.com/gc-developer-program/personal/personal-faq/) |
| [Hevy](connectors/hevy/) | Workout history and individual workouts | [`HEVY_API_KEY`](https://developers.hevy.com/authentication) |
| [Withings](connectors/withings/) | Measurements over a time range | [`WITHINGS_ACCESS_TOKEN`](https://developer.withings.com/api-reference/) |
| [X](connectors/x/) | Profile, posts, mentions, home timeline and bookmarks | [`X_ACCESS_TOKEN`](connectors/README.md#connect-x) |
| [YNAB](connectors/ynab/) | Plans and their accounts | [`YNAB_ACCESS_TOKEN`](https://api.ynab.com/) |

Each folder is an independent Blood package. Building a connector leaves it disabled until you add a source. [X charges for API reads](https://docs.x.com/x-api/getting-started/pricing).

## Try it without an account

Install [Blood 0.0.28](https://github.com/anomalyco/blood/releases/tag/v0.0.28). From the repository root, build the gateway, the browser admin and Bluesky.

```sh
blood build -o lifelake
blood build lifelake.admin.main -o lifelake-admin
(cd connectors/bluesky && blood build -o bluesky)
./lifelake-admin
```

1. Open the private link printed in your terminal.
2. Choose **Add source → Bluesky**. Review the prefilled settings and save.
3. Open **bluesky.get_profile**, enter `{"actor":"bsky.app"}` and click **Run tool**.

You can close the admin now. The gateway runs independently.

## Connect an agent

Register the absolute path to `lifelake` as a stdio MCP server. For clients that use `mcpServers`, the entry looks like this.

```json
{
  "mcpServers": {
    "lifelake": { "command": "/absolute/path/to/lifelake" }
  }
}
```

Try asking *“What did bsky.app post most recently?”* LifeLake reads the tool definitions at startup and only runs an executable when someone calls one of its tools. Restart your MCP session after changing sources or tool definitions.

## Add another source

Build the connector you want. For example, to add Hevy, run this from the repository root.

```sh
(cd connectors/hevy && blood build -o hevy)
```

Set `HEVY_API_KEY` in the environment your MCP client gives LifeLake. To try the tools in the admin, start it with that variable set too. The form takes variable names only.

Choose **Add source → Hevy** or edit `lifelake.json` beside the binary. Paths resolve relative to the config file. Set `LIFELAKE_CONFIG` in both programs to use another file.

```json
{
  "sources": {
    "bluesky": { "command": "./connectors/bluesky/bluesky" },
    "hevy": { "command": "./connectors/hevy/hevy", "env": ["HEVY_API_KEY"] }
  }
}
```

Your [Garmin Personal API key](https://developer.garmin.com/gc-developer-program/personal/personal-faq/) must first be exchanged for an access token. Garmin and Withings expect current access tokens. LifeLake leaves token renewal to you.

See the [connector guide](connectors/README.md) for all tool names, example arguments and the interface for your own executable.

## What has access

- Only install trusted, read-only connectors. They run with your OS permissions. Every connected agent can call every configured tool.
- LifeLake never writes tool arguments or results to disk. Your MCP client, connectors and providers may keep their own history.
- The admin listens on `127.0.0.1:7463`. Keep the launch link private because it allows local programs to be configured and run.

## Upgrading

If you used Hevy under `examples/`, rebuild it under `connectors/` and change its executable path to `./connectors/hevy/hevy`.

If you used the archive version, rebuild both binaries and replace JSON Lines exporters with live tools. LifeLake ignores the old `refresh_seconds` setting and leaves any existing `.lifelake/records.sqlite` untouched.

## Tests

```sh
blood check && blood test && blood lint
for dir in connectors/*/; do
  (cd "$dir" && blood check && blood test && blood lint) || break
done
```

# LifeLake

LifeLake is a local MCP gateway. Give your agent one server and plug in the sources you want it to read.

When an agent calls `hevy.list_workouts`, LifeLake starts the Hevy connector. The connector fetches one page from Hevy and returns it to the agent. Ask again and you get a fresh request. If Hevy is offline, you get an error.

LifeLake saves connector settings only. It has no database, response cache or background sync.

![LifeLake showing the two tools declared by the Hevy connector](docs/admin.png)

## Try it without an account

Install [Blood 0.0.28](https://github.com/anomalyco/blood/releases/tag/v0.0.28). From the repository root, build the gateway and the optional browser admin.

```sh
blood build -o lifelake
blood build lifelake.admin.main -o lifelake-admin
```

Here's a complete connector for a Unix machine. It reads the system clock.

```sh
cat > clock <<'SH'
#!/bin/sh
[ "$LIFELAKE_TOOL" = now ] && [ "$LIFELAKE_ARGUMENTS" = '{}' ] || exit 2
/bin/date -u '+{"utc":"%Y-%m-%dT%H:%M:%SZ"}'
SH
chmod +x clock

cat > clock.tools.json <<'JSON'
[
  {
    "name": "now",
    "description": "Get the current UTC time.",
    "inputSchema": { "type": "object", "additionalProperties": false }
  }
]
JSON

./lifelake-admin
```

Open the private link printed in your terminal. Choose **Add source**, name it `clock`, enter `./clock` as the executable and leave the environment field empty. Open **clock.now** and click **Run tool**. Wait a second and run it again to see the time change.

You can close the admin now. The gateway runs independently.

## Connect your agent

Register the absolute path to `lifelake` as a stdio MCP server. For clients that use `mcpServers`, the entry looks like this.

```json
{
  "mcpServers": {
    "lifelake": { "command": "/absolute/path/to/lifelake" }
  }
}
```

Ask your agent to call `clock.now`. LifeLake reads the tool definitions at startup and only runs an executable when someone calls one of its tools. Restart the MCP session after changing sources or tool definitions.

## Add Hevy

Build the [connector](examples/hevy/main.blood) and get a [Hevy API key](https://developers.hevy.com/authentication).

```sh
(cd examples/hevy && blood build -o hevy)
```

Set `HEVY_API_KEY` in the environment your MCP client gives LifeLake. To try the tools in the admin, start it with that variable set too. The config stores the variable name only.

Add the source in the admin or use [lifelake.example.json](lifelake.example.json) as your starting config.

| Tool | Example arguments | Live result |
| --- | --- | --- |
| `hevy.list_workouts` | `{"page":1,"pageSize":5}` | One [page of workouts](https://developers.hevy.com/docs), up to 10 per call |
| `hevy.get_workout` | `{"id":"…"}` | One workout by ID from the list |

## Write a connector

Pair an executable with a file named `<executable>.tools.json`. The [Hevy manifest](examples/hevy/hevy.tools.json) shows how to declare multiple tools. The source name comes from config, so two accounts can use the same executable under different names.

1. Declare each tool's name, description and object input schema. Use letters, digits, underscores or hyphens in source and tool names.
2. On each call, LifeLake runs the executable once with no arguments. It supplies `LIFELAKE_TOOL` (the name after the dot), `LIFELAKE_ARGUMENTS` (a JSON object) and the environment variables listed for that source.
3. Validate the arguments in the connector. Write one UTF-8 JSON value to stdout and exit zero. Exit 2 for invalid arguments or another nonzero code for a failed request. LifeLake discards stderr.

Arguments are limited to 64 KiB, connector output to 8 MiB and runtime to 120 seconds.

## What stays on disk

The admin edits `lifelake.json` beside the binary. Paths resolve relative to the config file. Set `LIFELAKE_CONFIG` in both processes to use a different file.

```json
{
  "sources": {
    "clock": { "command": "./clock" },
    "hevy": { "command": "./examples/hevy/hevy", "env": ["HEVY_API_KEY"] }
  }
}
```

LifeLake never writes tool arguments or results to disk. Your MCP client, connectors and providers may keep their own history.

Only install trusted, read-only connectors. They run with your OS permissions, and every connected agent can call every configured tool. The admin listens on `127.0.0.1:7463`. Keep its launch link private because it allows local programs to be configured and run.

**Upgrading from the archive version?** Rebuild both binaries and your connectors. Replace JSON Lines exporters with the tool interface above. LifeLake ignores the old `refresh_seconds` setting and leaves any existing `.lifelake/records.sqlite` untouched.

## Tests

```sh
blood check && blood test && blood lint
(cd examples/hevy && blood check && blood test && blood lint)
```

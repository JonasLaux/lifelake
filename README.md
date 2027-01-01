# LifeLake

LifeLake is a local MCP server for personal data. It runs small programs you choose, stores their output in SQLite, and gives your agent three read-only tools to explore it.

The [Hevy connector](examples/hevy/main.blood) fetches workouts. A shell script can do the same for your notes. Both can run under one MCP server, and each keeps its own data format.

![LifeLake showing a journal source and its collections using sample data](docs/admin.png)

## Try it without an API key

Install [Blood 0.0.28](https://github.com/anomalyco/blood/releases/tag/v0.0.28). From a fresh checkout, build the MCP server and the optional browser UI.

```sh
blood build -o lifelake
blood build lifelake.admin.main -o lifelake-admin
```

Here's a complete connector. It prints a single note every time it runs.

```sh
cat > export-notes <<'SH'
#!/bin/sh
echo '{"collection":"notes","id":"n1","data":{"title":"Field notes","tags":["ideas"]}}'
SH
chmod +x export-notes
./lifelake-admin
```

Open the private link printed in your terminal. Choose **Add source**, name it `journal`, and enter `./export-notes` as the executable. Leave the environment field empty. Save, click **Sync now**, and open **notes** to see the record.

Change the title in the script and sync again. You'll still have one note. LifeLake updates records by source, collection and ID. If a later run omits a record, the saved copy stays.

## Connect an agent

Register the absolute path to `lifelake` as a stdio MCP server. For clients that use `mcpServers`, the entry looks like this.

```json
{
  "mcpServers": {
    "lifelake": { "command": "/absolute/path/to/lifelake" }
  }
}
```

Try asking *“Which notes in my journal are tagged ideas?”* The agent can discover the collection, inspect a sample, then read the records and filter them itself.

| Tool | What it returns |
| --- | --- |
| `list_collections()` | Source, collection, record count and most recent record sync |
| `describe_collection(source, collection)` | One sample and its top-level fields |
| `read_records(source, collection, id?, offset?, limit?)` | Records in ID order, optionally filtered by exact ID. Pages default to 10 records, up to 50. |

The MCP server syncs sources in sequence at startup, then waits an hour between rounds by default. Reads use the local archive, so they still work if a source goes offline. The admin app can stay closed.

## Use Hevy

Build the [example](examples/hevy/) and get a [Hevy API key](https://developers.hevy.com/authentication).

```sh
(cd examples/hevy && blood build -o hevy)
```

Add a source named `hevy` with executable `./examples/hevy/hevy` and environment variable name `HEVY_API_KEY`. Supply the value to the process that runs the sync. Set it in your MCP client's environment for scheduled syncs and in the admin app's environment for manual syncs.

The connector fetches every page of workouts on each run. Each record uses the workout ID and retains the original workout object.

## Write a connector

LifeLake runs an executable directly, with no arguments. Write one UTF-8 JSON object per line to stdout. Use nonempty strings for `collection` and `id`, and a JSON object for `data`. Send diagnostics to stderr.

A malformed record, nonzero exit, timeout (120 seconds) or output above 64 MiB rejects the whole batch for that source. The previous records remain available.

The admin edits `lifelake.json` beside the binary. You can also edit it by hand. Here's the config for both examples.

```json
{
  "refresh_seconds": 3600,
  "sources": {
    "journal": { "command": "./export-notes" },
    "hevy": { "command": "./examples/hevy/hevy", "env": ["HEVY_API_KEY"] }
  }
}
```

Paths resolve relative to the config file. Set `LIFELAKE_CONFIG` to use another file. Restart running MCP sessions after changing the config.

## What has access

- **Connectors** run with your OS permissions. LifeLake passes only the environment variables listed for each one. Review a connector before running it.
- **Agents** can read every configured source. For separate archives, use configs in separate directories.
- **The admin link** lets its holder read records and run local programs. Keep it private. The server listens on `127.0.0.1:7463` and creates a new link each time it starts.
- **The archive** lives in `.lifelake/records.sqlite` beside the config and is unencrypted. Removing a source hides its records. Adding the same source name back makes them visible again.

## Tests

```sh
blood check && blood test && blood lint
(cd examples/hevy && blood check && blood test && blood lint)
```

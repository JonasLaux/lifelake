# LifeLake

LifeLake is a self-hosted MCP gateway for one person. Connect your accounts once, then give your agents a single endpoint.

When your agent calls `hevy.list_workouts`, LifeLake starts the Hevy connector. The connector fetches one page from Hevy and returns it to the agent. Ask again and you get a fresh request. If Hevy is offline, you get an error.

LifeLake keeps connection settings and encrypted credentials. It has no database, response cache or background sync.

![LifeLake showing the Hevy connector and its two MCP tools](docs/admin.png)

## Run with Docker

Run these commands from a checkout with Docker Compose and OpenSSL installed.

```sh
./setup.sh
docker compose up -d --build
```

Open [the admin](http://127.0.0.1:7463) and paste `LIFELAKE_ADMIN_TOKEN` from your local `.env`. Choose **Add source → Bluesky → Connect** for a test without an account. Open `bluesky.get_profile` and run it with `{"actor":"bsky.app"}`.

After connecting a source, choose **Streamable HTTP** in your agent and enter `http://127.0.0.1:7463/mcp`. Set the `Authorization` header to `Bearer <LIFELAKE_MCP_TOKEN>` using the separate MCP token from `.env`. Never give the agent the admin token or master key. All agents using that MCP token can read every connected source.

### Run on a remote server

Compose publishes the port on the server's loopback interface. For a private setup, run this on your laptop and keep it open while using the local addresses above.

```sh
ssh -N -L 127.0.0.1:7463:127.0.0.1:7463 user@your-server
```

For a domain, set `LIFELAKE_ORIGIN=https://life.example.com` in `.env` and proxy that HTTPS origin to `127.0.0.1:7463` on the server. Preserve the original Host and Authorization headers. Keep the admin behind your private network when possible. Disable request logging for callback query strings, sensitive headers and bodies. Use `https://life.example.com/mcp` for the agent. After changing `.env`, run `docker compose up -d`.

### Connect accounts

In **Add source**, choose a connector. For OAuth, register an app with the provider and copy the exact callback URL shown into its settings. Paste the client ID and, when requested, the client secret into LifeLake. Click **Sign in**. LifeLake saves the app credentials in the encrypted vault with that source after sign-in succeeds. No restart is needed.

If you already set app credentials in `.env`, **Sign in with the server app** keeps using them. Choose **Sign in with another app** to paste separate credentials for this source. Leave existing variables in place for connections that still use them to renew access.

| Connector | One-time setup |
| --- | --- |
| [X](https://docs.x.com/fundamentals/authentication/oauth-2-0/authorization-code) | Create a Native App with PKCE and paste its client ID. LifeLake requests posts, users, bookmarks and offline access. [API reads cost money](https://docs.x.com/x-api/getting-started/pricing). |
| [Withings](https://developer.withings.com/developer-guide/v3/integration-guide/public-health-data-api/get-access/oauth-web-flow/) | Paste the client ID and secret for measurements. |
| [YNAB](https://api.ynab.com/#oauth-applications) | Paste the client ID and secret. LifeLake asks for read-only access. |
| [Hevy](https://developers.hevy.com/authentication) | Use your personal API key or choose OAuth and paste the client ID and secret. Check [Hevy's integration terms](https://developers.hevy.com/terms). |
| [Garmin](https://developer.garmin.com/gc-developer-program/personal/personal-faq/) | Enter your Garmin Connect Personal API key. LifeLake exchanges it for short-lived access tokens until the key expires. |
| [Bluesky](https://bsky.network/docs/api-directory/) | Public reads need no credentials. |

LifeLake renews expiring tokens on the next tool call. **Disconnect** deletes the local connection. Revoke the grant in your provider account too if you want to end access there.

### When a call fails

The admin and the agent see the same explanation. For example, when X reports an empty API credit balance, LifeLake returns this message.

```text
x.list_posts failed. HTTP 402 Payment Required (credits-depleted). The provider's API credit balance is empty.
```

For admin and HTTP MCP calls, run `docker compose logs --tail 50 lifelake`. For stdio, check the MCP client's captured stderr. Failed calls log the tool name and a short diagnosis. LifeLake keeps arguments, results, provider response bodies and credentials out of these logs.

### What survives a restart

- The Docker volume at `/data` holds `lifelake.json.vault`, an authenticated, encrypted file with source names and credentials. Keep the volume and the separate `LIFELAKE_MASTER_KEY` in `.env`. If you lose that key you must reconnect your accounts.
- The admin token stays in the current browser tab's session storage. Provider tokens stay on the server. Tool arguments and results are never archived by LifeLake.
- The server can enable only installed connectors. Install code you trust, since a connector runs with the server's OS permissions. For your own connector, see the [connector guide](connectors/README.md#write-a-connector).

## Connectors

| Connector | What your agent can read | Manual setup variable |
| --- | --- | --- |
| [Bluesky](connectors/bluesky/) | Public profiles and author feeds | None |
| [Garmin](connectors/garmin/) | Activities, individual activity details and daily summaries | [`GARMIN_ACCESS_TOKEN`](https://developer.garmin.com/gc-developer-program/personal/personal-faq/) |
| [Hevy](connectors/hevy/) | Workout history and individual workouts | [`HEVY_API_KEY`](https://developers.hevy.com/authentication) |
| [Withings](connectors/withings/) | Measurements over a time range | [`WITHINGS_ACCESS_TOKEN`](https://developer.withings.com/api-reference/) |
| [X](connectors/x/) | Profile, posts, mentions, home timeline and bookmarks | [`X_ACCESS_TOKEN`](connectors/README.md#connect-x) |
| [YNAB](connectors/ynab/) | Plans and their accounts | [`YNAB_ACCESS_TOKEN`](https://api.ynab.com/) |

Each folder is an independent Blood package. Docker builds them all. Only sources you enable become available to agents.

## Run locally with stdio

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

To paste credentials in the local admin, supply the same `LIFELAKE_MASTER_KEY` to both the admin and the stdio gateway and use the same config path. Without a master key the local admin keeps its executable and environment variable editor. It saves variable names only. You can close it after setup.

### Connect a stdio agent

Register the absolute path to `lifelake` as a stdio MCP server. For clients that use `mcpServers`, the entry looks like this.

```json
{
  "mcpServers": {
    "lifelake": { "command": "/absolute/path/to/lifelake" }
  }
}
```

Try asking *“What did bsky.app post most recently?”* LifeLake reads the tool definitions at startup and only runs an executable when someone calls one of its tools. Restart your MCP session after changing sources or tool definitions.

### Add a source manually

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

Your [Garmin Personal API key](https://developer.garmin.com/gc-developer-program/personal/personal-faq/) must first be exchanged for an access token. Garmin and Withings expect current access tokens. For manually supplied tokens you handle renewal.

See the [connector guide](connectors/README.md) for all tool names, example arguments and the interface for your own executable.

## What has access

- Only install trusted, read-only connectors. They run with your OS permissions. Every connected agent can call every configured tool.
- LifeLake never writes tool arguments or results to disk. Your MCP client, connectors and providers may keep their own history.
- The native admin defaults to `127.0.0.1:7463`. Keep the launch link private because it allows local programs to be configured and run.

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

# Connectors

A connector is a program that answers a tool call. A source is a named connection you add in the admin or define in `lifelake.json`. If you name the Hevy source `gym`, the agent sees `gym.list_workouts`.

Build just the connector you need, or run this from the repository root to build all bundled connectors.

```sh
for dir in connectors/*/; do
  (cd "$dir" && blood build -o "$(basename "$dir")") || break
done
```

In [the admin](../README.md#run-locally-with-stdio), choose **Add source**, select the connector and save. Start a new MCP session to see the tools.

## What to call

These examples use the default source names. Replace the sample IDs with values from the corresponding list call.

| Tool | Example arguments | Notes |
| --- | --- | --- |
| `bluesky.get_profile` | `{"actor":"bsky.app"}` | Public handle or DID |
| `bluesky.get_author_feed` | `{"actor":"bsky.app","limit":5}` | Pass the returned `cursor` for the next page |
| `garmin.list_activities` | `{"startDate":"2026-01-01","endDate":"2026-01-31"}` | Optional filters. The connector defaults to `start=0`, `limit=20` and caps pages at 100 |
| `garmin.get_activity` | `{"activityId":42}` | Numeric activity ID |
| `garmin.get_daily_summary` | `{"date":"2026-01-01"}` | One calendar day |
| `hevy.list_workouts` | `{"page":1,"pageSize":5}` | Up to 10 workouts per page |
| `hevy.get_workout` | `{"id":"workout-id"}` | One workout with its exercises and sets |
| `withings.list_measurements` | `{"startdate":1767225600,"enddate":1767311999,"meastype":1}` | Unix seconds. Omit `meastype` for all measurements. When `body.more` is 1, pass `body.offset` as `offset` |
| `x.get_me` | `{}` | Signed-in profile. Reuse `data.id` as a string |
| `x.list_posts` | `{"user_id":"42","max_results":5}` | Posts by this user, including replies and reposts |
| `x.list_mentions` | `{"user_id":"42"}` | Posts mentioning this user |
| `x.home_timeline` | `{"user_id":"42"}` | Signed-in user's home feed, newest first |
| `x.list_bookmarks` | `{"user_id":"42"}` | Signed-in user's saved posts |
| `ynab.list_plans` | `{}` | Plans accessible to the token |
| `ynab.list_accounts` | `{"plan_id":"plan-id"}` | Accounts for one plan |

For response fields and units, see the provider references for [Bluesky](https://docs.bsky.app/docs/api/app-bsky-feed-get-author-feed), [Garmin](https://developer.garmin.com/gc-developer-program/personal/swagger-docs/), [Hevy](https://developers.hevy.com/docs), [Withings](https://developer.withings.com/api-reference/), [X](https://docs.x.com/x-api/users/get-posts) and [YNAB](https://api.ynab.com/).

## Connect X

For Docker, follow [Connect accounts](../README.md#connect-accounts). For a manually supplied token in native mode, follow these steps.

1. Build with `(cd connectors/x && blood build -o x)` from the repository root.
2. Obtain an [OAuth 2.0 user access token](https://docs.x.com/fundamentals/authentication/oauth-2-0/authorization-code) with `tweet.read` and `users.read`. Add [`bookmark.read`](https://docs.x.com/x-api/posts/bookmarks/quickstart/bookmarks-lookup) only if you want bookmarks. An app-only bearer token cannot identify your account.
3. Set `X_ACCESS_TOKEN` in the environment of the admin and MCP client. Start both with a current token. This manual mode leaves renewal to you.
4. Choose **Add source → X**, save and restart your MCP session. Call [`x.get_me`](https://docs.x.com/x-api/users/lookup/quickstart/authenticated-lookup) once and use its `data.id` in place of `"42"` above.

[X bills by resource](https://docs.x.com/x-api/getting-started/pricing). Each tool makes one request. Feed calls default to 10 posts and skip author profiles unless you set `include_authors` to `true`. For another page, pass the previous response's `meta.next_token` as `pagination_token`.

## Write a connector

Start with [Bluesky](bluesky/main.blood) for a public API or [Hevy](hevy/main.blood) for one that needs a key. Each package owns its HTTP requests, input validation and tests. The gateway has no provider registry to edit.

```text
connectors/hevy/
  connector.json    # Admin label and environment variable names
  hevy.tools.json   # Tool names, descriptions and JSON input schemas
  main.blood        # Connector and tests
  package.blood
  package.lock
  hevy              # Local build output, ignored by Git
```

To appear in **Add source**, put a [connector.json](hevy/connector.json) in a folder beside the others. The admin uses the folder name as the default source name and executable filename. For a books connector, save this in `connectors/books/connector.json`.

```json
{ "label": "Books", "env": ["BOOKS_TOKEN"] }
```

The native admin would suggest `./connectors/books/books`. Save only variable names here. Supply their values in the environment of the process making calls.

### Add sign-in to a connector

The server reads `auth` from the installed `connector.json`. Set `kind` to `none` for public sources, `api_key` for a stored key, `key_exchange` for a key that mints a bearer token, or `oauth2` for browser authorization. For example, the following manifest lets the admin collect a key for Books.

```json
{
  "label": "Books",
  "env": ["BOOKS_TOKEN"],
  "auth": { "kind": "api_key", "key_env": "BOOKS_TOKEN" }
}
```

For OAuth see [X](x/connector.json) for a public client with PKCE, [YNAB](ynab/connector.json) for a confidential client, and [Withings](withings/connector.json) for a nested token response. Use HTTPS endpoints and a space- or comma-separated scope string as required by the provider. Set `client_id_env` and, for confidential clients, `client_secret_env` to environment variable **names**. These fields tell the admin which credentials to request and where to look for an optional server app.

The gateway handles the callback and renewal with the app chosen for that source. Only the access token goes to the connector in `token_env`. For a `key_exchange` that returns a plain JWT, set `raw_jwt` to `true` as in [Garmin](garmin/connector.json). LifeLake uses the token's `exp` to schedule renewal. Other exchanges expect JSON.

### Executable contract

In the native admin you can also choose **Custom executable** and point to a program written in any language. It only needs a matching `<executable>.tools.json` file. Follow the [Hevy manifest](hevy/hevy.tools.json) and use letters, digits, underscores or hyphens in tool and source names.

1. LifeLake starts the program once per call, with no command-line arguments. It passes `LIFELAKE_TOOL` (the name after the dot), `LIFELAKE_ARGUMENTS` (a JSON object) and the variables listed for that source.
2. Validate the arguments before making a read-only request. Write one UTF-8 JSON value to stdout and exit zero. LifeLake discards stderr.
3. Exit 2 for invalid arguments. For other failures, exit 3 with one of the values below on stdout, or exit 1 if you cannot classify the failure. LifeLake writes the diagnosis to the agent, admin and server stderr. It never echoes arbitrary error text.

| Output with exit 3 | Meaning |
| --- | --- |
| `400`–`599` | HTTP status from the provider |
| `credits-depleted` | The provider explicitly reported an empty credit balance with HTTP 402 |
| `provider 401` | Example of a numeric application error inside a successful HTTP response |
| `dns`, `tls`, `network`, `timeout` | Connection failure |
| `invalid-header`, `invalid-response`, `too-large` | Invalid request header, unreadable response or response over the size limit |

Use the [gateway's diagnostic list](../errors.blood) for the exact accepted codes. Keep provider error bodies, URLs, headers and credentials private.

The gateway limits arguments to 64 KiB, output to 8 MiB and runtime to 120 seconds.

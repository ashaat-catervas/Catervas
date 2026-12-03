# Configuration

Almost everything is set in the dashboard. A few settings live outside it.

| Setting | Where to set it | What it does |
| --- | --- | --- |
| `githubClientId` | `~/.catervas/config.json`, or the `CATERVAS_GITHUB_CLIENT_ID` environment variable | The public ID of your app with GitHub, used for [GitHub sign-in](/guide/github). Usually there is no need: Catervas signs in with its app on catervas.com, or one you set up in the dashboard, as [Signing in to Microsoft, Google, Slack and GitHub](/guide/own-apps) explains. |
| `CATERVAS_MICROSOFT_CLIENT_ID`, `CATERVAS_GOOGLE_CLIENT_ID` and `CATERVAS_GOOGLE_CLIENT_SECRET`, `CATERVAS_SLACK_CLIENT_ID` | Environment variables | Your apps with Microsoft, Google and Slack, in place of the ones saved under **Your own apps** in Settings. |
| `CATERVAS_SIGN_IN_RELAY` | Environment variable | The address of the sign-in service that signs you in with Catervas's apps, `https://auth.catervas.com` unless changed. `off` switches it off. |
| `CATERVAS_CALL_LIMITS` | Environment variable | `off` switches off Catervas's limits on how often it calls Microsoft, Google and Slack. See [Signing in to Microsoft, Google, Slack and GitHub](/guide/own-apps). |
| `CATERVAS_HOME` | Environment variable | Moves Catervas's data folder away from `~/.catervas`. |

An example `~/.catervas/config.json`:

```json
{ "githubClientId": "Iv1.0123456789abcdef" }
```

Restart Catervas after changing any of these settings.

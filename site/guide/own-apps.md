# Signing in to Microsoft, Google, Slack and GitHub

Microsoft, Google, Slack and GitHub each ask every program that signs a person in to be registered with them first, as an "app". Catervas on your own computer carries no app of its own with any of them. Instead, it signs you in through **catervas.com**, which holds Catervas's apps. You press the sign-in button, approve on the service's own page, and you are signed in.

| Service | For |
| --- | --- |
| Microsoft | Outlook email and your Outlook calendar, on the **Email** and **Calendar** places, which are coming soon |
| Google | Your Google calendar, on the **Calendar** place, which is coming soon |
| Slack | The Slack connector, which lets an agent read Slack as you ([Connectors and skills](/guide/connectors-and-skills)) |
| GitHub | Connecting your agents to [GitHub](/guide/github) |

## What passes through catervas.com

When you press **Sign in with Microsoft**, the browser goes to catervas.com, then to Microsoft's page, then back through catervas.com to Catervas on your computer. catervas.com finishes the sign-in with Catervas's app and hands the sign-in to your Catervas alone: your Catervas proves it started the sign-in with a one-time secret that never leaves your computer. catervas.com keeps nothing after that, and nothing that says who you are.

Microsoft's and Google's sign-ins need renewing about every hour, and renewing asks for the app's secret, which only catervas.com holds. So your Catervas asks catervas.com to renew them, and catervas.com passes the new sign-in straight back. Your email, calendar and messages never pass through catervas.com: Catervas reads them from the service directly.

If catervas.com cannot be reached, nothing is lost. Your sign-ins are kept, and Catervas tries again the next time it needs one.

Your Catervas sends catervas.com a random number with each sign-in and renewal, chosen once when Catervas first starts. It names no person and no computer. catervas.com uses it only to count how often each copy of Catervas signs in and renews, so that one copy cannot use up what the services allow everyone.

## How often Catervas calls each service

Microsoft, Google, Slack and GitHub limit how often an app may call them, and some of those limits are shared by everyone who signs in with Catervas's apps. So Catervas counts its own calls, for each sign-in:

| Service | In any minute | In any 24 hours |
| --- | --- | --- |
| Microsoft (Outlook calendar and mail) | 300 calls, at most 2 at once | 20,000 calls |
| Google Calendar | 120 calls | 5,000 calls |
| Slack: reading a conversation or a thread | 1 call | 300 calls |
| Slack: searching, and lists of conversations and people | 10 calls | 500 calls |
| GitHub sign-ins with Catervas's app | 3 in any hour | 5 |

When the minute's calls are used, Catervas waits its turn, for up to 45 seconds, and then carries on; if the wait would be longer, it says how many seconds to wait. When the day's calls are used, the agent says so, and when it can call again. Your sign-ins are kept either way. GitHub sign-ins with an app of your own are not limited.

## Using an app of your own instead

If you prefer that nothing passes through catervas.com, register a free app of your own with the service, once. It takes about five minutes. Open **Settings**, then **Accounts**, find **Your own apps**, and press **Set up…** beside the service. Catervas shows numbered steps, with a button to copy anything you paste on the service's page; at the end you paste the app's ID and press **Save**. From then on Catervas signs you in to that service with your app, directly. Catervas also shows these steps when you press a sign-in button for a service that catervas.com is not ready for yet.

Catervas keeps the app's ID on this computer only. **Change…** replaces it and **Forget…** removes it; sign-ins made with an app you forget stop working the next time the service asks Catervas to renew them, and you sign in again.

The steps are the same as in the window, and are written out below.

## Microsoft

1. Open [App registrations in Microsoft Entra](https://entra.microsoft.com/#view/Microsoft_AAD_RegisteredApps/ApplicationsListBlade) and sign in with your Microsoft account.
2. Press **New registration**.
3. In **Name**, type **Catervas**.
4. Under **Supported account types**, choose **Any Entra ID Tenant + Personal Microsoft accounts**.
5. Press **Register**.
6. The app's page opens. Copy its **Application (client) ID** and paste it into the box at the bottom of Catervas's window.
7. In the menu on the left, under **Manage**, press **Authentication**. Then press **Add Redirect URI** (on some pages it is called **Add a platform**).
8. Choose **Mobile and desktop applications**.
9. Under **Custom redirect URIs**, paste the address Catervas's window shows, then press **Configure**. It looks like `http://localhost:4777/api/oauth/callback`.

If Microsoft says you need a directory or a subscription first, make a free Azure account at [azure.microsoft.com/free](https://azure.microsoft.com/free), then start again at step 1. Microsoft asks for a card to check who you are, and charges nothing for this.

The app needs no secret and no permissions added by hand: Microsoft asks you to approve what Catervas reads when you sign in.

## Google

1. Open [Google's page for a personal app](https://console.cloud.google.com/auth/overview/personal) and sign in with the Google account whose calendar you want to connect.
2. Keep the project name Google suggests.
3. Under **Application type**, choose **Desktop app**.
4. Tick the box to agree to Google's terms, and press **Continue**.
5. A box called **OAuth client created** opens. Copy the **Client ID** and paste it into the first box at the bottom of Catervas's window.
6. Copy the **Client secret** from the same box and paste it into the second box. Google shows it in full only this once.
7. Open [the Google Calendar API](https://console.cloud.google.com/apis/library/calendar-json.googleapis.com) and press **Enable**. If Google asks which project, choose the one it just made.

Only the Google account that made the app can sign in with it, so use the same account in step 1 and when you sign in. Google needs the secret even from an app on your own computer, and does not treat it as a real secret; Catervas keeps it encrypted and never shows it again.

## Slack

1. Open [Slack's page for your apps](https://api.slack.com/apps) and sign in to your Slack workspace.
2. Press **Create New App**, then choose **From a manifest**.
3. Choose the Slack workspace your agents should read, and press **Next**.
4. Choose **JSON**, delete the text already in the box, and paste the text Catervas's window shows instead. Press **Next**.
5. Press **Create**.
6. On the page that opens, find **App Credentials**. Copy the **Client ID** and paste it into the box at the bottom of Catervas's window.

The text you paste describes the app for Slack: its name, the address Slack sends you back to, the permissions to read conversations and search messages as you, and the one-time code check that lets an app on your own computer sign in without a secret. Slack cannot switch that check off again, and with it Slack may ask you to sign in again after 30 days. If your Slack workspace only allows approved apps, Slack asks its administrator to approve this one when you sign in.

## GitHub

1. Open [GitHub's page for a new OAuth app](https://github.com/settings/applications/new) and sign in.
2. In **Application name**, type **Catervas**.
3. In **Homepage URL**, paste `https://catervas.com`.
4. In **Authorization callback URL**, paste `http://127.0.0.1`. Catervas does not use it, but GitHub asks for one.
5. Tick **Enable Device Flow**.
6. Untick **Expire user access tokens**. Renewing a GitHub sign-in needs the app's secret, which Catervas does not ask you for, so with it ticked, agents would lose GitHub after eight hours. Catervas's own app on catervas.com keeps this ticked and renews sign-ins there.
7. Press **Register application**.
8. The app's page opens. Copy the **Client ID** and paste it into the box at the bottom of Catervas's window. You do not need a client secret.

If you belong to a GitHub organisation, the organisation may have to approve the app before agents can reach its repositories.

## For whoever runs Catervas for others

The address of the sign-in service can be changed with the `CATERVAS_SIGN_IN_RELAY` setting, such as to a test copy; `off` switches it off, so that only your own apps are used.


An app can also be given as a setting when Catervas starts: `CATERVAS_MICROSOFT_CLIENT_ID`, `CATERVAS_GOOGLE_CLIENT_ID` with `CATERVAS_GOOGLE_CLIENT_SECRET`, `CATERVAS_SLACK_CLIENT_ID`, and `CATERVAS_GITHUB_CLIENT_ID` (or `githubClientId` in `~/.catervas/config.json`). An app given this way is used in place of one saved in the dashboard, and **Your own apps** shows it without a way to change it. See [Configuration](/guide/configuration).

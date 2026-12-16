# Alerts

Alerts in the app and on the alert server, notifications on your phone and in chat.

## Alerts with the browser closed

`node server.js` serves the app and runs your alerts around the clock: price alerts and alerts on
custom-script markers. When you open the app from it, the **Alerts** panel shows a **Server** badge and
your existing alerts and scripts move to the server automatically.

**Get notified.** Click the badge (Alerts → Server) and set up one or more channels, then press
*Save & send test*:

- **ntfy** (phone push, free, no account): install the ntfy app on Android or iPhone, pick a topic
  name that is hard to guess (*Make one up* creates one), and subscribe to it in the app.
- **Telegram**: create a bot with @BotFather, send it a message, and enter the bot token and your
  chat ID. Each alert arrives with a picture of the chart (the last candles and the alert's level) and two
  buttons: *Open chart* opens the web version on that symbol and timeframe, and *Stop alert* switches the
  alert off from your phone. Only presses from your own chat count.
- **Discord**: a channel's webhook URL (Edit channel → Integrations → Webhooks).
- **Slack**: an incoming-webhook URL for a channel.
- **Other webhook**: any URL that accepts a JSON POST (`{ title, message, source, time }`).

Each alert can use all of them or only some (*Notify via* in the alert's options).

Open Baizak Charts tabs also show fired alerts. Alerts on simulated (DEMO) or imported CSV data stay in the
browser, since only the browser has that data. If the server stops, open tabs take over until it is
back and then hand over what happened.

**Keep it running.** The server has to stay running for alerts to work. Some options:

```bash
# simplest: keep it running after you close the terminal (macOS / Linux)
nohup node server.js > candela.log 2>&1 &
```

On Linux you can run it as a service, `~/.config/systemd/user/candela.service`:

```ini
[Unit]
Description=Baizak Charts: charts and alerts

[Service]
WorkingDirectory=%h/candela
ExecStart=/usr/bin/node server.js
Restart=always

[Install]
WantedBy=default.target
```

```bash
systemctl --user enable --now candela
```

```bash
loginctl enable-linger "$USER"   # keep it running while you're logged out
```

On Windows, Task Scheduler can start `node server.js` at log-on. A cheap always-on machine
(Raspberry Pi, small VPS) works well too.

**Settings** (environment variables):

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `8000` | Port to listen on |
| `HOST` | `127.0.0.1` | Address to listen on. The default only accepts connections from this computer. |
| `CANDELA_TOKEN` | (made for you) | Access key for the app's API. Without it, the server makes one on first start, prints it and keeps it in `access-key.txt` next to its data (readable by your user only); the app asks for it once per browser. |
| `CANDELA_DATA` | `data/server-state.json` | Where alerts, scripts and notification settings are stored |

**Security.** By default the server only listens on your own computer. Even there, every request needs the
access key: any program on a computer can reach its local ports, so being local isn't enough. The key goes
in a request header, never in the address (live updates use short-lived tickets). The server never serves
its data file (which holds your notification tokens, readable only by your user account), refuses requests
from other websites, and won't listen on a network address without `CANDELA_TOKEN`. The desktop apps make a
new key each time they start and give it only to their own window. To reach it from
another device, prefer an SSH tunnel or a private VPN over opening a port to the internet; if you do
expose it, use a long random token and put it behind HTTPS.

**How it checks.** Crypto prices are fetched every 5 seconds; stocks within the Twelve Data budget
(see *Stocks, ETFs and forex*). Marker alerts are checked just after each bar
closes (or every 15 seconds for "as soon as it appears"). The server uses the app's own indicator and
script code, so alerts behave exactly as they do in the browser. Crypto data comes from the exchanges'
public APIs; no key needed.

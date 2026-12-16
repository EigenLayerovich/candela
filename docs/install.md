# Install and update

The Windows, Mac and iPhone apps, the web version, the phone layout, and updates.

## Windows app

Download one of these and run it:

- **Baizak-Charts-Setup-1.0.0.exe**: installer (recommended). Installs for your user only, no administrator
  rights needed. Adds Start menu and desktop shortcuts and an entry under *Settings → Apps* to
  uninstall it.
- **Baizak-Charts-1.0.0-portable.exe**: a single file you can run from anywhere (it starts a bit slower,
  since it unpacks itself each time).

Windows 10 or 11, 64-bit.

**"Windows protected your PC".** The app isn't signed with a paid code-signing certificate, so
Windows SmartScreen warns the first time. Click *More info → Run anyway*. (Signing certificates cost
money every year, which is the kind of subscription Baizak Charts is meant to avoid.)

The Windows app has the alert server built in, so alerts run while Baizak Charts is open:

- **Closing the window keeps Baizak Charts running** in the system tray (bottom-right, near the clock), so
  alerts keep working. Click the tray icon to open it again; right-click it → *Quit Baizak Charts* to exit.
- Right-click the tray icon → **Start with Windows** to have alerts running after you log in (Baizak Charts
  starts quietly in the tray).
- Alerts show up as **Windows notifications**, and on your phone or in chat if you set that up under
  *Alerts → Server*.
- Your charts, alerts, scripts and settings are stored in `%APPDATA%\Candela` (the app was called Candela
  before 1.29; the folder kept its name so nothing is lost). Uninstalling asks whether to delete them too.
- Keys: F11 full screen, Ctrl+R reload, F12 developer tools.

**Where to get it.** Every push to `main` builds the app on GitHub's Windows machines, tests it
(install, start, uninstall) and publishes both files on this repository's **Releases** page. You can
also start a build from the *Actions* tab → *Windows build* → *Run workflow*.

**Build it yourself**: on Windows (Node.js 18+), `npm install` then `npm run dist:win` puts both files
in `dist/`. On Linux, `npm run dist:win-linux` builds the portable app. Run it during development with
`npm start`.

## Mac app

Download **Baizak-Charts-x.y.z-mac.dmg** from the Releases page, open it and drag *Baizak Charts* into
*Applications*. One file for Apple silicon (M1–M4) and Intel Macs, macOS 12 or newer.

**"Apple could not verify…".** The app isn't signed with a paid Apple Developer ID, so macOS blocks it
the first time. Open it once (it is refused), then go to *System Settings → Privacy & Security*, scroll
down and click **Open Anyway** next to Baizak Charts, and confirm. After that it opens normally. (Or, in
Terminal: `xattr -dr com.apple.quarantine "/Applications/Baizak Charts.app"`.)

It works like the Windows app: the alert server is built in, and closing the window keeps it running in
the **menu bar** (the candle icon at the top right) so alerts keep working; quit with ⌘Q or from that
icon, where *Open at login* starts it quietly when you log in. Alerts show as macOS notifications (allow
them when asked, or in *System Settings → Notifications*). Your data is in
`~/Library/Application Support/Candela`. To update, quit it, then drag the new version into
*Applications* (replace).

## iPhone and iPad app

The `ios/` folder is an Xcode project: the same app in a native shell, for your own iPhone or iPad. You
need a Mac with **Xcode** (free from the App Store; for an iPhone on iOS 26, Xcode 26) and a **free Apple
ID**. No paid developer account is needed for your own devices.

1. On the Mac, get the code: `git clone https://github.com/EigenLayerovich/candela.git` (or download it
   as a ZIP from GitHub and unzip it).
2. Open `ios/BaizakCharts.xcodeproj` in Xcode.
3. Xcode → *Settings → Accounts*: add your Apple ID.
4. Click the project (top of the left column) → target *BaizakCharts* → *Signing & Capabilities*: tick
   *Automatically manage signing* and pick your Apple ID as *Team* ("Personal Team"). If Xcode says the
   bundle identifier is taken, change `com.baizakcharts.app` to something of your own, e.g.
   `com.yourname.baizakcharts`.
5. Connect the iPhone with a cable, unlock it, and tap *Trust* on it. On the iPhone, turn on
   *Settings → Privacy & Security → Developer Mode* (it restarts).
6. In Xcode's top bar choose your iPhone as the destination and press **Run** (▶).
7. The first time, the iPhone refuses to open it: go to *Settings → General → VPN & Device Management*,
   tap your Apple ID under *Developer App* and *Trust*. Then open Baizak Charts.

With a free Apple ID the app works for **7 days**; then connect the iPhone and press Run again (your
charts, drawings and settings are kept). A paid Apple Developer account ($99 a year) makes it last a
year and allows TestFlight. To update, get the new code (`git pull`) and press Run.

What's different on the phone: the app switches to its phone layout (see *Phone layout* below).
Exchanges that need the desktop app's server (KuCoin,
MEXC, HTX…) work, because the iPhone app relays them itself. *Copy image to clipboard* puts the chart on
the iPhone clipboard for Telegram or any chat; *Save image*, layout files and CSV exports open the share
sheet (Save Image, Save to Files, a chat). Alerts run while the app is open and show as iPhone
notifications; iOS pauses apps in the background, so for alerts around the clock keep the Windows or
Mac app running and send them to your phone (Alerts → Server: Telegram or ntfy). Interactive Brokers
needs the desktop app. Your watchlists, drawings and settings can stay in sync with your computers: see
*Backup and sync between computers* below.

## Phone layout

On a phone (the iPhone app, or the web version in a phone's browser, upright or sideways) Baizak
Charts has a layout of its own:

- **Tabs at the bottom**: *Chart*, *Watchlist* and *Alerts* each fill the screen; *Market* opens the
  screener and the rest of the Market window; *More* has everything else (compare, layout, Bar Replay,
  scales, undo/redo, Strategy Tester, paper trading, the order book, scripts, chart images, settings).
- The top bar keeps the symbol, timeframes, chart type, indicators, a new alert and the **pencil**, which
  shows or hides the drawing tools.
- Tapping a symbol in the watchlist opens its chart. Rows are taller, easier to tap.
- Dialogs fill the screen.

Tablets and computers keep the full layout.

## Web version

**https://eigenlayerovich.github.io/candela/**: the same app in any browser, on a computer or a phone,
nothing to install. It is published from this repository by GitHub Pages on every push to `main`
(one-time setup: *Settings → Pages → Source: GitHub Actions*). If the repository is renamed to
`baizak-charts`, the address becomes `https://eigenlayerovich.github.io/baizak-charts/`.

- **Install it like an app**: on an iPhone, Safari → Share → *Add to Home Screen*; on Android, Chrome →
  ⋮ → *Install app*; on a computer, Chrome or Edge → the install icon in the address bar. It then opens
  full screen with its own icon.
- Your charts, drawings and settings are kept in that browser (separately from the desktop apps).
- Alerts run while the page is open and show as notifications (on an iPhone, only from the home-screen
  app). For alerts around the clock, keep the Windows or Mac app running and send them to Telegram or
  ntfy.
- What needs a desktop app: KuCoin, MEXC, HTX and Bitfinex (they don't let web pages load their data), the
  alert server, and Interactive Brokers. Everything else works: Binance, Bybit, OKX, Bitget, Gate.io,
  Kraken, Coinbase, Hyperliquid, stocks, every indicator and tool.

## Run it in a browser

It's plain HTML/JS with no build step. The easiest way is the included server
(needs [Node.js](https://nodejs.org) 18 or newer), which also keeps your alerts running with the
browser closed:

```bash
cd candela
node server.js
```

For Interactive Brokers data, install the server's one library first (`npm install --omit=dev` in
the Baizak Charts folder). Everything else works without it.

Then open http://localhost:8000. The first time, the **Server** badge in the Alerts panel says *sign in*:
click it and paste the access key the server printed when it started (it's also in `data/access-key.txt`).
The browser remembers it.

Without Node, any static web server works too (`python3 -m http.server 8000`), or open `index.html`
directly. Everything works the same, except alerts only run while the page is open.

## Backup and sync between computers

Your watchlists, drawings, layouts, alerts, scripts, paper trading, notes and settings can move with you
from the Windows app to the Mac app (and back), much like signing in elsewhere.

**Keep them in sync (Windows and Mac apps).** It works through a cloud folder you already use: iCloud
Drive, OneDrive, Dropbox or Google Drive. Baizak Charts saves your setup there, and your cloud service
copies it to your other computer.

1. On the first computer, click the **cloud** button in the top bar (or **?** → *Backup and sync…*) and pick
   your cloud (or *Another folder…*). A green dot on the cloud button means it's syncing.
2. On the other computer, install that cloud's app if needed (iCloud for Windows, OneDrive for Mac…), open
   Baizak Charts, and pick **the same cloud**. It asks whether to load the setup from the first computer
   (*Load it on this computer*) or replace it with this one's.

From then on, changes are saved a few seconds after you make them. The other computer loads them when it
starts. If it's already open, it shows *"… saved changes to your setup"* with **Load them**. If both
computers changed things before syncing, you choose which setup to keep; the other one is kept as a
backup. The files are in a *Baizak Charts* folder inside your cloud folder: `sync.json`, and *Backups*
with a copy per hour and computer (the newest 40), which you can restore under **Earlier backups**.

**On iPhone and iPad.** Turn on sync on a computer first. Then in the iPhone app tap *More → Backup and
sync → Choose the folder…*, and in Files pick the **Baizak Charts** folder the computer made: with iCloud
Drive that's *iCloud Drive › Baizak Charts*. OneDrive, Dropbox and Google Drive work too when their iPhone
app is installed and shows up in Files. Tap **Load it on this iPhone**. From then on the iPhone saves your
changes when you switch away from the app, and loads the computers' changes when you come back to it. You
pick the folder once; the app remembers it.

**Backup file (every version, also the web version and iPhone).** *Save a backup file* puts everything in
one `.json` file. *Restore from a file…* loads one on any device: email it, put it on a USB stick or
AirDrop it.

A restore replaces the setup on that device, and the alerts move to that computer's alert server. **Undo
the last restore** brings back what you had before. Not included: your Twelve Data key, the alert server's
notification setup (Telegram, phone) and cached candles, so set those up once on each device. Alerts run on
every computer whose app is open, so with both computers on you get each alert twice.

## AI assistants (Claude and other MCP apps)

Baizak Charts can work with an AI assistant you use: Claude Desktop, Claude Code, Cursor, or another app that
supports MCP (Model Context Protocol). The assistant can read prices and candles, calculate indicators and run
Pine Script or Baizak Script on any symbol and timeframe (with backtest results for strategies), scan the
futures screener, read the news, the economic calendar and large Hyperliquid positions, read and change your
watchlists, charts, indicators and drawings, look at a picture of your charts, and create, list and delete
alerts. It can't trade: there are no order tools.

1. In the Windows or Mac app (or `node server.js`): Help → **Connect an AI assistant…** → *Turn on*.
2. Copy the setup for your app from that dialog:
   - **Claude Desktop**: Settings → Developer → Edit Config, and paste the `baizak-charts` entry under
     `mcpServers`, then quit and reopen Claude. It starts a small bridge with Baizak Charts' own program, so
     you don't need to install anything else. Use the installed app, not the portable one.
   - **Claude Code**: run the `claude mcp add …` command shown.
   - **Other apps**: the address (`http://127.0.0.1:47821/mcp`) and the `Authorization` header shown.
3. Keep Baizak Charts running (the window can stay hidden in the tray or menu bar), and ask away: "add ETH to my
   watchlist under Majors", "what's the 4H RSI of SOL?", "backtest this Pine strategy on BTC daily", "draw the
   last week's range on my chart", "alert me when BTC crosses 100,000".

The connector is off until you turn it on, answers only programs on your computer that have its token (never
web pages), and *New token* locks out the old one. The dialog shows the token hidden (`••••1234`) until you
click *Show token* or *Copy*.

## Updates

The **Windows app updates itself**. A minute after it starts, and then every 4 hours, it looks for a new
release and downloads it in the background. Then:

- If the app is only running in the tray (its window closed), it restarts on the new version right away. It
  takes a few seconds, comes back in the tray, and your alerts keep running.
- If its window is open, a small notice says *Baizak Charts x.y.z is ready* with **Restart now**. Or keep
  working: it installs when you quit Baizak Charts.
- Your charts, drawings, alerts and settings are kept.

**Help (?) → Check for updates** looks right away. To update only when you choose, untick **Update
automatically** in the tray icon's menu; the app then shows *Update now* when there's a new version.

- **Windows (installed)**: the installer runs quietly in the background. A log is kept in
  `%APPDATA%\Candela\update.log`.
- **Mac**: the app tells you when there's a new version, but it doesn't install updates by itself. It
  isn't signed with an Apple Developer ID or notarized, so nothing on your Mac could prove that a
  downloaded copy really comes from Baizak Charts. **Download update** saves the new `.dmg` in *Downloads*
  and opens it: drag the app into *Applications* and choose *Replace*. The download is marked as coming from
  the internet, so macOS checks the new app and asks you to confirm the first time it opens (if it says it
  can't be opened, allow it in *System Settings → Privacy & Security*). The log is in
  `~/Library/Application Support/Candela/update.log`.
- **The portable Windows app** and `node server.js`: the notice links to the download.
- **iPhone and iPad**: apps installed from Xcode can only be updated from Xcode. On your Mac, `git pull`,
  then press **Run** with the iPhone connected. Your charts are kept.
- **Web version**: always the latest; reload the page.

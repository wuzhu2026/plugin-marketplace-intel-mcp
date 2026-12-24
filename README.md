# Plugin Marketplace Intelligence MCP (Atlassian + VS Code + WordPress) — by Wuzhu

[![Apify Store](https://img.shields.io/badge/Apify%20Store-wuzhu%2Fplugin--marketplace--intel--mcp-00B2FF?logo=apify&logoColor=white)](https://apify.com/wuzhu/plugin-marketplace-intel-mcp)

Part of the [Wuzhu MCP Hub](https://wuzhu2026.github.io/mcp.html) (`io.github.wuzhu2026/plugin-marketplace-intel-mcp`).

Compare installs, ratings and update dates across WordPress plugins, VS Code extensions and Atlassian apps. Spot popular plugins that may need a new maintainer.

[WordPress plugin sample](https://wuzhu2026.github.io/notes/wordpress-stale-plugins-2026.html) — View and copy the table for free. The data comes from the WordPress.org public plugin directory. Other supported sources are the official VS Code and Atlassian marketplaces. Hosted calls are billed per returned item.

## Quick Try — 1 marketplace, 1 keyword, 1 record

1. Open the [Apify Store listing](https://apify.com/wuzhu/plugin-marketplace-intel-mcp), click **Try** or **Start** and sign in to Apify. No MCP setup is needed.
2. In **Input → JSON**, replace the entire input with this query.

```json
{"marketplaces":["wordpress"],"query":"git","maxItemsPerMarketplace":1}
```

**Base price** (pay per event) — $0.002/item (standard), $0.005/item (enriched). That’s $2/1,000 standard items and $5/1,000 enriched items. Eligible Apify subscribers may see Store rates starting at $1.40/1,000. The live Store price for your account applies. No matches means no record charge.

Click **Start** to run. Open **Output → Ranked plugin records** or the default dataset’s **Overview**. Look for one WordPress match and compare its `activeInstalls`, `ratingAvg` and `lastUpdatedAt`. If the dataset is empty, check the run log for warnings.

### Real WordPress result — Elementor

This separate WordPress capture from 2026-12-18 shows **10 million active installs** and a **4.5 rating**. The excerpt illustrates the fields you’ll get. This is not a result from the `git` query.

```json
{
  "marketplace": "wordpress",
  "pluginId": "elementor",
  "name": "Elementor Agent Ready Website Builder",
  "vendorName": "Elementor",
  "activeInstalls": 10000000,
  "ratingAvg": 4.5,
  "ratingCount": 7339,
  "supportResolutionRate": 0.6842,
  "pricingModel": "free",
  "latestVersion": "4.4.3",
  "lastUpdatedAt": "2026-12-08T14:29:00.000Z",
  "daysSinceLastUpdate": 9,
  "acquisitionLeadScore": 69,
  "acquisitionSignals": ["INDEPENDENT_VENDOR", "CONTACTABLE"],
  "marketplaceUrl": "https://wordpress.org/plugins/elementor/",
  "fetchedAt": "2026-12-18T13:31:03.721Z"
}
```

## MCP quick start

**Official MCP Registry ID** [`io.github.wuzhu2026/plugin-marketplace-intel-mcp`](https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.wuzhu2026/plugin-marketplace-intel-mcp)

The Apify **Streamable HTTP** endpoint requires `Authorization: Bearer <token>`. Anonymous calls are not supported. OAuth clients supply the token after sign-in. Never put tokens in the URL.

After setup, call `tools/list` to find `wuzhu--plugin-marketplace-intel-mcp`, then run it with one of the [example inputs](#three-example-inputs).

## Quick Setup (Claude Desktop / Cursor / Windsurf / Claude Code)

Choose one client. For token-based setup, replace `<YOUR_APIFY_TOKEN>` with your [Apify API token](https://console.apify.com/settings/integrations) locally. Keep credentials out of version control. If you already have `mcpServers`, merge only the new entry.

### Claude Desktop

For token access, install Node.js with `npx`. Open **Settings → Developer → Edit Config**, add this to `claude_desktop_config.json` and fully restart Claude Desktop. The local `mcp-remote` bridge connects to Apify over Streamable HTTP.

```json
{
  "mcpServers": {
    "plugin-marketplace-intel": {
      "command": "npx",
      "args": [
        "-y", "mcp-remote",
        "https://mcp.apify.com/?actors=wuzhu/plugin-marketplace-intel-mcp",
        "--transport", "http-only",
        "--header", "Authorization:${AUTH_HEADER}"
      ],
      "env": { "AUTH_HEADER": "Bearer <YOUR_APIFY_TOKEN>" }
    }
  }
}
```

Alternatively, for OAuth, in **Settings → Connectors**, add a custom connector named `plugin-marketplace-intel`. Paste this URL and sign in with Apify via OAuth.

```text
https://mcp.apify.com/?actors=wuzhu/plugin-marketplace-intel-mcp
```

### Cursor

Save in `~/.cursor/mcp.json` and enable the server in Cursor.

```json
{
  "mcpServers": {
    "plugin-marketplace-intel": {
      "url": "https://mcp.apify.com/?actors=wuzhu/plugin-marketplace-intel-mcp",
      "headers": { "Authorization": "Bearer <YOUR_APIFY_TOKEN>" }
    }
  }
}
```

### Windsurf

Save in `~/.codeium/windsurf/mcp_config.json` and refresh Cascade’s MCP servers.

```json
{
  "mcpServers": {
    "plugin-marketplace-intel": {
      "serverUrl": "https://mcp.apify.com/?actors=wuzhu/plugin-marketplace-intel-mcp",
      "headers": { "Authorization": "Bearer <YOUR_APIFY_TOKEN>" }
    }
  }
}
```

### Claude Code

Run from your project directory, then check the connection with `/mcp` in Claude Code.

```sh
claude mcp add --transport http plugin-marketplace-intel "https://mcp.apify.com/?actors=wuzhu/plugin-marketplace-intel-mcp" --header "Authorization: Bearer <YOUR_APIFY_TOKEN>"
```

## Three example inputs

### Compare Git integrations across all three stores

```json
{
  "query": "git",
  "sortBy": "rating",
  "minRating": 4,
  "maxItemsPerMarketplace": 20
}
```

### Find dormant acquisition leads

Screen for independent publishers with meaningful adoption, good reviews and no observed update for a year. Check the linked listing and repository before contacting a maintainer.

```json
{
  "marketplaces": ["wordpress", "vscode", "atlassian"],
  "sortBy": "acquisition_score",
  "maxItemsPerMarketplace": 100,
  "minInstalls": 1000,
  "minRating": 3.5,
  "minDaysSinceUpdate": 365,
  "excludeBigVendors": true,
  "enrichDetails": true
}
```

### Monitor recently updated paid Jira apps

```json
{
  "marketplaces": ["atlassian"],
  "query": "Jira",
  "sortBy": "recently_updated",
  "pricingFilter": "paid",
  "maxItemsPerMarketplace": 25,
  "enrichDetails": true
}
```

## How to interpret results

Each source fetches up to `maxItemsPerMarketplace` matching rows (capped at 1–100, default 20). When filters (`minInstalls`, `minRating`, `minDaysSinceUpdate`, `pricingFilter`, `excludeBigVendors`) are active, each adapter scans up to 5 pages of 50 candidates (250 per marketplace) and stops early once `maxItemsPerMarketplace` matches are collected. Atlassian detail enrichment runs only on matched candidates. Empty queries browse popular listings by default.

- `popular`, `rating`, `recently_updated` and `acquisition_score` rank by installs, stars, timestamp and lead score respectively. Acquisition screening starts with popular candidates for empty queries. Atlassian keyword searches cannot combine text and a browse filter, so ranking happens locally.
- `trending` requests trending Atlassian and VS Code candidates and featured WordPress listings. Only VS Code supplies `installTrend30d`, a monthly trend indicator. Rows without it follow in install order.
- `activeInstalls` means reported active installs on WordPress, total installs on Atlassian and installs on VS Code. These counts have different denominators. WordPress ratings are divided by 20. Support resolution is resolved threads divided by total threads.
- Missing metrics and links are null. Positive thresholds omit unknown metrics. The free filter includes free WordPress directory downloads, which may offer paid upgrades. Paid includes vendor billing, marketplace billing and known freemium plans. Unknown pricing passes only the all filter.
- `enrichDetails` adds Atlassian lookups for public links and listing modification dates. Otherwise the release date is used when available. A listing edit can be newer than a software release. VS Code and WordPress use their listing data directly.
- One failed marketplace produces a warning while other results remain available. The CLI returns `records`, `warnings` and `stats` in JSON mode. The Actor writes records to the dataset and logs warnings.

### Acquisition scoring

The 0–100 score adds up to 35 points for installs (5/15/25/32/35 at 100/1K/10K/100K/1M), up to 25 for rating quality (`5 × stars × votes / (votes + 20)`), and 10/20/25 for at least 180/365/730 days of inactivity. A named publisher outside the enterprise list adds 8, a contact link adds 4 and known monetization adds 3. Enterprise publishers are capped at 25 and can be excluded. Signals explain the matched rules.

Publisher name matching is heuristic. A high score does not establish ownership, willingness to sell, revenue, security or fair value. A support URL may lead to documentation or a public forum. Verify all leads independently.

## Pay per event

**No result, no charge.** Each returned row uses one event. Filtered candidates and empty runs generate no record events.

| Event | Base USD per row | When applied |
| --- | ---: | --- |
| `plugin-record` | $0.002 | Standard row, including a failed detail lookup that falls back to listing data |
| `plugin-record-enriched` | $0.005 | Atlassian row with a successful detail lookup |

At base rates, ten standard rows and two enriched rows cost $0.030 in events on [Apify Store](https://apify.com/wuzhu/plugin-marketplace-intel-mcp). Local CLI runs incur no Apify event charges.

## Run locally

Node 24 can execute the CLI directly without an install or token.

```sh
node src/cli.ts --marketplaces atlassian,vscode,wordpress --query git --sort rating --limit 5 --json
node src/cli.ts --sort acquisition_score --min-installs 1000 --min-days 365 --exclude-big --enrich --limit 100
```

For Node 20+ with TypeScript compilation and the Actor SDK, run the following from the project root.

```sh
npm ci --no-audit --no-fund
npm run build
npm test
npm run smoke:live
npm run cli -- --marketplaces wordpress --min-rating 4 --pricing free --limit 5
npm start
```

The Actor SDK reads local input from `storage/key_value_stores/default/INPUT.json` and writes to `storage/datasets/default/` by default. The Docker image builds TypeScript separately and runs compiled JavaScript. The only direct production dependency is Apify. Marketplace requests use native fetch. The SDK has its own transitive HTTP clients.

## Rate limits and responsible use

The three catalog requests run concurrently. Atlassian details use at most four workers. Each attempt has a 12-second timeout with up to two retries for transient failures, HTTP 429 and server errors. Long Retry-After responses end that request with a warning. Limit repeated runs, respect marketplace terms and avoid unsolicited bulk outreach. Public APIs may change, throttle requests or omit fields. This project is independent of the marketplace operators.

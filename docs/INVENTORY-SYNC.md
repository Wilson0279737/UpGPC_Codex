# Inventory Sync for Upgrade Gaming PCs

## On this PC

Open **Inventory Sync** on the Windows desktop. The shortcut starts the local server if needed and opens a single-use sign-in link. Use **Lock dashboard** before leaving the computer. The dashboard lists the last check, the next check and the last delivery the website acknowledged. **View local storefront** opens [the local Products page](http://127.0.0.1:48732/products). The two original shop PCs appear for review. Their presence in the CMS does not confirm they are still for sale.

The PC reads connected sources every 30 minutes while the owner is signed in and the PC is awake. The launcher runs at Windows sign-in. A sleeping or powered-off PC cannot check stock. The server resumes checks when it wakes. No firewall, router, sleep, sign-in or Windows execution policy changes are needed. Both HTTP listeners bind to 127.0.0.1. Port 48731 serves the local controls. Port 48732 previews the public website.

The sync is one way. No actions create, edit, end or delist products on any marketplace. The website keeps its existing CMS, detailed PC pages and sold archive. Marketplace links send the customer to the seller's original listing.

## Connect sources

### eBay

1. Open [eBay Application Keys](https://developer.ebay.com/my/keys) and get an enabled **Production** App ID and Cert ID. Check the [eBay setup requirements](https://developer.ebay.com/develop/guides/sell/get-started-with-ebay-apis) for the developer account, including account deletion notifications or an applicable exemption.
2. Under **eBay** in the desktop dashboard, enter those keys. If you already have a seller refresh token issued to this app, select the existing token option. An application token or short-lived user access token cannot replace this.
3. Otherwise, configure a production OAuth redirect on eBay. After the website update is deployed, the script-free approval page is `https://upgradegamingpcs.com/ebay-approval.html`. Use the redirect **name** (RuName) in the desktop form. Prepare sign-in, follow the link and approve access on eBay. Copy the complete resulting URL straight into the dashboard and finish authorization promptly. Never send the URL, keys, tokens or passwords by email or chat.
4. Verify the listing count and open the local storefront. The [seller authorization flow](https://developer.ebay.com/develop/guides/sell/authorization) uses the base eBay scope. The [Trading API](https://developer.ebay.com/Devzone/xml/docs/Reference/eBay/GetMyeBaySelling.html) reads active listings including listings added in Seller Hub. The adapter uses U.S. site ID 0. Auction cards link to eBay for the bid. Connect an account whose active inventory is appropriate to show on the shop site.

### Personal Facebook Marketplace

I found no supported public seller feed for personal Marketplace profiles. The [Marketplace partner program](https://developers.facebook.com/docs/marketplace/partnerships/) is a separate integration. Do not supply browser cookies, a password or private messages.

Open your profile from the dashboard and review each item. Click **Review** next to a known PC, confirm the price and status, and save. To add an item, paste its full `https://www.facebook.com/marketplace/item/123456789/` link and enter its title and USD price. A pending, sold or removed item disappears from the current website feed. Reconfirm available items at least weekly. Manual changes trigger delivery immediately when enabled.

If a permitted inventory tool already tracks your Facebook ads, it can write a full JSON export to the file shown in **Automatic file import**. Enable import only when the file is authoritative for all tracked ads. This is a custom adapter format. It cannot read an arbitrary Facebook account export. Have the tool write a temporary file, then replace `facebook.json` when complete. Generate a fresh UTC timestamp with milliseconds. IDs are digit strings. The following example is illustrative.

```json
{
  "complete": true,
  "checkedAt": "2026-12-16T16:05:00.000Z",
  "count": 2,
  "items": [
    { "id": "123456789", "status": "available", "title": "Example PC", "price": 650 },
    { "id": "987654321", "status": "sold" }
  ]
}
```

Only a newer valid export replaces the prior list. Available, pending, sold and removed are the accepted statuses. The count includes all rows. A valid complete export with zero items clears previously managed Facebook availability. Include an optional public HTTPS image on an allowed shop or Meta CDN host. Entries that match a CMS Marketplace ID retain the shop's name, specifications, photos, reservation status and warranty details. Each managed ID stays managed after expiry or removal to prevent the old listing from reappearing in the refreshed inventory. Update the CMS separately to archive a sale permanently.

### Meta Commerce Manager

Only connect this source if the [business catalog](https://developers.facebook.com/docs/marketing-api/reference/product-catalog/products/) represents stock you want to advertise. Supply the numeric catalog ID and a token with catalog read access. The server imports published, in-stock products, links to the catalog's listed URLs and labels the section separately. A Commerce Manager catalog cannot establish the status of a personal Marketplace listing. Avoid connecting duplicate sources for the same physical stock.

## Publish and verify

Delivery is off by default. Website updates require the inventory function and storefront code on the target deploy. Follow the repository's preview and release workflow. The desktop does not deploy or merge code.

1. On the reviewed Netlify deploy, check `/api/inventory` for JSON. New deploy previews use a fresh isolated store. The production store persists across releases. The two public Ed25519 keys in `project/server/inventory/public-keys.json` pair this installation with the shop domain and the site's preview domain. Private keys and seller credentials stay on the PC. Functions environment variables `INVENTORY_PREVIEW_PUBLIC_KEY` and `INVENTORY_PUBLIC_KEY` override those defaults on a replacement device. Copy the appropriate public value from the dashboard and redeploy. Use `disabled` as the override to reject writes.
2. Set the desktop destination to the exact preview origin, such as `https://deploy-preview-123--website3-2.netlify.app`. Use only inventory appropriate for public preview. A successful send is confirmed by an acknowledgment with the matching timestamp. Check available and sold states on desktop and mobile. Empty installations send nothing.
3. After explicit production approval and deployment, choose the live shop destination and confirm. Verify the receipt and [public inventory](https://upgradegamingpcs.com/api/inventory). To stop sending, select **Local preview only**. To clear a connected channel before stopping, disconnect it while delivery is still enabled and verify the next receipt. A failed send is retried on the next check.

Incoming updates are origin-bound and signed, limited to 2 MiB, checked against a five-minute clock window and written conditionally. Keep the PC clock accurate. The API exposes only public fields and managed IDs. The UI checks every two minutes on visible inventory pages. No seller secrets are sent to Netlify. Failed source checks retain the last complete result without extending freshness. eBay and Meta products expire after 90 minutes, or sooner when an eBay listing ends. A verified personal Marketplace entry expires in seven days. The JavaScript storefront overlays the build-time catalog. Visitors without JavaScript and initial loads where the first request fails see the saved CMS information. Keep the CMS current for those views and for search engines.

## Windows maintenance

Run these commands from `project` in PowerShell 7 with Node 22 and npm installed to install or update a copy after reviewing code.

```powershell
npm ci
npm run build
npm test
npm run test:inventory
.\server\inventory\Install.ps1
```

The installer stores the runtime, local storefront and program under `%LOCALAPPDATA%\UpgradeGamingPCs\Inventory`. It installs shortcuts for the current Windows user. The data folder holds Windows DPAPI-encrypted settings, local inventory, a process ID and the current one-time dashboard URL. Keep that folder private. Sign-in access expires after eight hours. PowerShell 7 must remain installed at the location used by the shortcuts. Reinstall if its path changes. Keep Node 22 updated and rerun the installer after updating it.

To stop the server and remove both shortcuts while retaining settings and inventory, run `.\server\inventory\Install.ps1 -Uninstall`. Revoke marketplace grants at the provider if retiring this computer. Rotate the site's pinned verification keys or disable writes before disposing of the PC.

# Held SEO — What I changed + What you do next

## Done in the codebase (`C:\Users\DELL\Desktop\held`)

| Change | Why |
|---|---|
| Hardened `src/app/sitemap.ts` | Stops `/sitemap.xml` from returning **500**; always returns at least marketing URLs |
| Simplified `src/app/robots.ts` | Clear `Allow: /` + private path blocks (login/signup stay out of Google) |
| New page `/booking-software-nigeria` | Targets **“booking software in Nigeria”** |
| New page `/calendly-alternative-nigeria` | Targets Calendly / scheduling alternative searches |
| New page `/photographer-booking-nigeria` | Niche photographer intent |
| Footer link **Booking in Nigeria** | Internal link so Google finds the new page |
| Stronger home meta description + schema keywords | Mentions Nigeria / Paystack |
| Redirects `/booking-software` → Nigeria page | Recovers an old URL for SEO |

**Not changed (and correct):** `/login` and `/signup` stay `noindex`. Those are likely your GSC “Excluded by noindex (2)” — leave them.

---

## Your steps (do in order)

### 1. Deploy the code
From `C:\Users\DELL\Desktop\held`:

```powershell
cd C:\Users\DELL\Desktop\held
git status
git add src/app/sitemap.ts src/app/robots.ts src/app/page.tsx src/lib/seo.ts src/components/marketing/SiteFooter.tsx next.config.ts src/app/booking-software-nigeria src/app/calendly-alternative-nigeria src/app/photographer-booking-nigeria
git commit -m "Improve SEO: harden sitemap, add Nigeria landing pages"
git push
```

If Vercel auto-deploys from GitHub, wait until production is live.

Or say in Cursor: **“commit and push the SEO changes”** and I’ll do the git part.

### 2. Confirm sitemap works
Open in browser (must be **200**, not 500):

- https://www.bookheld.app/sitemap.xml  
- https://www.bookheld.app/booking-software-nigeria  
- https://www.bookheld.app/calendly-alternative-nigeria  
- https://www.bookheld.app/photographer-booking-nigeria  

### 3. Google Search Console (clicks only you can do)

1. Open [Google Search Console](https://search.google.com/search-console) → property `https://www.bookheld.app/`
2. **Sitemaps** → submit (or resubmit): `https://www.bookheld.app/sitemap.xml`
3. **URL Inspection** → inspect each new URL → **Request indexing** (one by one):
   - `https://www.bookheld.app/booking-software-nigeria`
   - `https://www.bookheld.app/calendly-alternative-nigeria`
   - `https://www.bookheld.app/photographer-booking-nigeria`
4. **Indexing → Pages**:
   - Open **Not found (404)** → fix or remove the dead URL → **Validate fix**
   - Open **Excluded by noindex** → confirm they are only login/signup (OK)
   - For **Crawled / Discovered – not indexed**: no panic; improve content over time; don’t spam “request indexing”

### 4. How to search (so you don’t miss the brand)
Google “Held” alone is crowded. Try:

- `Held bookheld`
- `bookheld.app`
- `Held booking Nigeria`
- `booking software Nigeria Held` (may take weeks)

Competitive query **“booking software in Nigeria”** will take time; Kindlybook/BookMolly already own it. The new landing page is the correct long-term fix.

### 5. Optional off-site (high ROI, no code)
Paste your Nigeria page link when you post:

- Twitter/X, LinkedIn, Instagram bio: `https://www.bookheld.app/booking-software-nigeria`
- Product directories (SaaS Browser, BetaList, etc.)
- Nigerian founder / WhatsApp communities (one helpful post, not spam)

---

## Expectation
- Sitemap + new pages: **days to a few weeks** to show in GSC  
- Ranking for “booking software in Nigeria”: **weeks to months**, needs the Nigeria page + links + consistency  

You do not need to edit HTML yourself for this round — deploy + GSC steps above are enough.

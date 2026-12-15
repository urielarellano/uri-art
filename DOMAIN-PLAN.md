# Domain and email

**urielarellano.com**, bought on Cloudflare Registrar in Dec 2026 (no markup, renewals at cost, free privacy protection; auto-renew on). The site is still hosted on Vercel; Cloudflare only holds the domain and its DNS.

## Why this name
The full name is easy to find from hearing it ("uri" alone searches as the tech term URI), fits whatever the site becomes, and `.com` is cheapest to keep and best for email delivery. The site itself is still called **Uri**. `uri.art` was the alternative: Cloudflare doesn't sell `.art`, and it renews around $20+/year elsewhere (more if priced as premium). It could still be added later as a second address that redirects here.

## How it's set up
- **Vercel** (Project → Settings → Domains): `urielarellano.com` (main, Production) and `www.urielarellano.com` (redirects to it). `uri-art.vercel.app` keeps working.
- **Cloudflare DNS** (domain → DNS → Records): the A record (`@`) and CNAME (`www`) Vercel asked for, both **DNS only** (grey cloud). Leave them unproxied even though Cloudflare suggests proxying: Vercel handles certificates, caching and DDoS protection, and the proxy can break certificate renewal or cause redirect loops.
- **Email Routing** (domain → Email → Email Routing): `uri@urielarellano.com` forwards to my personal inbox. Its MX/SPF records are locked (managed by Email Routing); add other records next to them without unlocking. Only one SPF record is allowed, so don't add another by hand.
- **DMARC**: TXT `_dmarc` = `v=DMARC1; p=reject;`, so mail faking the domain gets rejected.
- **Supabase** (Authentication → URL Configuration): Site URL `https://urielarellano.com`, also in Redirect URLs. Admin login is email + password and doesn't depend on this; it's used for links in emails Supabase sends (e.g. password reset).
- The code doesn't contain the site address anywhere, so nothing needed changing.

## Later
- **Replying as uri@:** Gmail → Settings → Accounts → "Send mail as" needs an outgoing mail server (SMTP), e.g. Resend's once that's set up.
- **Email list (Resend):** it will give DKIM (and maybe SPF/MX for a sending subdomain) records; add them in Cloudflare DNS → Records. They pass the DMARC rule above. See "Email list" in PLAN.md.

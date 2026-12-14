# Custom domain: plan

The site is live on Vercel at its `*.vercel.app` address. This is how to move it to its own domain when the time comes.

## Where to buy

**Cloudflare Registrar** (recommended)
- Charges what the domain costs, with no markup, including renewals. Many registrars advertise a cheap first year, then raise the price.
- Privacy protection is free: your name and address stay out of public domain lookups.
- Its DNS settings page is also where the email list's records will go later.
- A `.com` is usually around $10–11 a year. Check the current price when buying.

**Alternative: buy it in Vercel** (Project → Settings → Domains → Buy). Everything is set up automatically, for a few dollars more a year.

## Choosing the name

- Prefer `.com` if a version you like is free. People trust it most, and email from it is least likely to land in spam.
- `.art` and `.studio` fit the site but usually cost noticeably more.
- Check the **renewal** price, not just the first year. Some endings (e.g. `.xyz`) are about $1 the first year and much more after that.

## Steps

1. **Buy it.** Create a Cloudflare account → **Domain Registration → Register Domains** → search → buy. Leave auto-renew on.
2. **Add it in Vercel.** Open the project → **Settings → Domains** → add `yourname.com`, and `www.yourname.com` when Vercel offers it. Vercel then shows the DNS records it needs, usually an **A** record for the bare domain and a **CNAME** for `www`. Use the exact values Vercel shows.
3. **Add those records in Cloudflare.** Your domain → **DNS → Records → Add record**. Set **Proxy status to "DNS only"** (grey cloud, not orange). Vercel provides the security certificate itself, and Cloudflare's proxy can get in the way.
4. **Wait for Vercel** to show both domains as **Valid**: usually minutes, at most an hour or two. The certificate is set up automatically.
5. **Pick the main address** in Vercel, e.g. make `www` redirect to the bare domain, so there's one address.
6. **Update Supabase.** **Authentication → URL Configuration**: set **Site URL** to `https://yourname.com` and add it under **Redirect URLs**, so logging in to the admin keeps working.
7. **Test.** Open the new address, log in to `/admin`, and toggle dark mode once. The `vercel.app` address keeps working too.

## Later: the email list

The email service (likely Resend) sends from the custom domain. It will give you a few more DNS records (for proving the emails are really from you); add them in the same Cloudflare DNS page. See "Email list" in PLAN.md.

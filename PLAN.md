# Art Site: Plan

Personal website for my art: drawing/painting/digital art (CSP), writing, and maybe videos later (e.g. dance, via YouTube embeds). It needs to work on laptop and phone. Only I can log in to upload and organize content.

Status: v1 features built. Site name: **Uri**.
- Public: home (current thing + recent art + recent writing), `/art` (+ finished, sketches, series, piece pages; clicking art opens a full-screen viewer that browses the list it was opened from), `/writing` (+ post pages with thumbnails), `/about` (text + contact box), custom not-found page.
- Admin (`/admin`, or the small dot in the header when logged in): writing (Google Doc import, edit, thumbnail, delete), art (upload, edit, delete), series (create empty from admin Writing, Art or Series; rename, description, collection or ordered story, publish, delete; holds art and posts, with pinning and reordering), home box, messages inbox.
- Posts written in the admin mix text (normal and bold) with artworks. They save by themselves to a private draft with a history; publishing copies the draft to the site and clears the history. The viewer goes through just that post's art. To allow more formatting: `post-editor.tsx`, `lib/post-doc.ts`, `components/art-post.tsx`.
- A series is a **collection** (art opens in the viewer, where writings show as a card) or an **ordered story** (numbered parts, "Start reading", each part opens its own page). Every art and writing page in a series ends with a "Part of the series" card (top opens the series, bottom has Previous/Next through it). Below it is Newer/Older (art: same category; writing: all writing), except when the page was opened from the series (links carry `?from=series`). Pages not in a series just have Newer/Older. /writing has a Series tab listing the series with writing in them (they open the series pages under /art for now). A new post or Google Doc import can be put in a series, or a new one (made as an ordered story), and each post's admin page has a Series field that saves right away.
- Many series per piece: an artwork or post can be in any number of series (`series_items`: one row per piece per series, with its own place and pin). Its page shows the card of the series it was opened from (links from a series carry `?series=<slug>`), else the one it joined first, then "Also in: …" with the others (after 4, "+ N more" expands). The viewer's details say "Part of The story + 2 more"; the admin art grid "Finished · The story + 2 more". Admin: each artwork and post page has a Series list (× to take it out, "Add to series…" with "+ New series…"); adding from a series page no longer moves pieces out of other series. "Click to enlarge" on a piece browses the series it joined first.
- Dark mode: sun/moon button in the site header (after About) and the admin header (before Log out). Follows the device until clicked, then remembers the choice in localStorage and in a 400-day cookie set by `/api/theme` (renewed monthly; survives Safari clearing script storage). Light mode is warm off-white `#faf9f6`. Both palettes live at the top of `globals.css` (`:root` and `html.dark`); the art viewer looks the same in both modes.
- Emoji reactions: a grey outline face at the bottom of every art and writing page (not in the viewer), above the series card. Hover or click opens a row: the emojis to pick before reacting; after, the picked emojis with counts and yours marked (click it to take it back). One per visitor: a random id in localStorage plus a 400-day cookie from `/api/visitor`. The browser calls the Supabase functions `reaction_counts` / `set_reaction` directly, which check the emoji and the piece and limit spam (20 changes an hour per visitor, 60 per network address, stored only as a hash). The emojis are set in admin Home (up to 10; empty turns reactions off).
- Admin Home: sections that open and close and remember it (localStorage): "Home page sections" (turn Current thing, Daily highlight, Recent art, Recent writing on/off and reorder by dragging or arrows; stored in `site_settings.home_sections`, new sections are added in `lib/home-sections.ts`), "Current thing" (links to a post, artwork or series with the same picker as series; optional link text), "Now log", "Reactions".
- Daily highlight (`lib/highlight.ts`): one published artwork or post, the same for everyone all day; it changes at midnight UTC (the home page re-renders then). The pick comes from a hash of the date, so it can change during the day if art or writing is published or removed.
- Now log: every save of the current thing (text, link or image) updates today's entry in `now_entries`, or starts it with the first save of the day (UTC days), so each day keeps its last save. Emptying the current thing drops today's entry; earlier days are never changed. Entries can be removed in admin Home. `/now` shows the current thing and then the earlier entries (the newest entry is left out there when it just repeats the current thing); the home page's current thing gets an "Earlier updates →" link once there are any. A home image is only deleted from storage when neither the current thing nor any entry uses it.
- Scheduled publishing (posts): a scheduled post is published with `published_at` in the future; the database's read rules hide it from visitors until then, so it shows up everywhere at that time by itself. Cached pages that show posts refresh at the next scheduled time (`lib/scheduled.ts`, using the `next_scheduled_post()` function); the first visit after it may still get the old page. Admin: "Schedule…" next to Publish (then "Publish now", "Change time", "Unschedule") for posts written in the admin; "Go live at" for Google Doc posts; "Scheduled for …" in the writing list. Times are picked in your computer's time zone. Art can't be scheduled yet.
- "Surprise me": a dice button in the site header (between About and the sun/moon) opens a random published artwork or post, never the page you're on. It asks `/api/surprise` (list from `lib/surprise.ts`, cached) and moves there without reloading the page.
- Email signup (stage 1 of the email list): an "Email signup" home section (off until turned on in admin Home; heading and text set in admin **Emails**). First name, optional last name, email. Signing up sends a confirmation email (Resend, from `uri@urielarellano.com`); people are on the list only after clicking it (`/subscribe/confirm` → `/subscribe/confirmed` or `/subscribe/invalid`; links last 7 days; at most one confirmation email per address per 10 minutes). Signing up again when already subscribed does nothing and says the same thing, so the form never reveals who's subscribed. `/unsubscribe?token=` asks before unsubscribing; `/api/unsubscribe` is the one-click endpoint for the List-Unsubscribe headers (`unsubscribeLinks()` in `lib/subscribers.ts`, for every list email in stage 2). Admin Emails: subscriber counts and list (Remove deletes completely), signup box text, and a warning listing any missing settings. The `subscribers` table is closed to the public key; the server uses `SUPABASE_SECRET_KEY` (`lib/supabase/secret.ts`).
- Spam protection (signup and contact forms, `lib/spam.ts`): hidden field, minimum time on the page, Cloudflare Turnstile (only visible when Cloudflare wants a click; skipped if its keys aren't set), and at most 5 sends an hour per network address (`form_events`, hashed addresses, kept a day). Forms keep what was typed when there's an error.
- Admin header: speech bubble icon = contact messages; Emails tab next to Art.
- Online at **urielarellano.com** (Vercel; bought on Cloudflare Dec 2026; `www` and `uri-art.vercel.app` still work). Email `uri@urielarellano.com` forwards to my inbox (Cloudflare Email Routing). Setup in `DOMAIN-PLAN.md`.

## Writing: planned additions
- **Thumbnail per post (done):** upload an image per post in the admin. Shows next to each post in the writing list, and first thing on the post page (above the title), for every post. On post pages and art pages, pictures are at most as wide as the text (Google Doc images keep the size set in the doc).
- **Multi-part writing (done through series):** an ordered story shows "Part 2 of 4" with next/previous links. Series stay under both Art and Writing (decided).
- **Year archive (done):** the /writing list has a year heading before each year's posts (years from the UTC date, like the post dates). Each page of the list starts with its first post's year, even when that year began on an earlier page. In `components/post-list.tsx`.
- **Tags: not planned.** They feel too social-media. Revisit only if series aren't enough.

## Decided

- **Stack:** Next.js + Supabase (auth, Postgres, storage), hosted on Vercel. Domain: urielarellano.com.
- **Look:** white-gallery base, kept simple at first. Personality (fonts, colors, hand-drawn touches) comes later, so styles should be easy to change.
- **Fonts (Dec 2026):** Fraunces for headings and the site name (plain: SOFT 0, WONK 0), DM Sans for text. Both from Google via `next/font` in `app/layout.tsx`; the heading rule is in `globals.css`. Runner-up to try again during the design work: **4d**, the same Fraunces headings with **Figtree** for text (rounder, friendlier). Also liked: Bricolage Grotesque (one characterful sans everywhere). Others tried: Newsreader, Instrument Serif + Instrument Sans (headings felt too narrow), Fraunces soft, Fraunces wonky, Fraunces everywhere.
- **Images:** no watermark, downloads allowed. The server still makes web-sized versions and thumbnails so pages load fast.
- **Organization:** keep it simple and flexible for now.
- **Interaction:** contact link only. Comments later (on writing posts first, probably).
- **Writing layout:** reflow on phones (alignment and sizes adapt, nothing is fixed-position).

## Site structure (v1)

```
Home
├── "Current thing": text + image summary, optionally links to a full post
├── Art
│   ├── Sketches
│   ├── Finished pieces
│   └── Series (optional groupings, added as needed)
├── Writing (blog: list of posts, newest first)
│   └── Post page
└── About (bio + contact link)
```

## Content model (see supabase/schema.sql for the real thing)
`supabase/schema.sql` is the whole database as it is now, with comments. For a change to an existing table, write a one-off script, run it in the Supabase SQL editor, and update schema.sql to match.
- **Artwork:** title, image(s), date, description, category (sketch | finished), published flag, `published_at` (first time it was published; a database trigger sets it, `supabase/2026-12-art-published-at.sql`; the weekly update email uses it)
- **Post:** title, slug, date (in the future = scheduled), content (admin-written document, or sanitized HTML from a Google Doc), thumbnail, published flag; drafts and history kept apart
- **Series:** title, description, collection or story, cover; holds artworks and posts through `series_items` (a piece can be in several, each with its own place and pin)
- **Current thing** (one row) and the **Now log** (one entry per day it was saved): text, image, optional link to a post, artwork or series
- **Site settings** (one row): reaction emojis, home page sections
- Also: contact messages, emoji reactions

## Writing: import from a Google Docs link
Paste a Google Doc link in the admin. The server fetches the doc's HTML export, cleans it, and saves it as a post.
- Keep: headings, bold/italic, links, emojis, **center/right alignment, large text sizes, images**
- Strip: Google's fonts, colors and other inline styles, mapped to the site's own styles instead
- Images get copied into Supabase storage (Google's image URLs may expire)
- Saved as a **snapshot** with a "re-sync from Google Doc" button, so the site doesn't depend on Google being up and an edited doc isn't published by accident
- Preview before publishing
- Access: the doc is shared "anyone with the link" to start. Later option: a Google service account, so docs can stay private.
- Fallbacks: upload Markdown/HTML export, or write in an editor on the site.

Tested (Dec 2026) with a sample doc, works:
- `https://docs.google.com/document/d/<ID>/export?format=html` returns the doc with no login when it's shared "anyone with the link"
- Alignment comes through as CSS classes (`text-align: left|center|right`), so it maps directly
- Text sizes come through as `font-size: Npt` classes. Map them to a site size scale that shrinks on phones, and let long words wrap (a 60pt unbroken word would overflow a phone screen)
- Empty paragraphs are blank lines, so keep them as spacing
- Images are embedded as base64 data, so no expiring links: decode them, upload to storage, and make them fit the screen width

## Image storage
Store web-sized copies in Supabase Storage, not original files. Originals (CSP files and full-size exports) stay on my computer or Drive as the backup.
- On upload, the browser resizes before sending: a large version (~2500px on the long side, WebP/JPEG, roughly 0.3–1 MB) plus a thumbnail (~600px, roughly 50 KB). Resizing in the browser also gets around Vercel's ~4.5 MB request limit and makes uploads from a phone fast.
- Free tier: 1 GB storage, which is about 1,000+ pieces at ~1 MB each. Grids load thumbnails only, to save bandwidth.
- If it outgrows that: Supabase Pro ($25/mo, 100 GB), or move images to Cloudflare R2 (10 GB free, no bandwidth fees). The database stores only file paths, so moving later is a script, not a rebuild.
- Check current limits on supabase.com/pricing before relying on these numbers.

## Supabase free-tier pausing
Free projects pause after about a week with no database activity (you get warning emails). Fix: a daily Vercel cron job that runs a tiny query, so the project always looks active. Paused projects can also be restored from the dashboard.

## Admin (logged-in only, phone-friendly)
- Upload artwork from phone: pick photos, set title, category, series
- Import or re-sync a post from a Google Doc link, preview, publish
- Edit the "current thing"
- Draft/publish toggles

## Polish
- Favicon / tab icon: I draw it; steps in TO-DO.md.
- Link preview image (done): admin Home → "Link preview image". The upload is cropped from the middle to 1200×630 and saved as JPEG in the browser (`previewImage()` in `lib/images/resize.ts`; `site/<id>/preview.jpg`, `site_settings.og_image_path`). `app/(site)/layout.tsx` adds it to every page without its own picture; art and post pages use their own image. Large X/Twitter cards everywhere.

## Next up (decided, in rough order)
1. **Cleanup pass:** I go through the site and list what's broken or feels off; fix in batches. Done so far (Dec 2026): year headings on /writing, quieter writing summaries, new fonts. Tried and dropped: thin lines between home page sections (too many lines with short sections).
2. **Email list stages 2 and 3** (below; stage 1, signup, is done).
3. **Research:** look at other personal artist sites (portfolios, digital gardens, sites with a strong look of their own) for features and ideas beyond this plan.
4. **Design exploration:** 3–4 very different versions of the real home page (e.g. quiet gallery, sketchbook / hand-drawn, bold magazine, playful) to react to and narrow down. Fonts are picked already (see Decided, with Fraunces + Figtree as the runner-up to retry). Can run alongside the other steps.

Parked with details in TO-DO.md: favicon, process/WIP images, timelapse, year pages on /writing, contact-message email.

## Email list (planned)
Subscribers get everything or unsubscribe; no per-type choices. Built in three stages:
Subscribers give first name, last name and email. Emails can use their name anywhere (subject or body) via an "Insert name" placeholder, with a fallback word I set (e.g. "friend") for anyone without one; the preview shows a real subscriber's name. Each subscriber gets their own copy anyway (their own unsubscribe link).
1. **Signup (done):** an "Email signup" home page section (on/off and reorder like the others, text editable), confirmation by email, one-click unsubscribe, subscriber list and count in the admin Emails tab.
2. **My own emails (done, Dec 2026):** admin Emails → New email. Email-only editor (`app/admin/emails/[id]/email-editor.tsx`) of blocks: text (`**bold**`, `*italic*`, `[link](url)`, `{{name}}`), heading, image (from site art or uploaded for this email), art/writing card (thumbnail, title, summary, link), divider; reorder with arrows or dragging; live preview, "Send me a test", send now or schedule (in the time zone set in Email settings). Look is plain like a letter (Helvetica, one narrow column; `lib/email/render.ts`, link color `LINK_COLOR` there). End-of-email note, name fallback word and time zone: admin Emails → Email settings. Sent emails keep a history with per-person status and "Try the failed ones again". Sending is a queue (`lib/email/queue.ts`, tables `emails` + `email_recipients`): Supabase pg_cron calls `/api/cron/emails` (Bearer `CRON_SECRET`) every 5 minutes, and "Send now" starts right away; at most 90 a day and 2,900 a month go out (Resend free limit is 100/day, 3,000/month), so a longer list continues over the next days. SQL: `supabase/2026-12-email-compose.sql`, `supabase/2026-12-email-cron.sql`. Contact messages from About are also emailed to `uri@urielarellano.com` (`CONTACT_NOTIFY_TO` to change).
3. **Weekly update (built, Dec 2026, being tested):** admin Emails → Email settings → Weekly update (on/off, day, hour in "My time zone", subject; default Tuesday 10 AM). There is always one draft email (`emails.kind = 'weekly'`) waiting for the next send time, shown at the top of admin Emails: edit it like any email, add your own writing, and a "This week's new art and writing" block stands for everything published since the last update (`site_settings.weekly_anchor`; art by `published_at`, writing by its live time), as separate "New art" and "New writing" sections of cards (untick items to leave them out). Every 5 minutes `processEmailQueue` calls `runWeekly()` (`lib/email/weekly.ts`): when a send time has come it queues the draft, unless "Hold this week" was pressed or nothing was published and nothing was added by hand (then the same items roll into the next one). A send time more than 24 hours late is skipped. SQL: `supabase/2026-12-art-published-at.sql`, then `supabase/2026-12-email-weekly.sql`.

- Sign-up confirms by email (double opt-in); every email has an unsubscribe link (legally required).
- **Weekly update:** one automated email a week summing up what was published that week. Not sent if nothing was published and nothing was added by hand. In the admin I can see the upcoming update, add my own writing to it and edit what's in it before it goes out.
- **My own emails:** write an email in the admin with text, links, artworks from the site or uploaded images; send now or schedule it.
- **Footer text:** one "end of email" note I can edit, added to every email.
- Admin: subscriber count, preview before sending. Likely service: Resend (free tier ~3,000 emails a month), sending from the custom domain.

## Not for years
- Prints and commissions (maybe in about 4 years).

## Later
- Email notification when a contact message arrives (see TO-DO.md; easy once Resend is set up)
- Drag to reorder the main art list and the series list
- Comments
- Process/WIP images on finished pieces (planned, see TO-DO.md)
- Video section (YouTube embeds)
- RSS feed
- Stronger visual personality

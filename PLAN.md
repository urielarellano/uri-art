# Art Site: Plan

Personal website for my art: drawing/painting/digital art (CSP), writing, and maybe videos later (e.g. dance, via YouTube embeds). It needs to work on laptop and phone. Only I can log in to upload and organize content.

Status: v1 features built. Site name: **Uri**.
- Public: home (current thing + recent art + recent writing), `/art` (+ finished, sketches, series, piece pages; clicking art opens a full-screen viewer that browses the list it was opened from), `/writing` (+ post pages with thumbnails), `/about` (text + contact box), custom not-found page.
- Admin (`/admin`, or the small dot in the header when logged in): writing (Google Doc import, edit, thumbnail, delete), art (upload, edit, delete), series (create empty from admin Writing, Art or Series; rename, description, collection or ordered story, publish, delete; holds art and posts, with pinning and reordering), home box, messages inbox.
- Posts written in the admin mix text (normal and bold) with artworks. They save by themselves to a private draft with a history; publishing copies the draft to the site and clears the history. The viewer goes through just that post's art. To allow more formatting: `post-editor.tsx`, `lib/post-doc.ts`, `components/art-post.tsx`.
- A series is a **collection** (art opens in the viewer, where writings show as a card) or an **ordered story** (numbered parts, "Start reading", each part opens its own page). Every art and writing page in a series ends with a "Part of the series" card (top opens the series, bottom has Previous/Next through it). Below it is Newer/Older (art: same category; writing: all writing), except when the page was opened from the series (links carry `?from=series`). Pages not in a series just have Newer/Older. /writing has a Series tab listing the series with writing in them (they open the series pages under /art for now). A new post or Google Doc import can be put in a series, or a new one (made as an ordered story), and each post's admin page has a Series field that saves right away.
- Dark mode: sun/moon button in the site header (after About) and the admin header (before Log out). Follows the device until clicked, then remembers the choice in localStorage and in a 400-day cookie set by `/api/theme` (renewed monthly; survives Safari clearing script storage). Light mode is warm off-white `#faf9f6`. Both palettes live at the top of `globals.css` (`:root` and `html.dark`); the art viewer looks the same in both modes.
- Emoji reactions: a grey outline face at the bottom of every art and writing page (not in the viewer), above the series card. Hover or click opens a row: the emojis to pick before reacting; after, the picked emojis with counts and yours marked (click it to take it back). One per visitor: a random id in localStorage plus a 400-day cookie from `/api/visitor`. The browser calls the Supabase functions `reaction_counts` / `set_reaction` directly, which check the emoji and the piece and limit spam (20 changes an hour per visitor, 60 per network address, stored only as a hash). The emojis are set in admin Home (up to 10; empty turns reactions off). SQL: `supabase/add-site-settings.sql`.
- Admin Home: sections that open and close and remember it (localStorage): "Home page sections" (turn Current thing, Recent art, Recent writing on/off and reorder by dragging or arrows; stored in `site_settings.home_sections`, new sections are added in `lib/home-sections.ts`), "Current thing" (its post link uses the same picker as series), "Reactions".
- Online on Vercel (`*.vercel.app`). Next: a custom domain, then the "Next up" list.

## Writing: planned additions
- **Thumbnail per post (done):** upload an image per post in the admin. Shows next to each post in the writing list, and first thing on the post page (above the title), for every post. On post pages and art pages, pictures are at most as wide as the text (Google Doc images keep the size set in the doc).
- **Multi-part writing (done through series):** an ordered story shows "Part 2 of 4" with next/previous links. Open question: should series live under Writing instead of Art, or under both?
- **Year archive (probably, later):** group the writing list by year. No new data needed.
- **Tags: not planned.** They feel too social-media. Revisit only if series aren't enough.
- Add the archive once there are about 10 or more posts.

## Decided

- **Stack:** Next.js + Supabase (auth, Postgres, storage), hosted on Vercel. Use the free `*.vercel.app` URL for now; buy a domain later.
- **Look:** white-gallery base, kept simple at first. Personality (fonts, colors, hand-drawn touches) comes later, so styles should be easy to change.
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

## Content model (v1, simple; see supabase/schema.sql for the real thing)
- **Artwork:** title, image(s), date, description, category (sketch | finished), series (optional), published flag
- **Series:** title, description, collection or story, ordered artworks and posts, pins (an item is in one series at a time)
- **Post:** title, slug, date, content (sanitized HTML), source Google Doc ID (optional), published flag
- **Current:** text, image, optional link to a post (one row, editable)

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

## Polish to do (myself)
- Favicon / tab icon
- Link preview images (Open Graph) for the home page and section pages. Piece and post pages already use their own image.

## Next up (decided, in rough order)
- **Scheduled publishing:** pick a date and time for a post (and maybe art) to go live.
- **"Now" log:** keep past "current thing" entries as a small dated journal instead of replacing them.
- **"Surprise me" button:** opens a random artwork or writing.
- **Daily highlight on the home page:** a random artwork or writing, changing once a day. Toggle on/off in admin Home, and choose whether it sits above or below the "current thing".
- **Timelapse:** a "View timelapse" button on an artwork that opens a video in a modal.

## Email list (planned, needs the custom domain first)
Subscribers get everything or unsubscribe; no per-type choices.
- Sign-up confirms by email (double opt-in); every email has an unsubscribe link (legally required).
- **Weekly update:** one automated email a week summing up what was published that week. Not sent if nothing was published and nothing was added by hand. In the admin I can see the upcoming update, add my own writing to it and edit what's in it before it goes out.
- **My own emails:** write an email in the admin with text, links, artworks from the site or uploaded images; send now or schedule it.
- **Footer text:** one "end of email" note I can edit, added to every email.
- Admin: subscriber count, preview before sending. Likely service: Resend (free tier ~3,000 emails a month), sending from the custom domain.

## Not for years
- Prints and commissions (maybe in about 4 years).

## Later
- Email notification when a contact message arrives (needs an email service such as Resend; messages are already saved in the admin inbox)
- Stronger spam protection for the contact box if needed (e.g. Cloudflare Turnstile); right now it uses a hidden field and a minimum time on the page
- Drag to reorder the main art list and the series list
- Comments
- Process/WIP images on finished pieces
- Video section (YouTube embeds)
- RSS feed
- Stronger visual personality

# To do (later)

Small features that are decided but parked. Bigger plans live in PLAN.md.

## Favicon (tab icon)
The site still shows Next.js's default icon (`src/app/favicon.ico`).

- **Me:** draw it in CSP at **512×512 px**: a small mark of my own (a hand-drawn "U", a tiny character, a signature squiggle). Bold, simple shapes, no fine detail: it shows as small as 16 px, so zoom out and check it still reads. Transparent or solid background; check it shows on both light and dark browser tabs. Export as PNG.
- **Then (about 5 minutes):** save it as `src/app/icon.png` (browser tab) and `src/app/apple-icon.png` (180×180, solid background, for phones' "Add to Home Screen"), and delete `src/app/favicon.ico`. Next.js picks these files up by name, no code needed.

## Process / work-in-progress images on finished pieces
Show how a finished piece came together.

- **Admin:** a "Process" section on a finished piece's edit page. Add images by uploading new ones (resized like other uploads) or by picking existing sketches with the same picker series use. Reorder them, remove them.
- **Site:** on the artwork's page, a row of process images under the main image, in order; clicking one opens the viewer, browsing just that piece's process images.
- A picked sketch stays in Sketches as its own piece; its page could link back ("Process for: …").
- **Database:** a `process_items` table (artwork, position, and either an uploaded image or a link to another artwork). Update schema.sql to match.

## Writing: numbered pages (when there are lots of pages)
Not needed yet: /writing has only a few pages, and Newer/Older is enough. Revisit when there are **more than about 8–10 pages**.

- **Site:** page numbers between Newer and Older at the bottom of /writing, e.g. `← Newer  1 2 3 … 42  Older →`: the first and last page, the current page with one or two on each side, and "…" for the gaps.
- Writing keeps separate pages rather than a "Load more" button (like art has): reading a post and coming back should land you where you were, which separate pages do and "Load more" doesn't.
- Only `src/components/pagination.tsx` changes; the pages already exist at `/writing/page/N`.

## Writing: year pages (when there's enough writing)
Not needed yet: the /writing list already has year headings. Revisit when the list has **at least 2–3 years and more than 2–3 pages** of posts.

- **Site:** the years as links in the Writing sub-navigation next to Series (e.g. `Series · 2027 · 2026 · 2025`; if that gets long, an "Archive" tab instead that lists the years with a post count each). Each year opens `/writing/2026`: that year's posts, with the same list and the same Previous/Next pages if the year has more than 10.
- No new data needed: the year comes from `published_at` (UTC, like the year headings).

## Timelapse on an artwork
A "View timelapse" button on an artwork's page that opens the video in a pop-up over the page.

- **Where the video lives:** YouTube, uploaded as **Unlisted** (only people with the link can see it, and it won't show on a channel). Free, handles phone and desktop playback, and keeps big video files out of Supabase storage (the free tier is 1 GB; a few timelapses would fill it).
- **Admin:** one optional field on the artwork's edit page, "Timelapse (YouTube link)". Accept any YouTube link form (`youtube.com/watch?v=`, `youtu.be/`, `youtube.com/shorts/`) and store just the video id.
- **Database:** `artworks.timelapse_id text` (nullable). Update schema.sql to match.
- **Site:** on the artwork's page (and maybe in the viewer's details), a "View timelapse" button that opens a modal with the video embedded from `youtube-nocookie.com` (no tracking cookies until it plays). Vertical videos (Shorts, phone recordings) get a tall frame, wide ones a wide frame; close with ×, Esc or a click outside.
- Roughly half a day of work.

## Email when a contact message arrives
When someone sends a message from the About page, also send me an email (to uri@urielarellano.com) with their name, email and message, and Reply-To set to their address so replying goes straight to them.

- Uses Resend, which the email list sets up anyway: once that exists, this is a few lines in `src/app/(site)/about/actions.ts` after the message is saved.
- If the email fails to send, the message is still saved in the admin inbox.

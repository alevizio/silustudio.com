# silustudio.com

Redesign of the website of Silu, the art studio and gallery of Silvestre Jacobi and Lucila Dickinson in Manantiales, Punta del Este, Uruguay.

The site is static: SvelteKit builds every page in Spanish and in English into `build/`: four main pages and one page per work.

## Design in one paragraph

"La sala". The page is the gallery wall and the works supply the colour. Photos are large and come first: the home page opens on a photo of the room that runs edge to edge, the works hang two to a row at their own shape on a shared baseline, and a work's page is its photos with the label beside them, or on a phone one row of photos to swipe through with the label under it. The first job of the site is to get people to visit the gallery, so the way there (address, directions, WhatsApp) sits right under the opening photo and closes every other page.

The site is made for a phone first, because that is where the artists' visitors see it. Where a photo of the gallery is shown, each screen gets one framed for it: an upright photo on a phone and a horizontal one on a wide screen. The home page opens on a square photo of the room on a phone, so the way there is still on the first screen (`src/lib/components/opening-photo.svelte`), and its gallery section shows the rooms as upright photos in two columns there and as horizontal photos beside the film on a wide screen (`src/lib/components/gallery-rooms.svelte`). A screen only loads the photos it shows.

The layouts follow three references found on Mobbin: KOBU (two large photos per row with a short caption), MOUTHWASH Studio (each image at its own proportions on one baseline) and the FARFETCH and Nike product pages (photos stacked on the left, the details fixed beside them).

## Pages

| Spanish          | English             | What it is                                                  |
| ---------------- | ------------------- | ----------------------------------------------------------- |
| `/`              | `/en/`              | Home: the gallery, four works, the artists, the visit       |
| `/obras/`        | `/en/works/`        | Works: the wall of works, then the catalog-only works       |
| `/estudio/`      | `/en/studio/`       | The artists' film, statement and biographies                |
| `/visitar/`      | `/en/visit/`        | Address, contact, and a map of the coast drawn for the site |
| `/obras/<obra>/` | `/en/works/<obra>/` | One page per work: photos, tag, title, size, material       |

## Where things live

- `src/lib/content/works.sheet.ts` and `works.ts`: every work. The first is written by the artists' Google Sheet when they publish from it, one row per work (see "The sheet publishes the site"). The second gives those rows the shape the pages use. `catalog-order.ts` lists the works of the old PDF catalog in its order. Today: the 34 works of the PDF catalog, then the photographed works that are not in it, six with a title and 48 with none yet.
- `src/lib/content/site.ts`: address, phone, email, links. Opening hours go here once the artists provide them.
- `src/lib/i18n/es.ts` and `en.ts`: every piece of text on the site.
- `src/lib/assets/`: photos. `works/<slug>/` holds the full size photos of a work, `01.jpg` being the one shown on the wall. `catalog/` holds the small photos of each work cropped from the artists' PDF catalog (`07-1.jpg` is the whole view of work 7). `untitled/` holds photos from the old site not yet matched to a work.
- `src/routes/layout.css`: design tokens (colours, type scale, spacing).
- `src/lib/motion/reveal.ts` and the motion tokens in `layout.css` (`--motion-*`, `--ease-settle`): the quiet motion of text and photos. An element with the class `reveal` arrives softly the first time it is scrolled to (`reveal-after-1`, `reveal-after-2` make neighbours follow one another). `motion-safe:animate-arrive` does the same for what opens a page. Work photos come a hair closer under the pointer. All of it is off for visitors who ask for less motion, in print, and without scripts nothing is ever hidden.
- `src/lib/motion/page-transition.ts`, with its styles in `layout.css`: moving between pages. The header keeps its place, the old page fades away and the new one fades in. A work's photo travels: it flies from its place on the wall into its own page and back, and when the visitor walks from one work to the next the photo on screen leaves to one side while the new one comes in from the other. It uses the browser's view transitions, so a browser without them, or a visitor who asks for less motion, simply gets the new page.
- `src/lib/components/work-pager.svelte` and `work-neighbours.svelte`: the two ways from one work to another. The arrows at the top sit in the same spot on every work's page, and the left and right arrow keys do the same. The end of the page shows the works before and after with their photos. The way back from a work opens the wall at that work.
- `src/lib/components/coast-map.svelte` and `src/lib/content/coast-map.ts`: the map on the visit page. See "The map" below.
- `src/lib/components/link-button.svelte`: buttons fill with colour from the bottom under the pointer or the keyboard (`--motion-fill`), and text links draw a darker rule over their faint one.
- `src/lib/pages/studio-page.svelte` and `src/lib/components/hung-pair.svelte`: the studio page hangs the artists' statement like the wall texts of an exhibition. Each paragraph stands on its own, the first and the last set large, and the photos hang between them at uneven sizes: a large one with a small one and a short text beside it. The layout follows three "About" pages found on Mobbin (Aino Agency, Fiasco, Siena Film Foundation).
- `src/lib/components/` and `src/lib/pages/`: components and the five page layouts, each with its test next to it.

## Commands

```sh
npm install
npm run dev        # work on the site at http://localhost:5173
npm run build      # write the two PDF catalogs, then the static site to build/
npm run check      # type check
npm run lint       # formatting and lint
npm run test:unit -- --run   # unit and component tests
npm run test:e2e   # builds the site, then runs every page through Playwright and axe
```

## Where the site is served from

- **GitHub Pages.** Every push to `main` builds the site and publishes it at https://www.silustudio.com (`.github/workflows/deploy.yml`). Before building, the workflow checks the works against the rules every version of the sheet must keep (`src/lib/content/works.spec.ts`); it runs no other test, so run the checks and tests yourself before pushing code. It keeps the photos it made at every size between deploys (`node_modules/.cache/imagetools`, in the Actions cache): making them all again takes about 20 minutes, so only new or changed photos are made.
- **`main` moves by itself.** Each time the artists publish from the sheet, it adds a commit to `main` ("chore(works): publish from the sheet"). Pull before you push.
- **The domain** silustudio.com is registered at Squarespace Domains, in the artists' Squarespace account, which also holds its DNS: four A and four AAAA records for GitHub Pages at the root, `www` pointing to `alevizio.github.io`, and Google Workspace's MX records for the email, which nothing here touches.

## Each work

Every work has its own page (`/obras/guijarro/`, `/en/works/guijarro/`) with its photos, title, size, material and, once confirmed, its tag.

**How the photos show.** On a wide screen they are one under another, with the label staying in view beside them. On a phone or a tablet held upright they are one row to swipe through sideways, as on Instagram: the edge of the next photo shows, the dots under the row say how many there are, and the row is as tall as the photo in view, so the title and the button to ask sit right under it. The photos are `src/lib/components/work-photos.svelte`, and `src/lib/motion/swipe-row.ts` follows the swipe. With no scripts the row is simply as tall as its tallest photo.

**Where a work shows.** A work with at least one full size photo hangs on the wall at the top of the works page, two to a row. A catalog work with only the small catalog photos hangs below it, three to a row, at the real size of its photo (about 300 pixels wide, which is all the PDF catalog gives). Adding full size photos moves it up by itself.

**Photos.** They live in `src/lib/assets/works/<slug>/`, named in the order they should show (`01.jpg`, `02.jpg`, `03.jpg`, `04.jpg`). The slug is the work's code, the last part of its address. The artists bring them from a Drive folder when they publish from the sheet; a developer can also drop files there. No code change is needed.

**Works with no title yet.** 48 photographed works are waiting for their titles. Their folders are `obra-08`, `obra-09` and so on, and the site calls them "Obra 8", "Obra 9": never as a title on the wall, only as a quiet reference on the work's own page and for screen readers. When the artists name one, they write its title in the sheet and publish. Its code, and so its address and its photo folder, stay `obra-NN`.

**Tags.** The sheet's Estado column: Disponible, Reservada or Vendida ("En la galería" was dropped on 13 December 2026). It shows as a small tag under the work on the wall and over its title on its own page. A work with no tag in the sheet shows none. While the site was a preview, five works carried a made-up tag so the artists could see how one looks (`SAMPLE_STATUSES` in `works.ts`); that list empties itself while `launched` is `true`, so a sample never reaches the public site.

## The map

The visit page closes on the site's own drawing of the coast from Punta del Este to José Ignacio, with the gallery on Ruta 10. It is drawn from OpenStreetMap data (© OpenStreetMap contributors, ODbL, credited under the map), in the colours of the wall, and loads nothing from anyone else. A visitor who wants to move around the map presses "Ver mapa interactivo", and only then does Google's map load in its place.

`src/lib/content/coast-map.ts` is generated. The downloaded data, the queries and the script that draws it (`tools/build_map.py`) are kept outside this repository, in `Silu/Map data 2026-11-11`. To draw it again: run `uv run --with shapely python3 tools/build_map.py` there, copy the `coast-map.ts` it writes over the one here, and run `npm run format`. The names on the map are placed in `coast-map.svelte`.

## The sheet publishes the site

Every fact about a work (title, technique, size, tag, whether it shows on the site and in the PDF) lives in the Google Sheet "Silu Obras", which the artists keep, and the artists publish it on the site themselves. Nobody else has to do anything.

- **The tab "Obras"** has a row for each work: the date it was added, its code, title, technique, size and tag, a tick box for the site and one for the PDF, the link to the Drive folder with its photos, its Instagram post, its page, and two private columns (price, notes). Each heading carries a note that says what goes in its column.
- **The menu "Web", "Actualizar la web"**, is how they publish, once they are done with the sheet (Ale, 21 Dec 2026): it is the menu's only item, and it publishes right in the sheet, then says how it went in a note at the bottom. A menu runs the script as whoever clicks it, so the first time Google asks each artist for permission (Google has not verified the script: Configuración avanzada, Ir a…, Permitir; the guide shows it), and the Sheets app on a phone has no menus. The script finds the headings of "Obras" by the column «Código», wherever they are. Until 21 Dec 2026 tick boxes, then a button on top of "Obras", published instead. The sheet never publishes by itself: only when the artists choose to (Ale, 30 Nov 2026, again 21 Dec).
- **The page `/actualizar/`** publishes too: one button, "Actualizar la web", and nothing to type. Opened as `/actualizar/?publicar` it publishes at once, and takes `publicar` out of its address so a reload does not publish again. It asks the sheet's script to publish, and then shows what the tab "Publicar" says (what changed, which rows to fix) until the site is published. It has no password because all it can do is publish what the sheet already says, and two presses never publish at once. It is kept from search engines and from the sitemap, and no page links to it. The page is `src/lib/pages/update-page.svelte`; it reaches the script at `SITE.publisherUrl` (`src/lib/content/site.ts`), and says it is not connected while that is empty. The script runs it as the sheet's owner, so Google asks nobody for permission, on a computer or a phone.
- **The tab "Publicar"** says how to publish, how the last publication went, what changed and which rows need fixing, in Spanish, and repeats how everything works.
- **What happens.** The sheet's script (`tools/sheet-publisher/publisher.js`) reads only the public columns, brings the photos of each work's Drive folder at web size (Drive's own copy, 2250 pixels on the long side), and saves both to this repository in one commit on `main`: `src/lib/content/works.sheet.ts` and `src/lib/assets/works/<código>/`. The commit starts the deploy, which checks the works, writes the two PDF catalogs and publishes the site, in about three minutes, a little more with new photos (the artists are told about 5). Three minutes later the script starts asking GitHub how the deploy went, every three minutes for about forty, and says so in the tab and on the page.
- **A slip in the sheet never reaches the site.** The script checks each row first: a code that is not lower case words joined by hyphens, a code used twice, a work with no title whose code is not `obra-NN`, a tag that is not on the list, or a work on the site with no photos. A row with a problem keeps what the site shows today, or stays off it if it is new, and the other rows still go out. More than five works gone from the sheet at once, or an empty sheet, publishes nothing. Whatever gets past the script stops at the deploy's checks, and the site stays as it was.
- **New work:** a new row with its title, technique and size, the link to a Drive folder with its photos (named in the order they should show), and "En la web" ticked. Left empty, the code is made from the title. **Available, reserved or sold:** the Estado column. **Hide a work:** untick "En la web" (deleting the row also takes it off, but its photos stay in the repository). **Name an untitled work:** fill in its title. **New photos for a work:** change the photos in its folder. Photos that were on the site before the sheet published them stay until their folder changes.
- **Only the public columns leave the sheet**, and the script needs nothing from the artists but the sheet: it runs as its owner (Ale's Google account), which has to be able to open their photo folders, so they keep them inside a folder shared with him.
- **Setting it up**, once, by the sheet's owner: in the sheet, Extensiones, Apps Script; paste `publisher.js` into `Code.gs` and, with "Show appsscript.json" ticked in the project settings, `appsscript.json` over the one there; save. In the project settings, under "Script properties", add `GITHUB_TOKEN`: a fine-grained GitHub token for this repository only, with Contents "Read and write" and Actions "Read" (it stays in the script, never in the sheet). In the editor, run `setUpSheet`: it builds the tab "Publicar", takes away what earlier versions added on top of "Obras", and removes any trigger an earlier version started. Google asks once to allow the script to read the sheet and Drive and to reach GitHub. Reload the sheet: the menu "Web" appears. For the page: Implementar, Nueva implementación, type "Aplicación web", run as yourself, access "Cualquier usuario"; its address (ending in `/exec`) goes in `PUBLISHER_URL` in `src/lib/content/site.ts`. The tab warns a month before the token runs out; a new one goes in the same script property. To change the script, change `publisher.js` here, paste it again, and for the page also Implementar, Gestionar implementaciones, edit, "Nueva versión", which keeps the same address.
- **By hand.** `npm run sync` writes the same file from the sheet's published tab "Para la web" (its address goes in `src/lib/content/sheet-source.ts`), and `npm run sync -- --from file.csv` from a downloaded CSV. It brings no photos.
- `src/lib/content/works.ts` gives the rows the shape the pages use: sizes are written once in Spanish and said in English there, and the 34 works of the old PDF catalog keep their catalog numbers, which is how their small catalog photos are found.
- **Tests and the works.** The deploy runs only `works.spec.ts`, which names no work. Some component and end to end tests still use a few works by name (Guijarro, Duna bañada en peltre, Reencause, Infinito, the photos of `obra-41`): if the artists take one of those off the site, change the test.

## The PDF catalog

`npm run catalog` writes the catalog of works as a PDF, in Spanish and in English, from the same data and photos the site uses: a cover, one page for each work the sheet marks "En el PDF" that has full size photos, and a last page with the way to the gallery. The pages are upright (A4), because the catalog is opened on a phone more than anywhere else, and each work's photos are hung on its page as a mosaic, the way the artists laid out their own catalog: the main photo and up to two details, every one at its own shape and none cropped, with the title, size and material beside or under them. `tools/catalog-layout.ts` decides where they go. It tries four ways to hang a work and keeps the one that shows the photos largest, among those where no detail is larger than the main photo and none is a thumbnail beside it. If a title, size or material ever needs more room than its page gives it, the command stops and names the work, instead of writing a catalog with words over a photo. The two files go in `static/` (`catalogo-silu.pdf`, `silu-catalog.pdf`), and the works page has a download button at its top for the one in its language, so this is the catalog visitors download. **Every build writes them** (`npm run build` runs `npm run catalog` first), so they always match the works, and they are not kept in the repository: each file is about 15 MB, and each publication from the sheet would add them again. It takes a few seconds. Vercel's build machine cannot run the browser that draws them, so on Vercel the step is skipped and `vercel.json` serves both files from the GitHub Pages copy. `-- --lang en` writes only the English one, `-- --out file.pdf` writes one somewhere else, `-- --only guijarro,cause` just a few works. A work with no title yet is shown by its reference ("Ref. 41"), so a client can still ask about it. Tags are left out: a PDF gets passed around, and a tag in it would go out of date. The tool is `tools/catalog-pdf.ts`.

## What search engines get

- **Each page** has its own title and description, the address of its twin in the other language, and a share image (`src/lib/components/seo.svelte`).
- **The share card** is what WhatsApp and other apps show for a link: the page's title and description and a picture. A work's page uses the work's own first photo. Every other page uses `static/og.jpg` (1200 by 630: the gallery, a work up close and the artists at work). The card is built on the address the pages are served from (`SITE.servedFrom` in `src/lib/content/site.ts`): the preview's until launch day, the gallery's own after. Built on the gallery's address before launch, the picture would be looked for on the old site, which does not have it, and a shared link would show no picture.
- **`/sitemap.xml`** lists every page in both languages with the works' photos (`src/routes/sitemap.xml/+server.ts`), and `robots.txt` points to it.
- **Structured data** (`src/lib/content/structured-data.ts`): the home and visit pages say Silu is an art gallery, with its address, place on the map, phone and Instagram. Each titled work's page says it is an artwork by the two artists, with its photos, technique and size. Opening hours join it once they are confirmed. Nothing says whether a work is for sale.
- **Old addresses.** The nine addresses of the Squarespace site (`/inicio`, `/artistas`, `/contacto`, `/work` and so on) each keep a small page in `static/` that opens their new page at once and names it as the page's real address, which search engines take as a permanent move. GitHub Pages cannot send a visitor on by itself.

## Where the photos come from

- **Full size photos of the works:** the artists' stock folder, taken from a designer's proposal of November 2026 (208 photos in 66 sets). 16 sets are catalog works: each shares at least one photograph with the PDF catalog, so the match is certain. The other 50 sets are not in the catalog.
- **Three more full size photos** (Desde el centro del ser, Mismo origen, Dar es recibir) and the photos in `untitled/` come from the artists' old site.
- **Two works named from Instagram.** "Opuestos en tensión" and "Azul profundo" were sets 34 and 42 with no title. A post on the artists' Instagram shows the very same work as our photos and gives its title, technique and size, so they carry them now, still to be confirmed.
- **The artists' own selection, sent on 18 November 2026** ("SILU seleccion para ALE VIZZIO", 124 full size photos in four folders: CATALOGO, GALERIA, TALLER, VISITAR). The originals are kept outside this repository, in `Silu/Photos from Lucila 2026-11-18/`, and the site carries copies at web size. Most are upright, 9 by 16, made for a phone screen. From it come: the photos of 14 works (`obra-15`, `40`, `41`, `44` to `48`, `55`, `58`, `59`, `60`, `64`, `65`), matched to the works already here because they are the very same shots, only sharper, and shown in the artists' own choice and order; the photo that opens the home page, in both shapes (`gallery/sala-01.jpg`, `sala-01-alta.jpg`); the rooms of the home page (`gallery/sala-02`, `03`, `06`, `07` for a wide screen and `gallery/alta-01` to `06` for a phone, these with some floor and ceiling taken off, as the artists suggested); the front of the gallery (`gallery/fachada.jpg`); and on the studio page `artistas-02.jpg` and `taller-01` to `03` and `10` to `17`. Folder 16 is Dimensiones de un plano photographed again: its two photos come first on that work's page, before the four it had. Folders 13, 14, 15 and 17 are works the site did not have, so they are new works with no title yet, `obra-68` to `obra-71` (decided by Ale for the artists on 18 November; the sheet has them too).
- **Copies from the artists' Instagram**, about 1080 pixels wide, to be replaced by the original files: six of the black and white photos of the artists at work on the studio page (`assets/studio/taller-04.jpg` to `taller-09.jpg`) and the ten photos of works in homes on the works page (`assets/homes/`). Their descriptions are in `es.ts` and `en.ts`, one for each photo in file name order. Recent posts credit the photographers @marufolch and @veme.productora: ask the artists whether a credit is due.
- **The other photos of the gallery and of the artists** (`assets/gallery/sala-04.jpg`, `assets/studio/artistas-01.jpg` and `artistas-03.jpg`) are the files the artists uploaded to their old Squarespace site, at the size they uploaded them. Ask its image server for them with `?format=original` and the header `Accept: image/jpeg`: without that header it hands over a re-compressed WebP, which is what the site carried until the originals replaced it.
- **The three short films on the studio page** (`static/video/taller-N.mp4`, with a still each) are reels from the artists' Instagram, re-encoded without sound at up to 720 pixels wide. The second only exists there at 360 pixels wide. They hang among the wall texts (`workshop-reel.svelte`, which shows each one through `silent-film.svelte`) and run by themselves, silent and in a loop, only while they are on screen. Each has a button to stop it, and a visitor who asks for less motion gets the still until they press it. Original files from the artists would be sharper.
- **The film on the home page** (`static/video/silu-galeria.mp4`, the old site's home film at 720 pixels wide, with its sound removed) runs the same way, through the same `silent-film.svelte`.
- **The large film on the studio page** is the artists' own, "SILU Artistas Loop", on Vimeo, which their old site also embeds. It starts by itself too, silent and in a loop, with Vimeo's own controls off and the same button to stop it (`artists-film.svelte`). The page tells the player to wait while it is out of sight. A visitor who asks for less motion gets the still, and nothing loads from Vimeo until they press play. Vimeo does not hand out this film's file, so it cannot be hosted with the others until the artists send it.

## Launch

The site went live on 23 November 2026: `launched` is `true` in `src/lib/content/site.ts`, so pages may be indexed and the sample tags are gone. A work shows a tag again once the artists give it a real one in the sheet. Still to do: add the site to Google Search Console and hand it `/sitemap.xml`, and put the new address of each page in the gallery's Google Maps listing and Instagram bio.

## Still needed from the artists

- Opening hours.
- Titles, technique and size for the 48 photographed works that have none (`obra-08` to `obra-71`). Their Instagram captions name many works: the list read from them is kept outside this repository, in `Silu/Instagram survey 2026-11-11/works-from-captions.tsv`.
- Confirmation of four titles that come from the designer's proposal and are not in the catalog: Mar de fondo, Pables, Encuentro en un reflejo, Ser antiguo (díptico). And their technique and size.
- Confirmation of the two titles taken from Instagram, Opuestos en tensión and Azul profundo, with their technique and size.
- Titles, technique and size for the four works first seen in the selection of 18 November (`obra-68` to `obra-71`, its folders 13, 14, 15 and 17): a sculpture of golden rods, a folded band, a rectangle in two tones and a light rectangle with rust coloured marks.
- The camera files of the three photos still taken from the old site (`gallery/sala-04.jpg`, `studio/artistas-01.jpg`, `studio/artistas-03.jpg`).
- Full size photos of the 15 catalog works that only have small catalog photos, or word that they are sold.
- Which works are sold, reserved or available.
- Titles for the nine photos in `src/lib/assets/untitled/`.
- A review of the English technique lines and of the new short texts on the home page.

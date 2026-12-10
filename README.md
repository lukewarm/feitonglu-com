# feitonglu.com

Feitong Lu's site. It opens on a knitted red sweater with the name knit into it, which you can
poke and stretch. Scrolling unravels it, row by row, into a single red thread. The thread then
draws the story down the page (Beijing, North Carolina, New York, the Bay Area) and at the end
knits a tiny sweater with a heart on it.

Plain HTML, CSS and JavaScript with no dependencies and no build step.

## What's where

| Path | What |
|---|---|
| `site/index.html` | The page. All of the words live here. |
| `site/style.css` | Layout and type: Bodoni Moda and DM Mono, self-hosted in `site/fonts/` (SIL OFL). |
| `site/js/knit.js` | WebGL knitted fabric: shaded stitches, knitting in, unravelling, and the spring field that makes it stretch. |
| `site/js/patterns.js` | Stitch charts: the knitted alphabet, the heart band and ribbed hem, the finale sweater. |
| `site/js/thread.js` | The red yarn: one path through the page, scroll timing, yarn rendering, the dangling ends. |
| `site/js/drawings.js` | The line drawings: Temple of Heaven, chart-into-dress-form, Brooklyn Bridge, Golden Gate. |
| `site/js/main.js` | Wires it all to scrolling, resizing, mouse and touch. |
| `site/404.html` | "Dropped a stitch." |
| `site/og.jpg` | Link-preview image (a capture of the hero). |
| `tools/shoot.mjs` | Screenshots in headless Chrome at chosen scroll positions, for checking changes. |

Without WebGL the hero falls back to the name set in type on a red knit pattern. With
"reduce motion" turned on, nothing animates and the thread is shown fully drawn.

## Preview locally

```sh
python3 -m http.server 8765 --directory site   # then open http://localhost:8765/
node tools/shoot.mjs --url http://localhost:8765/ --out shots --size 390x844 --dpr 2 --mobile --at 0,1v,#beijing,end
```

`tools/shoot.mjs` needs Google Chrome and Node 22+. It also prints console errors, so it works as a smoke test.
Adding `?hq` to the URL keeps the knit at full resolution. Use it when re-capturing `og.jpg`:
`--url 'http://localhost:8765/?hq' --size 1200x630 --at 0 --wait 3600 --eval "document.querySelector('.hint').style.display='none'"`.

## Publishing

Every push to `main` runs [`.github/workflows/pages.yml`](.github/workflows/pages.yml), which
publishes `site/` to GitHub Pages. On the way it adds the commit to the script and stylesheet URLs
(`main.js?v=…`), because Cloudflare tells browsers to keep those files for a day.

The custom domain is `feitonglu.com` (set in the repo's Pages settings). DNS is on Cloudflare:

| Type | Name | Content | Proxy |
|---|---|---|---|
| A | `@` | `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153` | Proxied |
| CNAME | `www` | `lukewarm.github.io` | Proxied |

GitHub redirects `www` to the bare domain. Because the records are proxied, Cloudflare serves the
HTTPS certificate. Keep SSL/TLS mode on **Full**, not *Full (strict)*: GitHub can't issue its own
certificate for a proxied domain, so strict mode fails with error 526.

Don't touch the MX, SPF (`v=spf1 include:hotmail.com ~all`) or `v=msv1` TXT records. They
carry the domain's email.

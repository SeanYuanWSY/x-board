# Browser Capture & In-Place Translation (Step 3)

Use **any** browser automation tool available in your environment (Ego Browser, Playwright, Chrome DevTools MCP, Puppeteer, etc.). Do not log in, like, repost, or modify account state unless the user explicitly requires an authenticated view.

## Browser adapter notes

- **Ego Browser ([citrolabs/ego-lite](https://github.com/citrolabs/ego-lite))**: open an isolated task space (inherits your logged-in profile without touching active tabs), set `1440×1000, deviceScaleFactor: 1` via CDP (`Emulation.setDeviceMetricsOverride`, as Ego Browser has no `page.setViewportSize()`), run `findTargetArticle` / `applyTranslation` in the page context, clip using the returned page coordinates (`page.screenshot({ clip })` honors coordinates even past 1000px height), and close the task space when finished.
- **Playwright / Puppeteer**: set desktop viewport `1440×1000, deviceScaleFactor: 1`, evaluate `findTargetArticle(sid)`, capture `page.screenshot({ clip: rect })`, then run `applyTranslation` if foreign-language and capture `translated_image`.
- **Chrome DevTools MCP / raw CDP**: pass the same `1440×1000` device metrics and clip rectangle (`Page.captureScreenshot` with `clip: { x, y, width, height, scale: 1 }`).

## 1. Viewport and exact `<article>` matching

- Set desktop viewport: `width: 1440, height: 1000, deviceScaleFactor: 1`.
- **Never fall back to `articles[0]`**: on reply posts, `articles[0]` is the parent tweet. Always match by `statusId` (`<a href*="/status/<statusId>">` containing `<time>`, or any status link matching `statusId`).
- Hide X's sticky top bar before scrolling/clipping so avatars are never covered.
- Expand `[data-testid="tweet-text-show-more-link"]` on long posts before capturing.

```js
// Run inside page context; pass { sid }
function findTargetArticle(sid) {
  for (const el of document.querySelectorAll("div")) {
    const cs = getComputedStyle(el);
    if (cs.position === "sticky" && el.getBoundingClientRect().top <= 2 && el.getBoundingClientRect().height < 90) {
      el.style.visibility = "hidden";
    }
  }
  const arts = [...document.querySelectorAll("article")];
  return (
    arts.find((a) =>
      [...a.querySelectorAll("a[href*='/status/']")].some((l) => l.href.includes(sid) && l.querySelector("time"))
    ) ||
    arts.find((a) => [...a.querySelectorAll("a[href*='/status/']")].some((l) => l.href.includes(sid)))
  );
}
```

## 2. Capture coordinates (page coordinates, height cap 2400)

Scroll the matched `article` into view, wait briefly for layout, then clip with page coordinates (`r.x + window.scrollX`, `r.y + window.scrollY`, `Math.min(r.height, 2400)`).

- **Native-language posts**: stop here and save as `image` only (omit `translated_image`).
- **Foreign-language posts**: save this untouched image as `image`, then translate in place for `translated_image`.

## 3. In-place translation (foreign posts only)

X serves tweet bodies in `[data-testid="tweetText"]` or `div[dir="auto"][lang]`. Let the page settle (~1.4s after load and after scrolling `article` into view) **before** mutating text nodes so React hydration does not overwrite your translation, then verify `innerText` stays updated before capturing:

```js
// Run inside page context; pass { sid, translations } where translations = [mainText, quotedText?]
async function applyTranslation({ sid, translations }) {
  const art = findTargetArticle(sid);
  if (!art) return null;
  const more = art.querySelector('[data-testid="tweet-text-show-more-link"]');
  if (more) {
    more.click();
    await new Promise((r) => setTimeout(r, 500));
  }
  art.scrollIntoView({ block: "start" });
  await new Promise((r) => setTimeout(r, 450));

  const getTextNodes = (root) => {
    const raw = [...root.querySelectorAll('[data-testid="tweetText"], div[dir="auto"][lang]')];
    return raw.filter((el) => !raw.some((other) => other !== el && other.contains(el)));
  };

  for (let attempt = 0; attempt < 3; attempt++) {
    const nodes = getTextNodes(art);
    for (let i = 0; i < translations.length && i < nodes.length; i++) {
      nodes[i].textContent = translations[i];
      nodes[i].style.whiteSpace = "pre-wrap";
    }
    art.querySelectorAll('[data-testid="tweet-text-show-more-link"]').forEach((e) => e.remove());
    await new Promise((r) => setTimeout(r, 200));
    const check = getTextNodes(art);
    if (check[0] && check[0].innerText.trim().startsWith(translations[0].trim().slice(0, 10))) break;
  }

  art.scrollIntoView({ block: "start" });
  await new Promise((r) => setTimeout(r, 100));
  const r = art.getBoundingClientRect();
  return { x: r.x + window.scrollX, y: r.y + window.scrollY, width: r.width, height: Math.min(r.height, 2400) };
}
```

- Keep `@handles`, URLs, numbers, prices, dates, and model names unchanged.
- Note: assigning `textContent` flattens inline links/SVG emojis inside the translated node into plain text/system emojis (expected), and X's focal `<article>` may include the bottom `"Post your reply"` box.
- Never insert `translated_image` if translation failed — `scripts/render.mjs` rejects identical screenshots.

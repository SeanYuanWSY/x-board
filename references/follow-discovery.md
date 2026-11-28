# Follow Discovery & Curation (Optional Step 1)

Use this step when a user starts with a blank or noisy X feed and wants to build a focused account pool or X List before running daily collection.

## Reuse existing tooling

Do not re-implement X scrapers from scratch. Use [XActions](https://github.com/nirholas/XActions) (Apache-2.0 — follow its license and X platform terms) via CLI, MCP, or browser scripts, or inspect publicly visible profiles directly in your browser:

```sh
npx xactions profile <handle>   # quick zero-install profile check
npx xactions login              # connect session for follower/following inspection
```

1. **Read seed accounts**: export the user's current following list, open an existing X List, or collect 5–10 seed handles and domain keywords.
2. **Graph expansion**: inspect who those seed accounts follow, interact with, or quote frequently, grouping candidates into:
   - Official organizations / maintainers
   - Key practitioners / researchers / creators
   - Active community voices sharing primary measurements, sources, or workflows
3. **Noise filtering**: exclude spam farms, account resellers, affiliate bait, and engagement-only repost accounts.
4. **Clean isolation via X List (recommended)**: instead of polluting a personal Home feed, save curated handles into a private or public **X List** and pass its `listId` into `scripts/build-queries.mjs` or your collection preset.

## Safety rule (read-only first)

- Present curated candidate handles with one-line reasons to the user **first**.
- Only execute follow/unfollow or list write mutations after explicit user confirmation, and pace writes slowly to avoid anti-bot locks.
- Next, pick a retrieval channel in [collection-presets.md](collection-presets.md) and search angles in [topic-presets.md](topic-presets.md).

# Follow Discovery & Curation (Optional Step 1)

Use this step when a user starts with a blank or noisy X feed and wants to build a focused account pool before running daily searches.

## Reuse existing tooling

Do not re-implement X scrapers from scratch. Use [XActions](https://github.com/nirholas/XActions) (CLI, MCP, or browser scripts) to inspect the user's current following list and expand outward:

1. **Read current seed accounts**: export the user's existing following list or ask for 5–10 seed handles/topics they care about.
2. **Graph expansion**: check who those seed accounts follow, interact with, or quote frequently, grouping candidates into:
   - Official product/lab accounts
   - Key engineers / researchers
   - Active practitioners sharing real pricing, benchmarks, and workflows
3. **Noise filtering**: exclude adult accounts, account resellers, affiliate spam, and engagement-bait repost farms.

## Safety rule (read-only first)

- Present the curated candidate handles with one-line reasons to the user **first**.
- Only run follow/unfollow write actions after explicit user confirmation, and pace mutations slowly to avoid triggering X anti-bot locks.
- Save the approved handles and topic keywords as your search prompt inputs in [grok-search-prompt.md](grok-search-prompt.md).

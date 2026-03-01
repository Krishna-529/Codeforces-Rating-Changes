# Codeforces Rating Delta

A Chrome extension (Manifest V3) that adds a **Δ Rating** column to Codeforces contest standings pages, showing how much each participant's rating changed.

## Features

- Fetches rating changes from the official Codeforces API (`contest.ratingChanges`)
- Caches API results in `sessionStorage` to avoid redundant requests
- Green/red coloring for positive/negative rating changes
- Hover tooltip showing `oldRating → newRating`
- Handles AJAX pagination automatically via `MutationObserver`
- Works with both rated and unrated user handles
- Case-insensitive handle matching
- Graceful handling of unrated contests, gym contests, and API errors
- Dark mode support (OS-level and Codeforces dark theme)

## Installation

1. Clone or download this repository.
2. Open Chrome and navigate to `chrome://extensions/`.
3. Enable **Developer mode** (toggle in the top-right corner).
4. Click **Load unpacked** and select the folder containing these files.
5. Visit any Codeforces contest standings page (e.g. `codeforces.com/contest/1234/standings`).

## File Structure

```
codeforces-rating-delta/
├── manifest.json   — Extension manifest (MV3)
├── content.js      — Content script injected into standings pages
├── styles.css      — Styling for the Δ Rating column
└── README.md
```

## How It Works

1. The content script extracts the contest ID from the URL.
2. It fetches rating changes from `codeforces.com/api/contest.ratingChanges?contestId=ID`.
3. A new **Δ Rating** column is inserted after the Penalty/Time column.
4. Each user row displays `+N` (green), `-N` (red), or `—` (unavailable).
5. A `MutationObserver` re-injects the column when CF replaces the table via AJAX (pagination).

## Permissions

- **activeTab** — Access the active tab
- **storage** — Reserved for future settings
- **Host** — `https://codeforces.com/*` for API calls and content script injection

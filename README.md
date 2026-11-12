![Hide Element banner](assets/banner.svg)

# Hide Element (Right-click)

Browser extension that lets you hide any DOM element with one right-click. It also ships with a Jira-specific enhancement that adds a “Hide this card” option inside Jira’s own card context menu, plus persistence so hidden Jira cards stay hidden across reloads for the active board/session.

## Features

- Chrome context menu action that hides the last right-clicked element on any page.
- Smart Jira handling: targets the surrounding card container, extracts the issue key, and stores it so the element stays hidden.
- Dedicated stylesheet per page to manage the “display: none” rules without mutating the page’s CSS.
- Storage-backed persistence (prefers `chrome.storage.session`, falls back to `chrome.storage.local`) keyed by origin + path.
- Jira menu integration that injects a native-looking menu item and closes the menu after use.

## File Overview

- `manifest.json`: Declares a Manifest V3 extension with permissions for `contextMenus`, `activeTab`, `scripting`, and `storage`. Loads `background.js` as a service worker and injects `content.js` on every frame at `document_start`.
- `background.js`: Sets up the global “Hide this element” context menu entry and forwards clicks to the active tab via `chrome.tabs.sendMessage`.
- `content.js`: Implements all runtime behavior in the page:
  - Tracks the last right-clicked element.
  - Chooses the best hide target (prefers Jira cards).
  - Persists Jira issue keys and rebuilds CSS rules on load or soft navigation.
  - Listens for messages from the background script.
  - Injects the Jira context-menu action and provides a hard-close helper for Jira’s menu layer.

## Installation (local development)

1. Open `chrome://extensions`.
2. Enable _Developer mode_ in the top-right corner.
3. Click _Load unpacked_ and choose `/home/saeed/Workbench/hide-element-rc`.
4. The extension should appear as “Hide Element (Right-click)”.

## Usage

- Right-click any element in the page and choose `Hide this element`.
- On Jira boards, either use the browser context menu or open Jira’s native card menu; a `Hide this card` entry is injected automatically.
- Jira cards stay hidden for the current origin/path. Clear Chrome storage or use the browser devtools to reset the namespace if you want to unhide everything at once.
- For non-Jira pages the hide is ephemeral (per reload) because no stable key exists.

## Storage & Persistence

- Keys are stored under `__hide_element_rc__${location.origin}${location.pathname}` so each board or page maintains an independent hidden set.
- The extension prefers `chrome.storage.session` (isolated to the current browsing session) and falls back to `chrome.storage.local`.
- On load or soft navigation (via `popstate`), the CSS rules are rebuilt from storage to ensure hidden cards stay suppressed.

## Development Notes

- No build step is required; the project contains plain JavaScript files.
- `content.js` is injected at `document_start` and `all_frames`, so keep performance-sensitive changes lightweight.
- If you adjust permissions or filenames, update `manifest.json` accordingly and reload the extension.

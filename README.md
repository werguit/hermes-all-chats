# All Chats — a flat, cross-agent chat list for Hermes Desktop

The redesigned Hermes Desktop sidebar groups chats under agents. **All Chats**
adds the view the classic sidebar had: every conversation from every agent in
one list, ordered by the time it was last active.

- A **“Все чаты” / “All chats”** row on the left rail.
- A page at `/all-chats`: day dividers (Today / Yesterday / …), and each row
  shows the title, the owning agent (colour dot + name), message count, preview
  and last-activity time.
- Search across titles, previews, agent names and chat ids.
- Clicking a row opens the chat on its own agent (the profile is switched for
  you).
- A **“All chats (single list)”** command in the `Ctrl+K` palette.

The UI ships in English and Russian; the app's language picks the bundle. Russian README: [README.ru.md](README.ru.md).

## Screenshots

`docs/screenshot.png` (English) and `docs/screenshot-ru.png` (Russian) are
rendered from the HTML mockups in the same folder with sample data — no real
chats or projects.

## Data access and privacy

The plugin reads **persisted session summaries** from every profile on this
machine through the public Desktop SDK
(`host.listPersistedSessions(route, { profile, limit })`, the same read-only
`/api/profiles/sessions` endpoint the sidebar uses). It reads titles, previews,
timestamps, message counts and ids; it does not read message bodies, does not
write to any database, makes no network calls, stores no credentials and sends
no telemetry. Opening a chat goes through Hermes (`host.openSession`), so the
owning agent's backend is dialled by the app itself.

Hidden rows: archived and hidden chats, empty chats (0 messages), delegate
children (`is_internal_child`) and the machinery sources `acp`, `cron`,
`kanban`, `oneshot`, `subagent`, `tool`.

## Requirements

Hermes Desktop 1.0.0 or newer (`host.listPersistedSessions`,
`host.profileRoutes`, `profileColor`).

## Install

From the catalog (once listed):

```bash
hermes plugins install all-chats
```

Manually, for development: copy `desktop/plugin.js` to
`~/.hermes/desktop-plugins/all-chats/plugin.js` (`%LOCALAPPDATA%\hermes\desktop-plugins\all-chats\plugin.js`
on Windows) and reload the window. The Desktop watches that folder and
hot-reloads the plugin on save.

## Settings

Edit the constants at the top of `desktop/plugin.js`:

- `PAGE_LIMIT = 500` — newest-by-creation chats read per agent (SDK cap: 500).
- `VISIBLE_START = 250` — rows painted before the “Show more” button.
- `INTERNAL_SOURCES` — sources the list hides.

Because the SDK page is ordered by creation date, an agent with more than
`PAGE_LIMIT` chats can have an old-but-recently-active chat outside the window;
the page then shows a warning at the bottom.

## Licence

MIT — see [LICENSE](LICENSE).

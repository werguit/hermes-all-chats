/**
 * All Chats — a flat, cross-agent chat list for the redesigned Hermes sidebar.
 *
 * The redesign's sidebar always groups chats under agents. This plugin adds a
 * page (rail row + a palette command) that merges every profile's persisted
 * chats into ONE list ordered by last activity, with day dividers, a search box
 * and the owning agent on each row. Clicking a row opens the chat on its own
 * agent.
 *
 * Data door: host.listPersistedSessions(route, { profile, limit }) — the SDK's
 * read of /api/profiles/sessions scoped to one profile's state.db. It does not
 * dial a profile's gateway, so this page stays cheap and safe.
 *
 * UI copy ships in English and Russian; the app's language picks the bundle.
 */

import {
  Button,
  host,
  icons,
  PALETTE_AREA,
  profileColor,
  ROUTES_AREA,
  SearchField,
  SIDEBAR_NAV_AREA,
  useI18n,
  usePluginI18n,
  useQuery
} from '@hermes/plugin-sdk'
import { useEffect, useMemo, useState } from 'react'
import { jsx, jsxs } from 'react/jsx-runtime'

const ID = 'all-chats'
const ROUTE = '/all-chats'
const PAGE_LIMIT = 500
const VISIBLE_STEP = 250
const VISIBLE_START = 250

/** Sources that are machinery, not conversations a human picks from
 *  (mirrors the core session list's non-chat sources). */
const INTERNAL_SOURCES = new Set(['acp', 'cron', 'kanban', 'oneshot', 'subagent', 'tool'])
const NO_ROWS = []

/* ------------------------------------------------------------------ i18n -- */

const EN = {
  nav: 'All chats',
  palette: 'All chats (single list)',
  title: 'All chats',
  subtitle: (chats, agents) =>
    `${chats} ${chats === 1 ? 'chat' : 'chats'} · ${agents} ${agents === 1 ? 'agent' : 'agents'}`,
  loadingSubtitle: 'Collecting chats from every agent…',
  searchPlaceholder: 'Search: title, text, agent…',
  searchAria: 'Search chats',
  refresh: 'Refresh',
  refreshAria: 'Refresh the list',
  loading: 'Loading chats…',
  errorTitle: 'Could not read chats',
  errorAllTitle: 'Could not read any agent’s chats',
  retry: 'Retry',
  emptyTitle: 'No chats yet',
  noMatchTitle: 'Nothing found',
  noMatch: query => `No matches for “${query}”.`,
  untitled: 'Untitled chat',
  today: 'Today',
  yesterday: 'Yesterday',
  justNow: 'just now',
  minutesAgo: n => `${n} min ago`,
  hoursAgo: n => `${n} h ago`,
  messages: n => `${n} ${n === 1 ? 'message' : 'messages'}`,
  showMore: n => `Show ${n} more`,
  truncated: limit => `Some agents have more than ${limit} chats — showing the ${limit} newest by creation date.`,
  unreadable: names => `Not read: ${names}`,
  agentTooltip: label => `Agent: ${label}`,
  openFailed: 'Could not open the chat'
}

const RU = {
  nav: 'Все чаты',
  palette: 'Все чаты (единый список)',
  title: 'Все чаты',
  subtitle: (chats, agents) =>
    `${chats} ${plural(chats, 'чат', 'чата', 'чатов')} · ${agents} ${plural(agents, 'агент', 'агента', 'агентов')}`,
  loadingSubtitle: 'Собираю чаты всех агентов…',
  searchPlaceholder: 'Поиск: название, текст, агент…',
  searchAria: 'Поиск по чатам',
  refresh: 'Обновить',
  refreshAria: 'Обновить список',
  loading: 'Загружаю чаты…',
  errorTitle: 'Не удалось прочитать чаты',
  errorAllTitle: 'Не удалось прочитать чаты агентов',
  retry: 'Повторить',
  emptyTitle: 'Чатов пока нет',
  noMatchTitle: 'Ничего не нашлось',
  noMatch: query => `По запросу «${query}» совпадений нет.`,
  untitled: 'Без названия',
  today: 'Сегодня',
  yesterday: 'Вчера',
  justNow: 'только что',
  minutesAgo: n => `${n} мин назад`,
  hoursAgo: n => `${n} ч назад`,
  messages: n => `${n} ${plural(n, 'сообщение', 'сообщения', 'сообщений')}`,
  showMore: n => `Показать ещё ${n}`,
  truncated: limit => `У некоторых агентов больше ${limit} чатов — показаны ${limit} самых новых по дате создания.`,
  unreadable: names => `Не прочитаны: ${names}`,
  agentTooltip: label => `Агент: ${label}`,
  openFailed: 'Не удалось открыть чат'
}

const LOCALES = { en: EN, ru: RU }

const CSS = `
.ac-root{display:flex;flex-direction:column;height:100%;min-height:0;color:var(--ui-text-primary);font-family:inherit}
.ac-head{display:flex;flex-direction:column;gap:10px;padding:18px 22px 12px;border-bottom:1px solid var(--ui-stroke-tertiary);flex-shrink:0}
.ac-headline{display:flex;align-items:baseline;gap:10px;min-width:0}
.ac-title{margin:0;font-size:16px;font-weight:600;letter-spacing:-0.01em;color:var(--ui-text-primary)}
.ac-sub{font-size:11.5px;color:var(--ui-text-tertiary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ac-tools{display:flex;align-items:center;gap:8px;min-width:0}
.ac-tools>*:first-child{flex:1;min-width:0}
.ac-scroll{flex:1;min-height:0;overflow-y:auto;padding:6px 12px 28px}
.ac-day{position:sticky;top:0;z-index:1;padding:10px 10px 5px;font-size:10.5px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--ui-text-tertiary);background:var(--ui-surface-background,var(--ui-bg-editor))}
.ac-row{display:grid;grid-template-columns:10px minmax(0,1fr) auto;align-items:start;gap:10px;width:100%;border:0;background:transparent;color:inherit;text-align:left;padding:8px 10px;border-radius:8px;cursor:pointer;font:inherit}
.ac-row:hover{background:var(--ui-row-hover-background)}
.ac-row:focus-visible{outline:2px solid var(--ui-accent);outline-offset:-2px}
.ac-dot{width:7px;height:7px;border-radius:50%;margin-top:7px;flex-shrink:0}
.ac-main{min-width:0;display:flex;flex-direction:column;gap:2px}
.ac-rowtitle{font-size:13px;font-weight:550;line-height:1.35;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.ac-meta{display:flex;align-items:center;gap:6px;min-width:0;font-size:11px;line-height:1.4;color:var(--ui-text-tertiary)}
.ac-chip{display:inline-flex;align-items:center;gap:5px;flex-shrink:0;max-width:14rem;padding:0 6px;border:1px solid var(--ui-stroke-tertiary);border-radius:999px;font-size:10px;line-height:16px;color:var(--ui-text-secondary);overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.ac-preview{overflow:hidden;white-space:nowrap;text-overflow:ellipsis;min-width:0}
.ac-time{font-size:11px;color:var(--ui-text-tertiary);white-space:nowrap;margin-top:1px}
.ac-pin{opacity:.7}
.ac-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;height:100%;min-height:12rem;color:var(--ui-text-tertiary);font-size:12.5px;text-align:center;padding:0 24px}
.ac-empty-title{color:var(--ui-text-secondary);font-size:13.5px;font-weight:550}
.ac-error{color:var(--ui-red,#f15b5b);max-width:38rem;line-height:1.5;white-space:pre-line}
.ac-more{display:flex;justify-content:center;padding:14px 0 4px}
.ac-spin{animation:ac-spin 1s linear infinite}
@keyframes ac-spin{to{transform:rotate(360deg)}}
.ac-note{padding:8px 10px;font-size:10.5px;color:var(--ui-text-quaternary)}
`

/* ------------------------------------------------------------------ data -- */

function plural(n, one, few, many) {
  const mod10 = n % 10
  const mod100 = n % 100
  if (mod10 === 1 && mod100 !== 11) return one
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few
  return many
}

async function mapLimit(items, limit, fn) {
  const output = new Array(items.length)
  let cursor = 0

  const workers = Array.from({ length: Math.min(limit, Math.max(1, items.length)) }, async () => {
    for (;;) {
      const index = cursor++

      if (index >= items.length) return

      output[index] = await fn(items[index], index)
    }
  })

  await Promise.all(workers)

  return output
}

async function loadAllChats() {
  const profilesResponse = await host.profiles.list()
  const labelByName = new Map()

  for (const profile of profilesResponse?.profiles ?? []) {
    labelByName.set(profile.name, profile.display_name || profile.bot_title || profile.name)
  }

  let routes = null

  try {
    routes = await host.profileRoutes()
  } catch {
    routes = null
  }

  const targets =
    routes && routes.length > 0
      ? routes.map(route => ({ route }))
      : (profilesResponse?.profiles ?? []).map(profile => ({
          // No registry routes (browser-hosted shell): read through the window's
          // own route, one profile at a time.
          route: null,
          profile: profile.name
        }))

  const errors = []
  const seen = new Set()
  const rows = []
  let truncated = false

  await mapLimit(targets, 5, async target => {
    const profile = target.profile || target.route?.targetProfile || target.route?.profile
    const route = target.route

    if (!profile) return

    try {
      const page = await host.listPersistedSessions(route, { profile, limit: PAGE_LIMIT })
      const sessions = page?.sessions ?? []

      // The backend back-fills pinned rows past the limit, so the page length
      // alone can't tell a full profile from a cut one; `total` can.
      if (typeof page?.total === 'number' ? page.total > PAGE_LIMIT : sessions.length >= PAGE_LIMIT) {
        truncated = true
      }

      for (const session of sessions) {
        const source = String(session.source || '').toLowerCase()

        if (INTERNAL_SOURCES.has(source)) continue
        if (session.is_internal_child) continue
        if (session.archived || session.hidden) continue
        if (session.message_count != null && session.message_count < 1) continue

        const owner = session.profile || profile
        const key = `${route?.connectionId ?? ''}::${session.id}`

        if (seen.has(key)) continue

        seen.add(key)

        const title = String(session.title || '').trim()
        const preview = String(session.preview || '').trim()
        const rowTitle = title || preview.slice(0, 90)
        const label = labelByName.get(owner) || owner

        rows.push({
          id: session.id,
          title: rowTitle,
          preview,
          owner,
          label,
          color: profileColor(owner) || 'var(--ui-text-quaternary)',
          haystack: `${rowTitle}\n${preview}\n${label}\n${owner}\n${session.id}`.toLowerCase(),
          connectionId: route?.connectionId ?? null,
          route,
          lastActive: session.last_active || session.started_at || 0,
          startedAt: session.started_at || 0,
          messageCount: session.message_count || 0,
          source,
          pinned: Boolean(session.pinned)
        })
      }
    } catch (error) {
      errors.push({ profile, message: String(error?.message || error) })
    }
  })

  rows.sort((a, b) => b.lastActive - a.lastActive || b.startedAt - a.startedAt)

  const agents = new Set(rows.map(row => row.owner)).size

  return { agents, errors, rows, truncated }
}

/* ------------------------------------------------------------- formatting -- */

function dateLocale(locale) {
  return String(locale || '').toLowerCase().startsWith('ru') ? 'ru-RU' : 'en-US'
}

function dayStart(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
}

function dayLabel(seconds, nowMs, t, locale) {
  const date = new Date(seconds * 1000)
  const now = new Date(nowMs)
  const days = Math.round((dayStart(now) - dayStart(date)) / 86_400_000)

  if (days === 0) return t('today')
  if (days === 1) return t('yesterday')

  return date.toLocaleDateString(dateLocale(locale), {
    day: 'numeric',
    month: 'long',
    ...(date.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' })
  })
}

function relTime(seconds, nowMs, t, locale) {
  if (!seconds) return ''

  const diff = Math.max(0, nowMs / 1000 - seconds)

  if (diff < 60) return t('justNow')
  if (diff < 3_600) return t('minutesAgo', Math.floor(diff / 60))
  if (diff < 86_400) return t('hoursAgo', Math.floor(diff / 3_600))

  return new Date(seconds * 1000).toLocaleString(dateLocale(locale), {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  })
}

async function openChat(row, failureMessage) {
  // Remote sources dial through their route; a local profile must open by
  // name (the SDK dials local profiles via openGatewayForProfile, not the
  // registry-secondary path an explicit 'local' route would take).
  const options = row.route && row.route.mode === 'remote' ? { route: row.route } : { profile: row.owner }

  try {
    // Same pre-step core row clicks take: redial this window's machine if its
    // socket dropped, so the open doesn't hang on a dead connection.
    await host.prepareUserOpen?.(row.connectionId)
    await host.openSession(row.id, options)
  } catch (error) {
    host.notifyError(error, failureMessage)
  }
}

/* -------------------------------------------------------------------- UI -- */

function Row({ row, now }) {
  const t = usePluginI18n(ID)
  const { locale } = useI18n()
  const title = row.title || t('untitled')

  return jsxs('button', {
    className: 'ac-row',
    onClick: () => openChat(row, t('openFailed')),
    title: `${title}\n${t('agentTooltip', row.label)}`,
    type: 'button',
    children: [
      jsx('span', { 'aria-hidden': true, className: 'ac-dot', style: { background: row.color } }),
      jsxs('span', {
        className: 'ac-main',
        children: [
          jsxs('span', {
            className: 'ac-rowtitle',
            children: [
              row.pinned ? jsx(icons.BookmarkFilled, { 'aria-hidden': true, className: 'ac-pin', style: { width: 11, height: 11, marginRight: 5, verticalAlign: -1 } }) : null,
              title
            ]
          }),
          jsxs('span', {
            className: 'ac-meta',
            children: [
              jsx('span', { className: 'ac-chip', children: row.label }),
              row.messageCount > 0 ? jsx('span', { children: t('messages', row.messageCount) }) : null,
              row.preview && row.preview !== row.title
                ? jsx('span', { className: 'ac-preview', children: row.preview })
                : null
            ]
          })
        ]
      }),
      jsx('span', { className: 'ac-time', children: relTime(row.lastActive, now, t, locale) })
    ]
  })
}

function AllChatsPage() {
  const t = usePluginI18n(ID)
  const { locale } = useI18n()
  const [query, setQuery] = useState('')
  const [visible, setVisible] = useState(VISIBLE_START)
  // Minute tick so “Today” / “N min ago” don't go stale on an open page.
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000)

    return () => clearInterval(timer)
  }, [])

  const chats = useQuery({
    queryKey: ['all-chats', 'sessions'],
    queryFn: loadAllChats,
    staleTime: 20_000,
    refetchOnWindowFocus: true
  })

  const rows = chats.data?.rows ?? NO_ROWS
  const errors = chats.data?.errors ?? NO_ROWS
  const needle = query.trim().toLowerCase()

  const filtered = useMemo(() => {
    if (!needle) return rows

    return rows.filter(row => row.haystack.includes(needle))
  }, [needle, rows])

  const shown = useMemo(() => filtered.slice(0, visible), [filtered, visible])

  const groups = useMemo(() => {
    const list = []
    let key = null

    for (const row of shown) {
      const rowKey = dayLabel(row.lastActive, now, t, locale)

      if (rowKey !== key) {
        key = rowKey
        list.push({ label: rowKey, rows: [] })
      }

      list[list.length - 1].rows.push(row)
    }

    return list
  }, [shown, now, t, locale])

  const total = rows.length
  const agents = chats.data?.agents ?? 0
  const subtitle = chats.isPending ? t('loadingSubtitle') : t('subtitle', total, agents)

  const body = () => {
    if (chats.isPending) {
      return jsx('div', { className: 'ac-empty', children: jsx('span', { children: t('loading') }) })
    }

    if (chats.error) {
      return jsxs('div', {
        className: 'ac-empty',
        children: [
          jsx('span', { className: 'ac-empty-title', children: t('errorTitle') }),
          jsx('span', { className: 'ac-error', children: String(chats.error?.message || chats.error) }),
          jsx(Button, {
            onClick: () => chats.refetch(),
            size: 'xs',
            type: 'button',
            variant: 'secondary',
            children: t('retry')
          })
        ]
      })
    }

    if (rows.length === 0 && errors.length > 0) {
      return jsxs('div', {
        className: 'ac-empty',
        children: [
          jsx('span', { className: 'ac-empty-title', children: t('errorAllTitle') }),
          jsx('span', {
            className: 'ac-error',
            children: errors.map(error => `${error.profile}: ${error.message}`).join('\n')
          }),
          jsx(Button, {
            onClick: () => chats.refetch(),
            size: 'xs',
            type: 'button',
            variant: 'secondary',
            children: t('retry')
          })
        ]
      })
    }

    if (filtered.length === 0) {
      return jsxs('div', {
        className: 'ac-empty',
        children: [
          jsx('span', { className: 'ac-empty-title', children: needle ? t('noMatchTitle') : t('emptyTitle') }),
          needle ? jsx('span', { children: t('noMatch', query.trim()) }) : null
        ]
      })
    }

    return jsxs('div', {
      className: 'ac-scroll',
      children: [
        ...groups.map(group =>
          jsxs(
            'section',
            {
              children: [
                jsx('div', { className: 'ac-day', children: group.label }, 'label'),
                ...group.rows.map(row => jsx(Row, { row, now }, `${row.connectionId ?? ''}:${row.id}`))
              ]
            },
            `day:${group.label}`
          )
        ),
        filtered.length > shown.length
          ? jsx('div', {
              className: 'ac-more',
              children: jsx(Button, {
                onClick: () => setVisible(current => current + VISIBLE_STEP),
                size: 'xs',
                type: 'button',
                variant: 'secondary',
                children: t('showMore', Math.min(VISIBLE_STEP, filtered.length - shown.length))
              })
            })
          : null,
        chats.data?.truncated
          ? jsx('div', { className: 'ac-note', children: t('truncated', PAGE_LIMIT) })
          : null,
        errors.length
          ? jsx('div', {
              className: 'ac-note',
              title: errors.map(error => `${error.profile}: ${error.message}`).join('\n'),
              children: t('unreadable', errors.map(error => error.profile).join(', '))
            })
          : null
      ]
    })
  }

  return jsxs('div', {
    className: 'ac-root',
    children: [
      jsxs('header', {
        className: 'ac-head',
        children: [
          jsxs('div', {
            className: 'ac-headline',
            children: [
              jsx('h1', { className: 'ac-title', children: t('title') }),
              jsx('span', { className: 'ac-sub', children: subtitle })
            ]
          }),
          jsxs('div', {
            className: 'ac-tools',
            children: [
              jsx(SearchField, {
                'aria-label': t('searchAria'),
                onChange: value => {
                  setQuery(value)
                  setVisible(VISIBLE_START)
                },
                placeholder: t('searchPlaceholder'),
                value: query,
                variant: 'box'
              }),
              jsx(Button, {
                'aria-label': t('refreshAria'),
                onClick: () => chats.refetch(),
                size: 'icon-sm',
                title: t('refresh'),
                type: 'button',
                variant: 'ghost',
                children: jsx(icons.RefreshCw, { className: chats.isFetching ? 'ac-spin' : undefined })
              })
            ]
          })
        ]
      }),
      body()
    ]
  })
}

/* ---------------------------------------------------------------- plugin -- */

export default {
  id: ID,
  name: 'All Chats',
  register(ctx) {
    const style = document.createElement('style')

    style.dataset.plugin = ID
    style.textContent = CSS
    document.head.append(style)
    ctx.onDispose(() => style.remove())

    ctx.i18n.register(LOCALES)

    ctx.register({
      id: 'page',
      area: ROUTES_AREA,
      data: { path: ROUTE },
      render: () => jsx(AllChatsPage, {})
    })

    // Nav and palette labels are static data, so they come from the
    // module-level translator. The plugin loads before the app's i18n provider
    // hydrates the locale, so rebuild them whenever the locale changes.
    const labels = () =>
      ctx.registerMany([
        {
          id: 'nav',
          area: SIDEBAR_NAV_AREA,
          order: 30,
          data: { codicon: 'history', label: ctx.i18n.t('nav'), path: ROUTE }
        },
        {
          id: 'open',
          area: PALETTE_AREA,
          data: {
            id: 'all-chats.open',
            keywords: ['chats', 'sessions', 'all chats', 'flat', 'чаты', 'все чаты'],
            label: ctx.i18n.t('palette'),
            run: () => host.navigate(ROUTE)
          }
        }
      ])

    labels()
    ctx.i18n.onLocaleChange?.(labels)
  }
}

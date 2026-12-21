'use client'

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

export type SettingsTabId =
  | 'general'
  | 'account'
  | 'appearance'
  | 'visual'
  | 'notifications'
  | 'preferences'

export const SETTINGS_TABS: {
  id: SettingsTabId
  label: string
  description: string
  /** Controls here apply or save on their own, so the footer says so instead of showing Save. */
  autosave?: boolean
}[] = [
  {
    id: 'general',
    label: 'General',
    description: 'Your class profile and a backup of everything stored on this computer.',
  },
  {
    id: 'account',
    label: 'Account',
    description: 'The payment details printed on every invoice you issue.',
    autosave: true,
  },
  {
    id: 'appearance',
    label: 'Appearance',
    description: 'Change how the app looks.',
  },
  {
    id: 'visual',
    label: 'Visual',
    description: 'Change how typing suggestions and translated words look in the book.',
    autosave: true,
  },
  {
    id: 'notifications',
    label: 'Notifications',
    description: 'Choose which reminders and alerts you get.',
  },
  {
    id: 'preferences',
    label: 'Preferences',
    description: 'Small behaviour tweaks for your sessions.',
  },
]

function tabFromHash(): SettingsTabId {
  const hash = typeof window === 'undefined' ? '' : window.location.hash.replace('#', '')
  return SETTINGS_TABS.find((t) => t.id === hash)?.id ?? 'general'
}

/** One rounded card: title, horizontal tabs, then the active tab's rows. Deep-linkable via `#visual` etc. */
export function SettingsShell({ panels }: { panels: Record<SettingsTabId, ReactNode> }) {
  const [active, setActive] = useState<SettingsTabId>('general')
  const tabRefs = useRef<Partial<Record<SettingsTabId, HTMLButtonElement | null>>>({})

  useEffect(() => {
    setActive(tabFromHash())
    const onHash = () => setActive(tabFromHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const select = (id: SettingsTabId, focus = false) => {
    setActive(id)
    window.history.replaceState(null, '', `#${id}`)
    if (focus) tabRefs.current[id]?.focus()
  }

  const onTabsKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    const index = SETTINGS_TABS.findIndex((t) => t.id === active)
    let next = index
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (index + 1) % SETTINGS_TABS.length
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp')
      next = (index - 1 + SETTINGS_TABS.length) % SETTINGS_TABS.length
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = SETTINGS_TABS.length - 1
    else return
    e.preventDefault()
    select(SETTINGS_TABS[next]!.id, true)
  }

  const activeTab = SETTINGS_TABS.find((t) => t.id === active) ?? SETTINGS_TABS[0]!

  return (
    <div className="w-full rounded-2xl border border-[var(--border)] bg-card">
      <div className="px-6 pt-6 sm:px-8 sm:pt-7">
        <h1 className="text-lg font-semibold tracking-tight text-foreground">Settings</h1>
        <nav
          aria-label="Settings sections"
          role="tablist"
          aria-orientation="horizontal"
          onKeyDown={onTabsKeyDown}
          className="-mx-1 mt-5 flex gap-1 overflow-x-auto px-1 pb-1"
        >
          {SETTINGS_TABS.map((tab) => {
            const selected = tab.id === active
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[tab.id] = el
                }}
                type="button"
                role="tab"
                id={`settings-tab-${tab.id}`}
                aria-selected={selected}
                aria-controls={`settings-panel-${tab.id}`}
                tabIndex={selected ? 0 : -1}
                onClick={() => select(tab.id)}
                className={cn(
                  'shrink-0 rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-blue)]/35',
                  selected
                    ? 'bg-muted text-foreground'
                    : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
                )}
              >
                {tab.label}
              </button>
            )
          })}
        </nav>
      </div>

      <div
        role="tabpanel"
        id={`settings-panel-${active}`}
        aria-labelledby={`settings-tab-${active}`}
        className="px-6 pb-2 pt-7 sm:px-8"
      >
        <div className="pb-6">
          <h2 className="text-sm font-semibold tracking-tight text-foreground">{activeTab.label}</h2>
          <p className="mt-1 text-[13px] text-muted-foreground">{activeTab.description}</p>
        </div>
        <div className="border-t border-[var(--border)]">{panels[active]}</div>
        {activeTab.autosave ? (
          <p className="border-t border-[var(--border)] py-4 text-xs text-muted-foreground">
            Changes save automatically.
          </p>
        ) : null}
      </div>
    </div>
  )
}

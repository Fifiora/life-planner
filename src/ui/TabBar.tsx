import { useEffect, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { Icon, type IconName } from './Icon'
import { ThemeSwitch } from './ThemeToggle'

const TABS: { to: string; label: string; icon: IconName; end: boolean }[] = [
  { to: '/', label: 'Today', icon: 'home', end: true },
  { to: '/calendar', label: 'Calendar', icon: 'calendar', end: false },
  { to: '/health', label: 'Health', icon: 'heart', end: false },
  { to: '/study', label: 'Study', icon: 'book', end: false },
  { to: '/travel', label: 'Travel', icon: 'compass', end: false },
  { to: '/food', label: 'Food', icon: 'utensils', end: false },
  { to: '/finance', label: 'Finance', icon: 'wallet', end: false },
]

/** On a phone these live behind a "More" button so the bar stays readable; on a laptop they sit in the sidebar. */
const MORE = ['/study', '/travel', '/food']

export function TabBar({ showSettings = true }: { showSettings?: boolean }) {
  const [open, setOpen] = useState(false)
  const { pathname } = useLocation()
  useEffect(() => setOpen(false), [pathname])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])
  const link = (t: (typeof TABS)[number]) => (
    <NavLink key={t.to} to={t.to} end={t.end} className={({ isActive }) => `tab${isActive ? ' active' : ''}`}>
      <span aria-hidden className="tab-icon"><Icon name={t.icon} size="lg" /></span>
      <span>{t.label}</span>
    </NavLink>
  )
  const inMore = MORE.some((p) => pathname === p || pathname.startsWith(p + '/'))
  return (
    <nav className={`tabbar${open ? ' more-open' : ''}`} aria-label="Main">
      <div className="side-brand" aria-hidden>Life Planner</div>
      {TABS.filter((t) => t.to === '/' || t.to === '/calendar' || t.to === '/health').map(link)}
      <button type="button" className={`tab tab-morebtn${inMore ? ' active' : ''}`} aria-expanded={open} aria-controls="more-panel" onClick={() => setOpen((o) => !o)}>
        <span aria-hidden className="tab-icon"><Icon name="more" size="lg" /></span>
        <span>More</span>
      </button>
      {open && <button type="button" className="more-scrim" aria-label="Close menu" onClick={() => setOpen(false)} />}
      <div id="more-panel" className="more-panel">{TABS.filter((t) => MORE.includes(t.to)).map(link)}</div>
      {TABS.filter((t) => t.to === '/finance').map(link)}
      {showSettings && (
        <NavLink to="/settings" aria-label="Settings" className={({ isActive }) => `tab tab-settings${isActive ? ' active' : ''}`}>
          <span aria-hidden className="tab-icon"><Icon name="settings" size="lg" /></span>
          <span className="tab-label">Settings</span>
        </NavLink>
      )}
      <ThemeSwitch />
    </nav>
  )
}

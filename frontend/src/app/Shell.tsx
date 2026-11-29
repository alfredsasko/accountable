import { Link, Outlet, useMatch } from 'react-router'
import { Tooltip } from 'radix-ui'
import { Briefcase, Building2, LayoutDashboard, SquareKanban, Users, type LucideIcon } from 'lucide-react'
import ModeToggle from '@/app/ModeToggle'
import NoServerBanner from '@/app/NoServerBanner'
import styles from './Shell.module.css'

type NavItem = { to: string; label: string; icon: LucideIcon; fullName?: string }

// In order of daily use (spec 2.2)
const NAV: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/pipeline', label: 'Pipeline', icon: SquareKanban },
  { to: '/deals', label: 'Deals', icon: Briefcase },
  { to: '/contacts', label: 'Contacts', icon: Users },
  { to: '/organizations', label: 'Orgs', icon: Building2, fullName: 'Organizations' },
]

function NavItemLink({ item }: { item: NavItem }) {
  const Icon = item.icon
  // A record's page counts as its section, such as /deals/12 for Deals.
  const active = useMatch({ path: item.to, end: item.to === '/' }) !== null
  const link = (
    <Link
      to={item.to}
      className={`${styles.link} ${active ? styles.active : ''}`}
      aria-current={active ? 'page' : undefined}
      aria-label={item.fullName}
    >
      <Icon size={20} strokeWidth={2} aria-hidden="true" />
      <span>{item.label}</span>
    </Link>
  )
  if (!item.fullName) return link
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>{link}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content side="right" sideOffset={8} className={styles.tooltip}>
          {item.fullName}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  )
}

/** The 84px Midnight icon rail and the page area. */
export default function Shell() {
  return (
    <Tooltip.Provider delayDuration={300}>
      <div className={styles.shell}>
        <aside className={styles.rail}>
          <div className={styles.railInner}>
            <div className={styles.mark} aria-label="Accountable" role="img">
              A
            </div>
            <nav className={styles.nav} aria-label="Main">
              {NAV.map((item) => (
                <NavItemLink key={item.to} item={item} />
              ))}
            </nav>
            <ModeToggle />
          </div>
        </aside>
        <main className={styles.main}>
          <NoServerBanner />
          <Outlet />
        </main>
      </div>
    </Tooltip.Provider>
  )
}

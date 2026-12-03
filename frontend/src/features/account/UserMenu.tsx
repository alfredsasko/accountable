import { DropdownMenu } from 'radix-ui'
import { LogOut, Monitor, Moon, Sun, type LucideIcon } from 'lucide-react'
import { signOut, useSession } from '@/features/auth/session'
import { useTheme, type Theme } from '@/lib/mode'
import { initials } from './initials'
import styles from './UserMenu.module.css'

const THEMES: { value: Theme; label: string; icon: LucideIcon }[] = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
]

/** The initials button at the right of the top bar, and its menu (accounts.md). */
export default function UserMenu() {
  const user = useSession()
  const [theme, setTheme] = useTheme()
  if (!user) return null
  // The server sends "" when there's no display name.
  const name = user.name || user.email

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger className={styles.button} aria-label={`Account menu for ${name}`} title={name}>
        <span aria-hidden="true">{initials(name)}</span>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className={styles.menu} align="end" sideOffset={8}>
          <div className={styles.who}>
            <div className={styles.name}>{name}</div>
            {name !== user.email && <div className={styles.email}>{user.email}</div>}
          </div>
          <DropdownMenu.Label className={styles.label}>Theme</DropdownMenu.Label>
          <DropdownMenu.RadioGroup
            className={styles.themes}
            value={theme}
            onValueChange={(value) => setTheme(value as Theme)}
            aria-label="Theme"
          >
            {THEMES.map(({ value, label, icon: Icon }) => (
              <DropdownMenu.RadioItem
                key={value}
                value={value}
                className={styles.theme}
                // Keeps the menu open, so the change can be seen.
                onSelect={(event) => event.preventDefault()}
              >
                <Icon size={14} aria-hidden="true" />
                {label}
              </DropdownMenu.RadioItem>
            ))}
          </DropdownMenu.RadioGroup>
          <DropdownMenu.Separator className={styles.separator} />
          <DropdownMenu.Item className={styles.item} onSelect={() => void signOut()}>
            <LogOut size={16} aria-hidden="true" />
            Sign out
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}

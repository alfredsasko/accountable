import UserMenu from '@/features/account/UserMenu'
import SearchBox from '@/features/search/SearchBox'
import styles from './TopBar.module.css'

/** The thin bar above every page: search on the left, the user menu on the right (app.md). */
export default function TopBar() {
  return (
    <div className={styles.bar}>
      <SearchBox />
      <UserMenu />
    </div>
  )
}

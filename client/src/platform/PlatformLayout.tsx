import { Box, Building2, CreditCard, LayoutDashboard, LogOut, Menu, Search, Settings, Sliders, Users, X } from 'lucide-react'
import { Link, NavLink, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../hooks/useAuth'
import './platform.css'

const navigation = [
  { label: 'Dashboard', to: '/super-admin/dashboard', icon: LayoutDashboard },
  { label: 'Businesses', to: '/super-admin/businesses', icon: Building2 },
  { label: 'Business Admins', to: '/super-admin/business-admins', icon: Users },
  { label: 'Subscriptions', to: '/super-admin/subscriptions', icon: CreditCard },
  { label: 'Feature Control', to: '/super-admin/feature-control', icon: Sliders },
  { label: 'Settings', to: '/super-admin/settings', icon: Settings },
]

function initials(name?: string) {
  return (name || 'Super Admin')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase()
}

export function PlatformLayout() {
  const { account, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [navSearch, setNavSearch] = useState(() => searchParams.get('q') || '')

  useEffect(() => {
    setNavSearch(searchParams.get('q') || '')
  }, [location.pathname, searchParams])

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth > 768) setMobileMenuOpen(false)
    }
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  const signOut = async () => {
    await logout()
    navigate('/login', { replace: true })
  }

  const closeMenu = () => setMobileMenuOpen(false)

  const submitNavSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmed = navSearch.trim()
    navigate(trimmed ? `/super-admin/businesses?q=${encodeURIComponent(trimmed)}` : '/super-admin/businesses')
    closeMenu()
  }

  return (
    <div className="platform-shell">
      {mobileMenuOpen && (
        <button
          className="platform-sidebar-backdrop"
          type="button"
          onClick={closeMenu}
          aria-label="Close navigation menu"
        />
      )}

      <aside className={`platform-sidebar${mobileMenuOpen ? ' platform-sidebar-open' : ''}`}>
        <div className="platform-sidebar-brand-row">
          <Link className="platform-brand" to="/super-admin/dashboard" onClick={closeMenu}>
            <span className="platform-brand-mark"><Box size={19} aria-hidden="true" /></span>
            <span className="platform-brand-copy">
              <strong>StockRoom</strong>
              <small>Super Admin</small>
            </span>
          </Link>
          <button
            className="platform-mobile-close"
            type="button"
            onClick={closeMenu}
            aria-label="Close sidebar"
          >
            <X size={19} />
          </button>
        </div>

        <form className="platform-mobile-drawer-search" onSubmit={submitNavSearch} role="search">
          <Search size={15} className="platform-header-search-icon" aria-hidden="true" />
          <input
            type="search"
            aria-label="Quick search businesses"
            placeholder="Search businesses, admins…"
            value={navSearch}
            onChange={(event) => setNavSearch(event.target.value)}
          />
        </form>

        <nav className="platform-sidebar-nav" aria-label="Super Admin navigation">
          {navigation.map(({ label, to, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/super-admin/dashboard'}
              onClick={closeMenu}
              className={({ isActive }) => `platform-sidebar-link${isActive ? ' is-active' : ''}`}
            >
              <Icon size={16} strokeWidth={1.9} aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="platform-sidebar-footer">
          <div className="platform-sidebar-profile">
            <span className="platform-avatar" aria-hidden="true">{initials(account?.name)}</span>
            <span className="platform-profile-copy">
              <strong>{account?.name || 'Super Admin'}</strong>
              <small>Super Admin</small>
            </span>
          </div>
          <button className="platform-sidebar-signout" type="button" onClick={() => void signOut()}>
            <LogOut size={15} aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      <div className="platform-workspace">
        <header className="platform-header">
          <div className="platform-header-leading">
            <button
              className="platform-menu-toggle"
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={mobileMenuOpen}
            >
              <Menu size={20} />
            </button>
            <div className="platform-header-brand">
              <strong>StockRoom Platform</strong>
              <small>Platform Administration</small>
            </div>
          </div>

          <form className="platform-header-search" onSubmit={submitNavSearch} role="search">
            <Search size={15} className="platform-header-search-icon" aria-hidden="true" />
            <input
              type="search"
              aria-label="Quick search businesses"
              placeholder="Search businesses, emails, admins…"
              value={navSearch}
              onChange={(event) => setNavSearch(event.target.value)}
            />
          </form>

          <div className="platform-header-actions">
            <Link
              to="/super-admin/settings"
              className="platform-header-account"
              aria-label="Account settings"
              style={{ textDecoration: 'none' }}
            >
              <span className="platform-header-avatar" aria-hidden="true">{initials(account?.name)}</span>
            </Link>
            <button className="platform-header-logout" type="button" onClick={() => void signOut()}>
              <LogOut size={15} aria-hidden="true" />
              <span>Sign out</span>
            </button>
          </div>
        </header>
        <main className="platform-main">
          <Outlet />
        </main>
      </div>
    </div>
  )
}

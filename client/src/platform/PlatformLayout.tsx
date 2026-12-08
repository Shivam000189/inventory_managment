import {
  Bell,
  Box,
  Building2,
  CreditCard,
  LayoutDashboard,
  LogOut,
  Menu,
  MoreVertical,
  Search,
  Settings,
  Sliders,
  Users,
  X,
} from 'lucide-react'
import { Link, NavLink, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useAuth } from '../hooks/useAuth'
import { platformApi } from './platformApi'
import './platform.css'

const navGroups = [
  {
    label: 'Overview',
    items: [{ label: 'Platform Overview', to: '/super-admin/dashboard', icon: LayoutDashboard }],
  },
  {
    label: 'Tenants',
    items: [
      { label: 'Businesses', to: '/super-admin/businesses', icon: Building2 },
      { label: 'Business Admins', to: '/super-admin/business-admins', icon: Users },
    ],
  },
  {
    label: 'Billing & Plans',
    items: [{ label: 'Subscriptions & Plans', to: '/super-admin/subscriptions', icon: CreditCard }],
  },
  {
    label: 'System',
    items: [
      { label: 'Feature Control', to: '/super-admin/feature-control', icon: Sliders },
      { label: 'Settings', to: '/super-admin/settings', icon: Settings },
    ],
  },
]

const mobileTabs = [
  { label: 'Home', to: '/super-admin/dashboard', icon: LayoutDashboard },
  { label: 'Businesses', to: '/super-admin/businesses', icon: Building2 },
  { label: 'Admins', to: '/super-admin/business-admins', icon: Users },
  { label: 'Plans', to: '/super-admin/subscriptions', icon: CreditCard },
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

interface PlatformNotif {
  id: string
  title: string
  detail: string
  time: string
  to: string
}

export function PlatformLayout() {
  const { account, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [navSearch, setNavSearch] = useState(() => searchParams.get('q') || '')
  const [notifOpen, setNotifOpen] = useState(false)
  const [profileMenuOpen, setProfileMenuOpen] = useState(false)
  const [notifications, setNotifications] = useState<PlatformNotif[]>([])
  const [compactSidebar, setCompactSidebar] = useState(() => localStorage.getItem('sr_platform_compact') === 'true')
  const [textSize, setTextSize] = useState<'sm' | 'md' | 'lg'>(() => {
    const saved = localStorage.getItem('sr_platform_text_size')
    return saved === 'sm' || saved === 'lg' ? saved : 'md'
  })

  const notifRef = useRef<HTMLDivElement>(null)
  const profileMenuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setNavSearch(searchParams.get('q') || '')
  }, [location.pathname, searchParams])

  useEffect(() => {
    const syncPrefs = () => {
      setCompactSidebar(localStorage.getItem('sr_platform_compact') === 'true')
      const saved = localStorage.getItem('sr_platform_text_size')
      setTextSize(saved === 'sm' || saved === 'lg' ? saved : 'md')
    }
    window.addEventListener('stockroom:platform-prefs', syncPrefs)
    return () => window.removeEventListener('stockroom:platform-prefs', syncPrefs)
  }, [])

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth > 768) setMobileMenuOpen(false)
    }
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  useEffect(() => {
    if (!notifOpen && !profileMenuOpen) return
    const handleOutside = (event: MouseEvent) => {
      const target = event.target as Node
      if (notifOpen && notifRef.current && !notifRef.current.contains(target)) {
        setNotifOpen(false)
      }
      if (profileMenuOpen && profileMenuRef.current && !profileMenuRef.current.contains(target)) {
        setProfileMenuOpen(false)
      }
    }
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setNotifOpen(false)
        setProfileMenuOpen(false)
      }
    }
    window.addEventListener('mousedown', handleOutside)
    window.addEventListener('keydown', handleKey)
    return () => {
      window.removeEventListener('mousedown', handleOutside)
      window.removeEventListener('keydown', handleKey)
    }
  }, [notifOpen, profileMenuOpen])

  useEffect(() => {
    let active = true
    Promise.all([
      platformApi.overview().catch(() => null),
      platformApi.subscriptions({ page: 1, limit: 10 }).catch(() => null),
    ]).then(([ov, subs]) => {
      if (!active) return
      const list: PlatformNotif[] = []
      const suspendedCount = ov?.businesses?.suspended ?? 0
      const createdThisMonthCount = ov?.businesses?.createdThisMonth ?? 0
      if (suspendedCount > 0) {
        list.push({
          id: 'suspended-biz',
          title: `${suspendedCount} suspended workspace${suspendedCount > 1 ? 's' : ''}`,
          detail: 'Review suspended tenant status and billing standing.',
          time: 'Attention',
          to: '/super-admin/businesses?status=suspended',
        })
      }
      if (createdThisMonthCount > 0) {
        list.push({
          id: 'new-biz',
          title: `${createdThisMonthCount} new business${createdThisMonthCount > 1 ? 'es' : ''} onboarded`,
          detail: 'Provisioned across StockRoom workspaces this month.',
          time: 'This month',
          to: '/super-admin/businesses',
        })
      }
      const expiringSoon = (subs?.items || []).filter((item) => {
        const endsAt = item.subscription?.endsAt
        if (!endsAt) return false
        const diffDays = (new Date(endsAt).getTime() - Date.now()) / (1000 * 60 * 60 * 24)
        return diffDays <= 30
      })
      if (expiringSoon.length > 0) {
        list.push({
          id: 'expiring-subs',
          title: `${expiringSoon.length} subscription${expiringSoon.length > 1 ? 's' : ''} expiring within 30d`,
          detail: expiringSoon.map((s) => s.businessName).slice(0, 2).join(', '),
          time: 'Renewal',
          to: '/super-admin/subscriptions',
        })
      }
      if (list.length === 0) {
        list.push({
          id: 'all-healthy',
          title: 'All platform services operational',
          detail: `${ov?.businesses?.active ?? 0} active workspaces running normally.`,
          time: 'Just now',
          to: '/super-admin/dashboard',
        })
      }
      setNotifications(list)
    })
    return () => {
      active = false
    }
  }, [location.pathname])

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
    <div
      className={`platform-shell${compactSidebar ? ' is-compact-sidebar' : ''}`}
      data-text-size={textSize}
    >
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
          {navGroups.map((group) => (
            <div className="platform-nav-group" key={group.label}>
              <div className="platform-nav-group-label">{group.label}</div>
              {group.items.map(({ label, to, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={to === '/super-admin/dashboard'}
                  onClick={closeMenu}
                  title={compactSidebar ? label : undefined}
                  className={({ isActive }) => `platform-sidebar-link${isActive ? ' is-active' : ''}`}
                >
                  <Icon size={16} strokeWidth={1.9} aria-hidden="true" />
                  <span>{label}</span>
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="platform-sidebar-footer" ref={profileMenuRef}>
          <div className="platform-sidebar-profile-card">
            <Link
              to="/super-admin/settings"
              onClick={closeMenu}
              className="platform-sidebar-profile-link"
            >
              <span className="platform-avatar" aria-hidden="true">{initials(account?.name)}</span>
              <span className="platform-profile-copy">
                <strong>{account?.name || 'Super Admin'}</strong>
                <small>Super Admin</small>
              </span>
            </Link>
            <button
              type="button"
              className="platform-icon-ghost"
              aria-label="Account actions"
              aria-expanded={profileMenuOpen}
              onClick={() => setProfileMenuOpen((v) => !v)}
            >
              <MoreVertical size={15} />
            </button>
          </div>
          {profileMenuOpen && (
            <div className="platform-popover platform-profile-popover" role="menu">
              <button
                type="button"
                className="platform-popover-item"
                role="menuitem"
                onClick={() => {
                  setProfileMenuOpen(false)
                  closeMenu()
                  navigate('/super-admin/settings')
                }}
              >
                <Settings size={14} />
                <span>Platform Settings</span>
              </button>
              <button
                type="button"
                className="platform-popover-item is-danger"
                role="menuitem"
                onClick={() => {
                  setProfileMenuOpen(false)
                  void signOut()
                }}
              >
                <LogOut size={14} />
                <span>Sign out</span>
              </button>
            </div>
          )}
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
            <div className="platform-notif-wrap" ref={notifRef}>
              <button
                type="button"
                className="platform-notif-btn"
                aria-label="Notifications"
                aria-expanded={notifOpen}
                onClick={() => setNotifOpen((v) => !v)}
              >
                <Bell size={16} />
                {notifications.length > 0 && (
                  <span className="platform-notif-badge">{notifications.length}</span>
                )}
              </button>
              {notifOpen && (
                <div className="platform-popover platform-notif-popover">
                  <div className="platform-notif-head">
                    <strong>Notifications</strong>
                    <span className="platform-pill-count">{notifications.length}</span>
                  </div>
                  <div className="platform-notif-list">
                    {notifications.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        className="platform-notif-item"
                        onClick={() => {
                          setNotifOpen(false)
                          navigate(n.to)
                        }}
                      >
                        <div className="platform-notif-item-top">
                          <strong>{n.title}</strong>
                          <span>{n.time}</span>
                        </div>
                        <p>{n.detail}</p>
                      </button>
                    ))}
                  </div>
                  <div className="platform-notif-foot">
                    <Link to="/super-admin/businesses" onClick={() => setNotifOpen(false)}>
                      View all businesses →
                    </Link>
                  </div>
                </div>
              )}
            </div>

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
        <nav className="platform-mobile-bottom-bar" aria-label="Mobile quick navigation">
          {mobileTabs.map(({ label, to, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/super-admin/dashboard'}
              className={({ isActive }) => `platform-mobile-tab${isActive ? ' is-active' : ''}`}
            >
              <Icon size={17} aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
      </div>
    </div>
  )
}

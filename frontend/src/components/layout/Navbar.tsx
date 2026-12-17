import React, { useState, useRef, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useModuleFilter, ModuleFilterType } from '../../context/ModuleFilterContext';
import { useWorkCategory } from '../../context/WorkCategoryContext';
import { LogOut, Menu, Sun, Moon, Search, Bell, Maximize, Minimize, ChevronDown, User as UserIcon, Check, Layers, Key, Settings as SettingsIcon } from 'lucide-react';
import { apiRequest } from '../../services/api';

interface NavbarProps {
  onToggleSidebar: () => void;
  theme?: 'dark' | 'light';
  onToggleTheme?: () => void;
  currentPage?: string;
  onNavigate?: (page: string) => void;
}

export const Navbar: React.FC<NavbarProps> = ({ onToggleSidebar, theme = 'dark', onToggleTheme, currentPage = 'Dashboard', onNavigate }) => {
  const { user, logout } = useAuth();
  const { moduleFilter, setModuleFilter } = useModuleFilter();
  const { clientModuleConfiguration, isLabourEnabled, isMaterialEnabled, isDisciplineEnabled } = useWorkCategory();

  // Automatically lock moduleFilter when the installation is configured for a single module
  useEffect(() => {
    if (clientModuleConfiguration === 'labour_only' && moduleFilter !== 'labour') {
      setModuleFilter('labour');
    } else if (clientModuleConfiguration === 'materials_only' && moduleFilter !== 'materials') {
      setModuleFilter('materials');
    } else if (clientModuleConfiguration === 'discipline_only' && moduleFilter !== 'discipline') {
      setModuleFilter('discipline');
    }
  }, [clientModuleConfiguration, moduleFilter, setModuleFilter]);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showNotifMenu, setShowNotifMenu] = useState(false);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  
  const [activeCheckIn, setActiveCheckIn] = useState<any>(null);
  const [loadingPunch, setLoadingPunch] = useState(false);

  const profileRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLDivElement>(null);
  
  const [searchQuery, setSearchQuery] = useState('');
  const [showSearchResults, setShowSearchResults] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const searchablePages = [
    { title: 'Dashboard', page: 'dashboard' },
    { title: 'Customers', page: 'customers' },
    { title: 'Quotations', page: 'quotations' },
    { title: 'Planning Workspace', page: 'planning/workspace' },
    { title: 'Project Workspace', page: 'project/workspace' },
    { title: 'Project: Monthly Invoice', page: 'project/monthly-invoice' },
    { title: 'Master Management', page: 'masters' },
    { title: 'Master: Project Types', page: 'masters?tab=project-types' },
    { title: 'Master: Discipline Templates', page: 'masters?tab=wbs-templates' },
    { title: 'Master: Terms & Conditions', page: 'masters?tab=terms' },
    { title: 'Master: Materials', page: 'masters?tab=materials' },
    { title: 'Master: Employees', page: 'masters?tab=employees' },
    { title: 'Master: Labour', page: 'masters?tab=labour' },
    { title: 'Master: Units', page: 'masters?tab=units' },
    { title: 'Master: Communities', page: 'masters?tab=communities' },
    { title: 'Master: Currency', page: 'masters?tab=currency' },
    { title: 'Master: Taxes', page: 'masters?tab=taxes' },
    { title: 'Master: Calendars', page: 'masters?tab=calendars' },
    { title: 'Reports Hub', page: 'reports' },
    { title: 'Report: Project Work', page: 'reports/project-work' },
    { title: 'Report: Project P&L', page: 'reports/project-profit-loss' },
    { title: 'Report: Planned vs Actual', page: 'reports/planned-vs-actual' },
    { title: 'Report: Attendance', page: 'reports/attendance' },
    { title: 'Report: Cost & Budget', page: 'reports/cost' },
    { title: 'Report: Labour & Employee', page: 'reports/labour-employee' },
    { title: 'Report: Quotation', page: 'reports/quotation' },
    { title: 'Report: Discipline', page: 'reports/wbs' },
    { title: 'Report: Invoices', page: 'reports/invoice' },
    { title: 'Settings', page: 'settings' },
    { title: 'Support', page: 'support' }
  ];

  const roleName = String(user?.role_name || '');
  const isSuperAdmin = roleName === 'Super Admin' || user?.role_id === 4 || user?.employee_code === 'SUPERADMIN001';
  const [superAdminOrgs, setSuperAdminOrgs] = useState<Array<{ profile_id: number; company_name: string }>>([]);
  const [selectedOrgId, setSelectedOrgId] = useState<string>(() => localStorage.getItem('pms_superadmin_org_id') || '');

  useEffect(() => {
    if (!isSuperAdmin) return;
    apiRequest<Array<{ profile_id: number; company_name: string }>>('/company-profile/organizations')
      .then((res) => {
        if (res.success && Array.isArray(res.data)) setSuperAdminOrgs(res.data);
      })
      .catch(() => {});
  }, [isSuperAdmin]);
  const isAdmin = roleName === 'Admin' || user?.role_id === 1;
  const isManager = roleName === 'Manager' || roleName === 'Project Manager' || user?.role_id === 2 || user?.role_id === 2540;
  const isEmployee = roleName === 'Employee' || user?.role_id === 3 || user?.role_id === 2541 || user?.role_id === 2542;
  const isSuperOrAdmin = isSuperAdmin || isAdmin;

  const accessibleSearchPages = searchablePages.filter((p) => {
    if (p.page === 'settings') return isSuperOrAdmin;
    if (p.page.startsWith('settings/')) return isSuperAdmin;
    if (p.page.startsWith('masters')) return isSuperOrAdmin;
    if (p.page.startsWith('quotations')) return isSuperOrAdmin;
    if (p.page.startsWith('reports')) return !isEmployee;
    if (p.page === 'planning/workspace') return !isEmployee;
    return true;
  });

  const filteredPages = accessibleSearchPages.filter(p => 
    p.title.toLowerCase().includes(searchQuery.toLowerCase())
  );
  
  const getPageTitle = (page: string) => {
    if (page === 'project/monthly-invoice' || page === 'project/invoices' || page === 'invoices') return 'Monthly Invoice';
    if (page.startsWith('project/workspace')) return 'Project Workspace';
    if (page.startsWith('planning/workspace')) return 'Planning Workspace';
    if (page.startsWith('reports/')) return 'Reports';
    if (page.startsWith('masters')) return 'Master Management';
    return page.charAt(0).toUpperCase() + page.slice(1);
  };
  const pageTitle = getPageTitle(currentPage);

  const fetchNotifications = async () => {
    const token = localStorage.getItem('access_token');
    if (!token) return;
    try {
      const res = await apiRequest<any[]>('/notifications');
      if (res.success && res.data) {
        setNotifications(res.data);
        setUnreadCount(res.data.filter(n => !n.is_read).length);
      }
    } catch {
      // Safe fallback for background polling
    }
  };

  const fetchActiveStatus = async () => {
    const token = localStorage.getItem('access_token');
    if (!token) return;
    try {
      const res = await apiRequest<any>('/attendance/active');
      if (res.success) {
        setActiveCheckIn(res.data || null);
      }
    } catch {
      // Safe fallback for background polling
    }
  };

  useEffect(() => {
    fetchNotifications();
    fetchActiveStatus();
    const interval = setInterval(() => {
      fetchNotifications();
      fetchActiveStatus();
    }, 30000); // refresh every 30s
    return () => clearInterval(interval);
  }, []);

  const markAllAsRead = async () => {
    await apiRequest('/notifications/mark-all-read', { method: 'PUT' });
    fetchNotifications();
    setShowNotifMenu(false);
  };

  // Close dropdown on click outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (profileRef.current && !profileRef.current.contains(event.target as Node)) {
        setShowProfileMenu(false);
      }
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setShowNotifMenu(false);
      }
      if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
        setShowSearchResults(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [profileRef, notifRef, searchRef]);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(err => {
        console.error(`Error attempting to enable fullscreen: ${err.message}`);
      });
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen();
      }
    }
  };

  // Listen for sidebar click
  useEffect(() => {
    const handleToggle = () => setShowNotifMenu(prev => !prev);
    document.addEventListener('toggleNotifications', handleToggle);
    return () => document.removeEventListener('toggleNotifications', handleToggle);
  }, []);

  const getLocationPayload = (): Promise<{ latitude?: number; longitude?: number; address?: string }> => {
    return new Promise((resolve) => {
      if (!navigator.geolocation) {
        resolve({ address: 'Manual Web Punch (No GPS Support)' });
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          resolve({
            latitude: lat,
            longitude: lng,
            address: `Site GPS: ${lat.toFixed(6)}, ${lng.toFixed(6)}`,
          });
        },
        () => {
          resolve({ address: 'Manual Punch (Location Access Denied)' });
        },
        { timeout: 8000, enableHighAccuracy: true }
      );
    });
  };

  const handlePunch = async () => {
    setLoadingPunch(true);
    try {
      const geo = await getLocationPayload();
      if (activeCheckIn) {
        // punch out
        const res = await apiRequest('/attendance/check-out', {
          method: 'POST',
          body: JSON.stringify({
            attendance_id: activeCheckIn.attendance_id,
            latitude: geo.latitude,
            longitude: geo.longitude,
            address: geo.address,
          }),
        });
        if (res.success) {
          setActiveCheckIn(null);
          document.dispatchEvent(new Event('attendanceUpdated'));
        } else {
          alert(res.message || 'Punch Out failed');
        }
      } else {
        // punch in
        const res = await apiRequest('/attendance/check-in', {
          method: 'POST',
          body: JSON.stringify({
            latitude: geo.latitude,
            longitude: geo.longitude,
            address: geo.address,
          }),
        });
        if (res.success) {
          setActiveCheckIn(res.data);
          document.dispatchEvent(new Event('attendanceUpdated'));
        } else {
          alert(res.message || 'Punch In failed');
        }
      }
    } catch (e: any) {
      console.error(e);
      alert(e.message || 'Attendance action failed');
    }
    setLoadingPunch(false);
  };

  return (
    <header className="top-navbar" style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: '0.75rem 1.5rem',
      backgroundColor: 'var(--bg-card)',
      borderBottom: '1px solid var(--border-color)',
      height: '70px',
      position: 'sticky',
      top: 0,
      zIndex: 20
    }}>
      {/* Left Section */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem', minWidth: 0 }}>
        <button 
          className="hamburger-btn" 
          onClick={onToggleSidebar}
          style={{
            background: 'transparent',
            border: 'none',
            color: 'var(--text-primary)',
            cursor: 'pointer',
            padding: '0',
            flexShrink: 0,
          }}
        >
          <Menu size={24} />
        </button>
        
        <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
          <span className="navbar-welcome" style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary)' }}>
            Welcome back, {user?.name || 'User'} 👋
          </span>
        </div>
      </div>

      {/* Right Section */}
      <div className="navbar-right-icons" style={{ display: 'flex', alignItems: 'center', gap: '1.25rem', flexShrink: 0 }}>
        
        {/* Module Filter Dropdown or Locked Installation Badge */}
        {clientModuleConfiguration === 'labour_only' ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', background: 'rgba(16, 185, 129, 0.1)', padding: '0.35rem 0.65rem', borderRadius: '8px', border: '1px solid #10b981' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#10b981' }}>👷 Module: Labour</span>
          </div>
        ) : clientModuleConfiguration === 'materials_only' ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', background: 'rgba(245, 158, 11, 0.1)', padding: '0.35rem 0.65rem', borderRadius: '8px', border: '1px solid #f59e0b' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#f59e0b' }}>📦 Module: Materials</span>
          </div>
        ) : clientModuleConfiguration === 'discipline_only' ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', background: 'rgba(99, 102, 241, 0.1)', padding: '0.35rem 0.65rem', borderRadius: '8px', border: '1px solid #6366f1' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#6366f1' }}>🏛️ Module: Discipline</span>
          </div>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', background: 'var(--input-bg)', padding: '0.35rem 0.65rem', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
            <Layers size={14} color="#6366f1" />
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Module:</span>
          {false && isSuperAdmin && superAdminOrgs.length > 0 && (
            <select
              aria-label="Switch Organization"
              value={selectedOrgId}
              onChange={(e) => {
                const val = e.target.value;
                setSelectedOrgId(val);
                if (val) localStorage.setItem('pms_superadmin_org_id', val);
                else localStorage.removeItem('pms_superadmin_org_id');
                window.location.reload();
              }}
              style={{
                padding: '0.3rem 0.55rem',
                borderRadius: '8px',
                border: '1px solid var(--border-color)',
                background: 'var(--bg-card)',
                color: 'var(--text-primary)',
                fontSize: '0.78rem',
                fontWeight: 600,
                maxWidth: '180px',
                cursor: 'pointer',
              }}
            >
              <option value="">All Organizations</option>
              {superAdminOrgs.map((org) => (
                <option key={org.profile_id} value={String(org.profile_id)}>
                  {org.company_name}
                </option>
              ))}
            </select>
          )}
            <select
              value={moduleFilter}
              onChange={(e) => setModuleFilter(e.target.value as ModuleFilterType)}
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--text-primary)',
                fontSize: '0.8rem',
                fontWeight: 600,
                outline: 'none',
                cursor: 'pointer'
              }}
            >
              <option value="all" style={{ background: 'var(--bg-card)', color: 'var(--text-primary)' }}>All Modules</option>
              {isLabourEnabled && <option value="labour" style={{ background: 'var(--bg-card)', color: 'var(--text-primary)' }}>Labour</option>}
              {isMaterialEnabled && <option value="materials" style={{ background: 'var(--bg-card)', color: 'var(--text-primary)' }}>Materials</option>}
              {isDisciplineEnabled && <option value="discipline" style={{ background: 'var(--bg-card)', color: 'var(--text-primary)' }}>Discipline</option>}
            </select>
          </div>
        )}

        {/* Search Bar (Design 2) */}
        <div className="navbar-search" style={{ position: 'relative', display: 'flex', alignItems: 'center' }} ref={searchRef}>
          <Search size={15} color="var(--text-muted)" style={{ position: 'absolute', left: '12px', pointerEvents: 'none' }} />
          <input 
            type="text" 
            placeholder="Search (Ctrl+/)" 
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setShowSearchResults(true);
            }}
            onFocus={(e) => { 
              e.currentTarget.style.width = '240px'; 
              e.currentTarget.style.borderColor = '#6366f1'; 
              if (searchQuery) setShowSearchResults(true);
            }}
            style={{
              padding: '0.45rem 1rem 0.45rem 2.2rem',
              borderRadius: '20px',
              border: '1px solid var(--border-color)',
              background: 'var(--input-bg)',
              color: 'var(--text-primary)',
              fontSize: '0.82rem',
              width: '180px',
              outline: 'none',
              transition: 'all 0.2s ease',
            }}
          />
          {showSearchResults && searchQuery && (
            <div style={{
              position: 'absolute',
              top: 'calc(100% + 10px)',
              left: 0,
              width: '100%',
              minWidth: '240px',
              background: 'var(--bg-card)',
              border: '1px solid var(--border-color)',
              borderRadius: '12px',
              boxShadow: '0 10px 25px rgba(0,0,0,0.5)',
              zIndex: 50,
              overflow: 'hidden'
            }}>
              {filteredPages.length > 0 ? (
                filteredPages.map(p => (
                  <div
                    key={p.page}
                    onClick={() => {
                      if (onNavigate) onNavigate(p.page);
                      setShowSearchResults(false);
                      setSearchQuery('');
                    }}
                    style={{
                      padding: '0.75rem 1rem',
                      cursor: 'pointer',
                      color: 'var(--text-primary)',
                      borderBottom: '1px solid var(--border-color)',
                      fontSize: '0.85rem'
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(99, 102, 241, 0.1)'}
                    onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                  >
                    {p.title}
                  </div>
                ))
              ) : (
                <div style={{ padding: '1rem', textAlign: 'center', color: '#94a3b8', fontSize: '0.85rem' }}>
                  No results found
                </div>
              )}
            </div>
          )}
        </div>

        {/* Action Icons */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', color: '#94a3b8' }}>
          
          {/* Punch Button */}
          {(user?.role_name === 'Employee' || user?.role_name === 'Manager' || user?.role_name === 'Project Manager' || user?.role_name === 'Site Engineer' || user?.role_name === 'Store Keeper') && (
            <button
              className="navbar-punch-btn"
              onClick={handlePunch}
              disabled={loadingPunch}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                background: activeCheckIn ? 'rgba(239, 68, 68, 0.1)' : 'rgba(34, 197, 94, 0.1)',
                color: activeCheckIn ? '#ef4444' : '#22c55e',
                border: `1px solid ${activeCheckIn ? 'rgba(239, 68, 68, 0.2)' : 'rgba(34, 197, 94, 0.2)'}`,
                padding: '0.4rem 1rem',
                borderRadius: '8px',
                fontWeight: 600,
                fontSize: '0.8rem',
                cursor: loadingPunch ? 'not-allowed' : 'pointer',
                opacity: loadingPunch ? 0.7 : 1,
                transition: 'all 0.2s ease',
              }}
            >
              {loadingPunch ? (
                <span className="spinner" style={{ width: '14px', height: '14px', borderTopColor: 'currentColor' }} />
              ) : (
                <span style={{
                  width: '8px',
                  height: '8px',
                  borderRadius: '50%',
                  backgroundColor: 'currentColor',
                  boxShadow: `0 0 8px currentColor`,
                  flexShrink: 0,
                }} />
              )}
              <span>{activeCheckIn ? 'Punch Out' : 'Punch In'}</span>
            </button>
          )}

          {/* Theme Toggle — hidden on mobile */}
          {onToggleTheme && (
            <button
              className="navbar-theme-btn"
              onClick={onToggleTheme}
              style={{
                background: 'transparent',
                border: 'none',
                color: 'inherit',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                padding: 0,
                minWidth: '28px',
                minHeight: '28px',
              }}
              title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Mode`}
            >
              {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </button>
          )}

          {/* Notifications */}
          <div style={{ position: 'relative', cursor: 'pointer' }} ref={notifRef}>
            <div onClick={() => setShowNotifMenu(!showNotifMenu)} style={{ minWidth: '28px', minHeight: '28px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Bell size={18} />
              {unreadCount > 0 && (
                <span style={{
                  position: 'absolute',
                  top: '-6px',
                  right: '-6px',
                  background: '#ef4444',
                  color: '#fff',
                  fontSize: '0.6rem',
                  fontWeight: 700,
                  width: '16px',
                  height: '16px',
                  borderRadius: '50%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  border: '2px solid var(--bg-card)'
                }}>
                  {unreadCount}
                </span>
              )}
            </div>

            {/* Notification Dropdown Menu */}
            {showNotifMenu && (
              <div className="notif-dropdown" style={{
                position: 'absolute',
                top: 'calc(100% + 15px)',
                right: '-10px',
                background: 'var(--bg-card)',
                border: '1px solid var(--border-color)',
                borderRadius: '12px',
                width: '320px',
                maxHeight: '400px',
                overflowY: 'auto',
                boxShadow: '0 10px 25px rgba(0,0,0,0.5)',
                zIndex: 9999,
                display: 'flex',
                flexDirection: 'column'
              }}>
                <div style={{ padding: '1rem', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', position: 'sticky', top: 0, background: 'var(--bg-card)', zIndex: 1 }}>
                  <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>Notifications</span>
                  {unreadCount > 0 && (
                    <button onClick={markAllAsRead} style={{ background: 'transparent', border: 'none', color: '#6366f1', fontSize: '0.8rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                      <Check size={14} /> Mark all read
                    </button>
                  )}
                </div>
                {notifications.length === 0 ? (
                  <div style={{ padding: '2rem', textAlign: 'center', color: '#94a3b8', fontSize: '0.85rem' }}>
                    No notifications
                  </div>
                ) : (
                  notifications.map((n) => (
                    <div key={n.notification_id} style={{
                      padding: '1rem',
                      borderBottom: '1px solid var(--border-color)',
                      background: n.is_read ? 'transparent' : 'rgba(99, 102, 241, 0.05)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.25rem'
                    }}>
                      <div style={{ fontWeight: 600, fontSize: '0.85rem', color: n.is_read ? 'var(--text-primary)' : '#6366f1' }}>
                        {n.title}
                      </div>
                      <div style={{ fontSize: '0.8rem', color: '#94a3b8', lineHeight: 1.4 }}>
                        {n.message}
                      </div>
                      <div style={{ fontSize: '0.7rem', color: '#64748b', marginTop: '0.25rem' }}>
                        {new Date(n.created_at).toLocaleString()}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Fullscreen — hidden on mobile */}
          <div onClick={toggleFullscreen} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', minWidth: '28px', minHeight: '28px' }} title="Toggle Fullscreen" className="navbar-fullscreen">
            {isFullscreen ? <Minimize size={18} /> : <Maximize size={18} />}
          </div>
        </div>

        {/* User Profile */}
        {user && (
          <div style={{ position: 'relative' }} ref={profileRef}>
            <div 
              style={{ 
                display: 'flex', 
                alignItems: 'center', 
                gap: '0.75rem', 
                cursor: 'pointer',
              }}
              onClick={() => setShowProfileMenu(!showProfileMenu)}
            >
              <div style={{ position: 'relative', flexShrink: 0 }}>
                <div
                  style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '50%',
                    background: 'linear-gradient(135deg, #6366f1 0%, #a855f7 100%)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#fff',
                    fontWeight: 700,
                    fontSize: '1rem'
                  }}
                >
                  {user.name.charAt(0)}
                </div>
                {/* Online indicator */}
                <div style={{
                  position: 'absolute',
                  bottom: '0',
                  right: '0',
                  width: '10px',
                  height: '10px',
                  background: '#10b981',
                  borderRadius: '50%',
                  border: '2px solid var(--bg-card)'
                }} />
              </div>
              
              <div className="navbar-user-name" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <div style={{ textAlign: 'left', display: 'flex', flexDirection: 'column' }}>
                  <div style={{ fontWeight: 600, fontSize: '0.85rem', color: 'var(--text-primary)', lineHeight: 1.2 }}>
                    {user.name}
                  </div>
                  <div className="navbar-user-role" style={{ fontSize: '0.7rem', color: '#94a3b8' }}>
                    {user.role_name}
                  </div>
                </div>
                <ChevronDown className="navbar-chevron" size={14} color="#94a3b8" />
              </div>
            </div>

            {/* Profile Dropdown Menu */}
            {showProfileMenu && (
              <div style={{
                position: 'absolute',
                top: 'calc(100% + 10px)',
                right: '0',
                background: 'var(--bg-primary)',
                border: '1px solid var(--border-color)',
                borderRadius: '12px',
                padding: '0.5rem',
                minWidth: '180px',
                boxShadow: '0 10px 25px rgba(0,0,0,0.5)',
                zIndex: 9999
              }}>
                <button 
                  onClick={() => { setShowProfileMenu(false); if (onNavigate) onNavigate('profile'); }}
                  style={{ width: '100%', display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.65rem 0.75rem', borderRadius: '8px', border: 'none', background: 'transparent', color: 'var(--text-primary)', cursor: 'pointer', textAlign: 'left', fontSize: '0.86rem' }}
                >
                  <UserIcon size={16} /> My Profile
                </button>
                <button 
                  onClick={() => { setShowProfileMenu(false); if (onNavigate) onNavigate('change-password'); }}
                  style={{ width: '100%', display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.65rem 0.75rem', borderRadius: '8px', border: 'none', background: 'transparent', color: 'var(--text-primary)', cursor: 'pointer', textAlign: 'left', fontSize: '0.86rem' }}
                >
                  <Key size={16} /> Change Password
                </button>
                {isSuperAdmin && (
                  <button 
                    onClick={() => { setShowProfileMenu(false); if (onNavigate) onNavigate('settings'); }}
                    style={{ width: '100%', display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.65rem 0.75rem', borderRadius: '8px', border: 'none', background: 'transparent', color: 'var(--text-primary)', cursor: 'pointer', textAlign: 'left', fontSize: '0.86rem' }}
                  >
                    <SettingsIcon size={16} /> System Settings
                  </button>
                )}
                <div style={{ height: '1px', background: 'var(--border-color)', margin: '0.35rem 0' }} />
                <button 
                  onClick={() => { setShowProfileMenu(false); logout(); }}
                  style={{ width: '100%', display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.65rem 0.75rem', borderRadius: '8px', border: 'none', background: 'transparent', color: '#ef4444', cursor: 'pointer', textAlign: 'left', fontSize: '0.86rem' }}
                >
                  <LogOut size={16} /> Logout
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </header>
  );
};

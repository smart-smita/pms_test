import React, { useEffect, useMemo, useState } from 'react';
import { ShieldCheck, Plus, Save, Lock } from 'lucide-react';
import { apiRequest } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { showError, showSuccess } from '../../utils/toast';
import { Button } from '../common/Button';
import { Badge } from '../common/Badge';
import { Modal } from '../common/Modal';

export const RolePermissionManagementTab: React.FC = () => {
  const { user } = useAuth();
  const isSuperAdmin = String(user?.role_name || '').toLowerCase() === 'super admin' || String(user?.role_name || '').toLowerCase() === 'superadmin';

  const [roles, setRoles] = useState<any[]>([]);
  const [allPermissions, setAllPermissions] = useState<any[]>([]);
  const [selectedRoleId, setSelectedRoleId] = useState<number | null>(null);
  const [assignedIds, setAssignedIds] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [isNewRoleOpen, setIsNewRoleOpen] = useState(false);
  const [newRoleForm, setNewRoleForm] = useState({ role_name: '', description: '' });

  const loadData = async () => {
    setLoading(true);
    const [rRes, pRes] = await Promise.all([
      apiRequest('/roles'),
      apiRequest('/roles/permissions'),
    ]);
    if (rRes.success) {
      const list = Array.isArray(rRes.data) ? rRes.data : [];
      setRoles(list);
      if (!selectedRoleId && list.length > 0) {
        const firstEditable = list.find((r: any) => !['super admin', 'superadmin'].includes(String(r.role_name || '').toLowerCase())) || list[0];
        setSelectedRoleId(firstEditable.role_id);
      }
    } else {
      showError(rRes.message || 'Failed to load roles');
    }
    if (pRes.success) {
      setAllPermissions(Array.isArray(pRes.data) ? pRes.data : []);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (!selectedRoleId) return;
    (async () => {
      const res = await apiRequest(`/roles/${selectedRoleId}/permissions`);
      if (res.success && res.data) {
        const perms = Array.isArray(res.data.permissions) ? res.data.permissions : [];
        setAssignedIds(new Set(perms.map((p: any) => Number(p.id))));
      }
    })();
  }, [selectedRoleId]);

  const groupedPermissions = useMemo(() => {
    const groups: Record<string, any[]> = {};
    for (const p of allPermissions) {
      const mod = String(p.module || 'general');
      if (!groups[mod]) groups[mod] = [];
      groups[mod].push(p);
    }
    return Object.entries(groups).sort((a, b) => a[0].localeCompare(b[0]));
  }, [allPermissions]);

  const selectedRole = roles.find((r) => r.role_id === selectedRoleId);
  const selectedRoleLower = String(selectedRole?.role_name || '').toLowerCase();
  const isLockedRole =
    selectedRoleLower === 'super admin' ||
    selectedRoleLower === 'superadmin' ||
    (!isSuperAdmin && selectedRoleLower === 'admin');

  const togglePerm = (id: number) => {
    if (isLockedRole) return;
    setAssignedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleModule = (perms: any[]) => {
    if (isLockedRole) return;
    const allSelected = perms.every((p) => assignedIds.has(Number(p.id)));
    setAssignedIds((prev) => {
      const next = new Set(prev);
      for (const p of perms) {
        if (allSelected) next.delete(Number(p.id));
        else next.add(Number(p.id));
      }
      return next;
    });
  };

  const handleSave = async () => {
    if (!selectedRoleId || isLockedRole) return;
    setSaving(true);
    const res = await apiRequest(`/roles/${selectedRoleId}/permissions`, {
      method: 'PUT',
      body: JSON.stringify({ permission_ids: Array.from(assignedIds) }),
    });
    setSaving(false);
    if (res.success) {
      showSuccess(`Permissions updated for ${selectedRole?.role_name}`);
      loadData();
    } else {
      showError(res.message || 'Failed to update permissions');
    }
  };

  const handleCreateRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoleForm.role_name.trim()) return showError('Role name is required');
    const res = await apiRequest('/roles', {
      method: 'POST',
      body: JSON.stringify(newRoleForm),
    });
    if (res.success && res.data) {
      showSuccess(`Role "${newRoleForm.role_name}" created`);
      setIsNewRoleOpen(false);
      setNewRoleForm({ role_name: '', description: '' });
      await loadData();
      setSelectedRoleId(res.data.role_id);
    } else {
      showError(res.message || 'Failed to create role');
    }
  };

  if (loading) {
    return <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)' }}>Loading roles and permissions...</div>;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '1.05rem' }}>
            <ShieldCheck size={18} color="#4f46e5" /> Role &amp; Granular Permission Matrix
          </h3>
          <p style={{ margin: '0.25rem 0 0', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
            {isSuperAdmin
              ? 'Manage global roles and module permissions across all client companies.'
              : 'Configure authorized company role permissions. Super Admin and platform settings remain protected.'}
          </p>
        </div>
        <Button variant="primary" onClick={() => setIsNewRoleOpen(true)}>
          <Plus size={14} /> New Role
        </Button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(220px, 260px) 1fr', gap: '1rem', alignItems: 'start' }}>
        {/* Left: Roles List */}
        <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', padding: '0.25rem 0.4rem' }}>
            Roles ({roles.length})
          </div>
          {roles.map((r) => {
            const active = r.role_id === selectedRoleId;
            return (
              <button
                key={r.role_id}
                type="button"
                onClick={() => setSelectedRoleId(r.role_id)}
                style={{
                  textAlign: 'left',
                  padding: '0.6rem 0.75rem',
                  borderRadius: '8px',
                  border: active ? '1px solid #4f46e5' : '1px solid transparent',
                  background: active ? 'rgba(79, 70, 229, 0.1)' : 'transparent',
                  color: active ? '#4f46e5' : 'var(--text-primary)',
                  cursor: 'pointer',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: '0.84rem',
                  fontWeight: active ? 700 : 500,
                }}
              >
                <span>{r.role_name}</span>
                <Badge variant={active ? 'info' : 'neutral'}>{r.permission_count || 0}</Badge>
              </button>
            );
          })}
        </div>

        {/* Right: Module-Grouped Permissions */}
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '1rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.75rem' }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.98rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                {selectedRole?.role_name || 'Select a role'}
                {isLockedRole && <Badge variant="warning"><Lock size={11} /> Protected</Badge>}
              </div>
              <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                {assignedIds.size} permissions enabled
              </div>
            </div>
            {!isLockedRole && (
              <Button variant="primary" onClick={handleSave} disabled={saving}>
                <Save size={14} /> {saving ? 'Saving...' : 'Save Permissions'}
              </Button>
            )}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '0.85rem' }}>
            {groupedPermissions.map(([mod, perms]) => {
              const allChecked = perms.every((p) => assignedIds.has(Number(p.id)));
              return (
                <div key={mod} style={{ border: '1px solid var(--border-color)', borderRadius: '8px', padding: '0.75rem', background: 'var(--bg-secondary)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem', paddingBottom: '0.4rem', borderBottom: '1px solid var(--border-color)' }}>
                    <strong style={{ fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                      {mod.replace(/_/g, ' ')}
                    </strong>
                    {!isLockedRole && (
                      <button
                        type="button"
                        onClick={() => toggleModule(perms)}
                        style={{ background: 'none', border: 'none', color: '#4f46e5', fontSize: '0.72rem', fontWeight: 600, cursor: 'pointer' }}
                      >
                        {allChecked ? 'Clear' : 'Select All'}
                      </button>
                    )}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                    {perms.map((p) => {
                      const checked = assignedIds.has(Number(p.id));
                      return (
                        <label
                          key={p.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.45rem',
                            fontSize: '0.78rem',
                            cursor: isLockedRole ? 'not-allowed' : 'pointer',
                            opacity: isLockedRole ? 0.7 : 1,
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={isLockedRole}
                            onChange={() => togglePerm(Number(p.id))}
                          />
                          <span>{p.permission_code}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <Modal isOpen={isNewRoleOpen} onClose={() => setIsNewRoleOpen(false)} title="Create New Role">
        <form onSubmit={handleCreateRole} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div>
            <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>Role Name *</label>
            <input
              className="form-input"
              required
              placeholder="e.g. Site Supervisor"
              value={newRoleForm.role_name}
              onChange={(e) => setNewRoleForm({ ...newRoleForm, role_name: e.target.value })}
            />
          </div>
          <div>
            <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>Description</label>
            <input
              className="form-input"
              placeholder="Optional description of responsibilities"
              value={newRoleForm.description}
              onChange={(e) => setNewRoleForm({ ...newRoleForm, description: e.target.value })}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <Button variant="secondary" type="button" onClick={() => setIsNewRoleOpen(false)}>Cancel</Button>
            <Button variant="primary" type="submit">Create Role</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};


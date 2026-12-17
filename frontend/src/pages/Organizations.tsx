import React, { useEffect, useState } from 'react';
import { Building2, Plus, Power, Users, FolderKanban } from 'lucide-react';
import { DataTable, Column } from '../components/common/DataTable';
import { Button } from '../components/common/Button';
import { Modal } from '../components/common/Modal';
import { FormInput } from '../components/forms/FormInput';
import { apiRequest } from '../services/api';
import { showError, showSuccess } from '../utils/toast';

interface OrganizationRow {
  profile_id: number;
  company_name: string;
  short_name?: string;
  org_code?: string;
  org_slug?: string;
  primary_email?: string;
  phone?: string;
  country?: string;
  status: 'active' | 'inactive';
  is_default: number;
  employee_count: number;
  project_count: number;
  created_at: string;
}

export const Organizations: React.FC = () => {
  const [orgs, setOrgs] = useState<OrganizationRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [form, setForm] = useState({
    company_name: '',
    short_name: '',
    primary_email: '',
    phone: '',
    country: 'India',
    admin_name: '',
    admin_email: '',
    admin_password: '',
  });

  const fetchOrgs = async () => {
    setIsLoading(true);
    try {
      const res = await apiRequest<OrganizationRow[]>('/company-profile/organizations');
      if (res.success && Array.isArray(res.data)) setOrgs(res.data);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchOrgs();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const res = await apiRequest('/company-profile/organizations', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      if (res.success) {
        showSuccess('Organization & Client Admin created');
        setIsCreateOpen(false);
        setForm({ company_name: '', short_name: '', primary_email: '', phone: '', country: 'India', admin_name: '', admin_email: '', admin_password: '' });
        fetchOrgs();
      } else {
        showError(res.message || 'Failed to create organization');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleStatus = async (org: OrganizationRow) => {
    const nextStatus = org.status === 'active' ? 'inactive' : 'active';
    const res = await apiRequest(`/company-profile/organizations/${org.profile_id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.success) {
      showSuccess(`Organization ${nextStatus === 'active' ? 'activated' : 'suspended'}`);
      fetchOrgs();
    } else {
      showError(res.message || 'Failed to update status');
    }
  };

  const columns: Column<OrganizationRow>[] = [
    { header: 'ID', accessor: 'profile_id', sortKey: 'profile_id' },
    {
      header: 'Organization',
      accessor: (r) => (
        <div>
          <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{r.company_name}</div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{r.primary_email || '-'}</div>
        </div>
      ),
      sortKey: 'company_name',
    },
    { header: 'Country', accessor: (r) => r.country || '-', sortKey: 'country' },
    {
      header: 'Login URL',
      accessor: (r) => {
        const slug = r.org_slug || r.org_code || `org${String(r.profile_id).padStart(3, '0')}`;
        const path = `/login/${slug}`;
        const fullUrl = `${window.location.origin}${path}`;
        return (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <a
              href={path}
              target="_blank"
              rel="noreferrer"
              style={{ fontSize: '0.78rem', color: 'var(--primary-color)', textDecoration: 'underline' }}
            >
              {path}
            </a>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(fullUrl);
                showSuccess(`Copied login URL: ${fullUrl}`);
              }}
              style={{
                padding: '0.15rem 0.45rem',
                fontSize: '0.7rem',
                borderRadius: '6px',
                border: '1px solid var(--border-color)',
                background: 'var(--bg-secondary)',
                color: 'var(--text-primary)',
                cursor: 'pointer',
              }}
            >
              Copy
            </button>
          </div>
        );
      },
    },
    {
      header: 'Employees',
      accessor: (r) => (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
          <Users size={14} /> {r.employee_count}
        </span>
      ),
    },
    {
      header: 'Projects',
      accessor: (r) => (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
          <FolderKanban size={14} /> {r.project_count}
        </span>
      ),
    },
    {
      header: 'Status',
      accessor: (r) => (
        <span
          style={{
            padding: '0.2rem 0.6rem',
            borderRadius: '999px',
            fontSize: '0.75rem',
            fontWeight: 700,
            background: r.status === 'active' ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)',
            color: r.status === 'active' ? '#10b981' : '#ef4444',
          }}
        >
          {r.status === 'active' ? 'Active' : 'Suspended'}
        </span>
      ),
    },
    {
      header: 'Actions',
      accessor: (r) => (
        <Button
          type="button"
          variant="secondary"
          onClick={() => handleToggleStatus(r)}
          style={{ padding: '0.3rem 0.65rem', fontSize: '0.78rem' }}
        >
          <Power size={13} style={{ marginRight: 4 }} />
          {r.status === 'active' ? 'Suspend' : 'Activate'}
        </Button>
      ),
    },
  ];

  return (
    <div style={{ padding: '1.5rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
          <Building2 size={24} color="#4f46e5" />
          <div>
            <h1 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800 }}>Organizations</h1>
            <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
              Platform-level client organization management
            </p>
          </div>
        </div>
        <Button type="button" variant="primary" onClick={() => setIsCreateOpen(true)}>
          <Plus size={16} style={{ marginRight: 6 }} /> New Organization
        </Button>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
          gap: '0.85rem',
          marginBottom: '1.25rem',
        }}
      >
        {[
          { label: 'Total Organizations', value: orgs.length, color: '#4f46e5' },
          { label: 'Active', value: orgs.filter((o) => o.status === 'active').length, color: '#10b981' },
          { label: 'Suspended / Inactive', value: orgs.filter((o) => o.status !== 'active').length, color: '#ef4444' },
          { label: 'Total Users', value: orgs.reduce((acc, o) => acc + Number(o.employee_count || 0), 0), color: '#0284c7' },
          { label: 'Total Projects', value: orgs.reduce((acc, o) => acc + Number(o.project_count || 0), 0), color: '#d97706' },
        ].map((stat) => (
          <div
            key={stat.label}
            className="card"
            style={{
              padding: '0.9rem 1rem',
              borderRadius: '12px',
              border: '1px solid var(--border-color)',
              background: 'var(--bg-secondary)',
            }}
          >
            <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>{stat.label}</div>
            <div style={{ fontSize: '1.5rem', fontWeight: 800, color: stat.color, marginTop: '0.2rem' }}>{stat.value}</div>
          </div>
        ))}
      </div>

      <DataTable data={orgs} columns={columns} keyField="profile_id" isLoading={isLoading} />

      <Modal isOpen={isCreateOpen} onClose={() => setIsCreateOpen(false)} title="Create Client Organization" size="md">
        <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <FormInput label="Organization Name *" value={form.company_name} onChange={(e) => setForm({ ...form, company_name: e.target.value })} required />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <FormInput label="Short Name" value={form.short_name} onChange={(e) => setForm({ ...form, short_name: e.target.value })} />
            <FormInput label="Country" value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <FormInput label="Primary Email" type="email" value={form.primary_email} onChange={(e) => setForm({ ...form, primary_email: e.target.value })} />
            <FormInput label="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </div>
          <hr style={{ border: 'none', borderTop: '1px solid var(--border-color)', margin: '0.25rem 0' }} />
          <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)' }}>Initial Client Admin Account</div>
          <FormInput label="Admin Name" value={form.admin_name} onChange={(e) => setForm({ ...form, admin_name: e.target.value })} />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <FormInput label="Admin Email *" type="email" value={form.admin_email} onChange={(e) => setForm({ ...form, admin_email: e.target.value })} required />
            <FormInput label="Admin Password *" type="password" value={form.admin_password} onChange={(e) => setForm({ ...form, admin_password: e.target.value })} required />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.5rem' }}>
            <Button type="button" variant="secondary" onClick={() => setIsCreateOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={isSaving}>{isSaving ? 'Creating...' : 'Create Organization'}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};


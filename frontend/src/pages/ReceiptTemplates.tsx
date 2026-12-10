import React, { useEffect, useState } from 'react';
import { apiRequest } from '../services/api';
import { DataTable, Column } from '../components/common/DataTable';
import { Button } from '../components/common/Button';
import { Badge } from '../components/common/Badge';
import { Modal } from '../components/common/Modal';
import { showSuccess, showError } from '../utils/toast';
import { Plus, Copy, Edit, Power, Receipt } from 'lucide-react';

export const ReceiptTemplates: React.FC = () => {
  const [templates, setTemplates] = useState<any[]>([]);
  const [countries, setCountries] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterCountry, setFilterCountry] = useState('');
  const [filterType, setFilterType] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState({
    template_code: '',
    template_name: '',
    country_id: '',
    receipt_type: 'customer_receipt',
    design_style: 'professional',
    page_size: 'A4',
    orientation: 'portrait',
    is_default: false,
    is_active: true,
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const [tRes, cRes] = await Promise.all([
        apiRequest<any[]>('/receipt-templates'),
        apiRequest<any[]>('/countries').catch(() => ({ success: false, data: [] })),
      ]);
      if (tRes.success && Array.isArray(tRes.data)) setTemplates(tRes.data);
      if (cRes.success && Array.isArray(cRes.data)) setCountries(cRes.data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadData(); }, []);

  const openCreate = () => {
    setEditing(null);
    setForm({
      template_code: `RCP-${Date.now().toString().slice(-4)}`,
      template_name: '',
      country_id: countries[0]?.country_id ? String(countries[0].country_id) : '',
      receipt_type: 'customer_receipt',
      design_style: 'professional',
      page_size: 'A4',
      orientation: 'portrait',
      is_default: false,
      is_active: true,
    });
    setIsModalOpen(true);
  };

  const openEdit = (row: any) => {
    setEditing(row);
    setForm({
      template_code: row.template_code || '',
      template_name: row.template_name || '',
      country_id: row.country_id ? String(row.country_id) : '',
      receipt_type: row.receipt_type || 'customer_receipt',
      design_style: row.design_style || 'professional',
      page_size: row.page_size || 'A4',
      orientation: row.orientation || 'portrait',
      is_default: Boolean(row.is_default),
      is_active: Boolean(row.is_active),
    });
    setIsModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = editing ? `/receipt-templates/${editing.template_id}` : '/receipt-templates';
    const method = editing ? 'PUT' : 'POST';
    const res = await apiRequest(url, {
      method,
      body: JSON.stringify({
        ...form,
        country_id: form.country_id ? Number(form.country_id) : null,
      }),
    });
    if (res.success) {
      showSuccess(editing ? 'Receipt template updated' : 'Receipt template created');
      setIsModalOpen(false);
      loadData();
    } else {
      showError(res.message || 'Failed to save receipt template');
    }
  };

  const handleDuplicate = async (row: any) => {
    const res = await apiRequest(`/receipt-templates/${row.template_id}/duplicate`, { method: 'POST' });
    if (res.success) {
      showSuccess('Template duplicated');
      loadData();
    } else {
      showError(res.message || 'Failed to duplicate');
    }
  };

  const handleToggleActive = async (row: any) => {
    const res = await apiRequest(`/receipt-templates/${row.template_id}`, {
      method: 'PUT',
      body: JSON.stringify({ is_active: !row.is_active, country_id: row.country_id }),
    });
    if (res.success) {
      showSuccess(row.is_active ? 'Template deactivated' : 'Template activated');
      loadData();
    } else {
      showError(res.message || 'Failed to update status');
    }
  };

  const filtered = templates.filter((t) => {
    if (filterCountry && String(t.country_id || '') !== filterCountry) return false;
    if (filterType && t.receipt_type !== filterType) return false;
    return true;
  });

  const columns: Column<any>[] = [
    { header: 'Code', accessor: (r) => <strong>{r.template_code}</strong>, sortKey: 'template_code' },
    { header: 'Template Name', accessor: 'template_name', sortKey: 'template_name' },
    { header: 'Country', accessor: (r) => r.country_name || 'Global' },
    { header: 'Receipt Type', accessor: (r) => <Badge variant={r.receipt_type === 'customer_receipt' ? 'info' : 'warning'}>{r.receipt_type === 'customer_receipt' ? 'Customer Receipt' : 'Vendor Voucher'}</Badge> },
    { header: 'Design', accessor: (r) => r.design_style || 'professional' },
    { header: 'Ver.', accessor: (r) => `v${r.version || 1}` },
    { header: 'Default', accessor: (r) => r.is_default ? <Badge variant="success">Default</Badge> : '-' },
    { header: 'Status', accessor: (r) => <Badge variant={r.is_active ? 'success' : 'danger'}>{r.is_active ? 'Active' : 'Inactive'}</Badge> },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div className="page-header">
        <div>
          <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Receipt size={22} color="#4f46e5" /> Receipt Templates Master
          </h1>
          <p className="page-subtitle">Manage country-wise Customer Receipt and Vendor Payment Voucher templates</p>
        </div>
        <Button variant="primary" onClick={openCreate}><Plus size={16} /> New Receipt Template</Button>
      </div>

      <div className="glass-card" style={{ padding: '0.85rem 1rem', display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
        <select className="form-input" style={{ width: '200px' }} value={filterCountry} onChange={(e) => setFilterCountry(e.target.value)}>
          <option value="">All Countries</option>
          {countries.map((c) => <option key={c.country_id} value={c.country_id}>{c.country_name}</option>)}
        </select>
        <select className="form-input" style={{ width: '210px' }} value={filterType} onChange={(e) => setFilterType(e.target.value)}>
          <option value="">All Receipt Types</option>
          <option value="customer_receipt">Customer Receipt</option>
          <option value="vendor_voucher">Vendor Payment Voucher</option>
        </select>
      </div>

      <div className="glass-card">
        <DataTable
          columns={columns}
          data={filtered}
          isLoading={loading}
          searchPlaceholder="Search receipt templates..."
          actions={(row) => (
            <div style={{ display: 'flex', gap: '0.35rem' }}>
              <Button variant="secondary" style={{ padding: '0.3rem 0.55rem' }} onClick={() => openEdit(row)}><Edit size={13} /> Edit</Button>
              <Button variant="secondary" style={{ padding: '0.3rem 0.55rem' }} onClick={() => handleDuplicate(row)}><Copy size={13} /> Duplicate</Button>
              <Button variant="secondary" style={{ padding: '0.3rem 0.55rem' }} onClick={() => handleToggleActive(row)}><Power size={13} /> {row.is_active ? 'Deactivate' : 'Activate'}</Button>
            </div>
          )}
        />
      </div>

      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title={editing ? 'Edit Receipt Template' : 'New Receipt Template'}>
        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
            <div>
              <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Template Code *</label>
              <input className="form-input" required disabled={!!editing} value={form.template_code} onChange={(e) => setForm({ ...form, template_code: e.target.value })} />
            </div>
            <div>
              <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Template Name *</label>
              <input className="form-input" required value={form.template_name} onChange={(e) => setForm({ ...form, template_name: e.target.value })} />
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
            <div>
              <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Country *</label>
              <select className="form-input" required value={form.country_id} onChange={(e) => setForm({ ...form, country_id: e.target.value })}>
                <option value="">-- Select Country --</option>
                {countries.map((c) => <option key={c.country_id} value={c.country_id}>{c.country_name}</option>)}
              </select>
            </div>
            <div>
              <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Receipt Type *</label>
              <select className="form-input" value={form.receipt_type} onChange={(e) => setForm({ ...form, receipt_type: e.target.value })}>
                <option value="customer_receipt">Customer Receipt</option>
                <option value="vendor_voucher">Vendor Payment Voucher</option>
              </select>
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.65rem' }}>
            <div>
              <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Design Style</label>
              <select className="form-input" value={form.design_style} onChange={(e) => setForm({ ...form, design_style: e.target.value })}>
                <option value="professional">Professional Payment Receipt</option>
                <option value="compact">Compact Receipt</option>
              </select>
            </div>
            <div>
              <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Page Size</label>
              <select className="form-input" value={form.page_size} onChange={(e) => setForm({ ...form, page_size: e.target.value })}>
                <option value="A4">A4</option>
                <option value="Letter">Letter</option>
              </select>
            </div>
            <div>
              <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Orientation</label>
              <select className="form-input" value={form.orientation} onChange={(e) => setForm({ ...form, orientation: e.target.value })}>
                <option value="portrait">Portrait</option>
                <option value="landscape">Landscape</option>
              </select>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '1.25rem' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.82rem' }}>
              <input type="checkbox" checked={form.is_default} onChange={(e) => setForm({ ...form, is_default: e.target.checked })} /> Set as Default
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.82rem' }}>
              <input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} /> Active
            </label>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <Button type="button" variant="secondary" onClick={() => setIsModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Save Template</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};


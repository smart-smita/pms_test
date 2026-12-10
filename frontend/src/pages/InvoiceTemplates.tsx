import React, { useEffect, useState } from 'react';
import { apiRequest } from '../services/api';
import { DataTable, Column } from '../components/common/DataTable';
import { Button } from '../components/common/Button';
import { Badge } from '../components/common/Badge';
import { showSuccess, showError } from '../utils/toast';
import { Plus, FileText, Power } from 'lucide-react';
import { InvoiceTemplateBuilderModal } from '../components/invoices/InvoiceTemplateBuilderModal';

export const InvoiceTemplates: React.FC = () => {
  const [templates, setTemplates] = useState<any[]>([]);
  const [countries, setCountries] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterCountry, setFilterCountry] = useState('');
  const [isBuilderOpen, setIsBuilderOpen] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [tRes, cRes] = await Promise.all([
        apiRequest<any[]>('/invoice-templates?document_type=invoice'),
        apiRequest<any[]>('/countries').catch(() => ({ success: false, data: [] })),
      ]);
      if (tRes.success && Array.isArray(tRes.data)) setTemplates(tRes.data);
      if (cRes.success && Array.isArray(cRes.data)) setCountries(cRes.data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadData(); }, []);

  const handleToggleActive = async (row: any) => {
    const res = await apiRequest(`/invoice-templates/${row.template_id}`, {
      method: 'PUT',
      body: JSON.stringify({ is_active: !row.is_active }),
    });
    if (res.success) {
      showSuccess(row.is_active ? 'Invoice template deactivated' : 'Invoice template activated');
      loadData();
    } else {
      showError(res.message || 'Failed to update status');
    }
  };

  const filtered = templates.filter((t) => {
    if (filterCountry && String(t.country_id || '') !== filterCountry) return false;
    return true;
  });

  const columns: Column<any>[] = [
    { header: 'Code', accessor: (r) => <strong>{r.template_code}</strong>, sortKey: 'template_code' },
    { header: 'Template Name', accessor: 'template_name', sortKey: 'template_name' },
    { header: 'Country', accessor: (r) => r.country_name || 'Global' },
    { header: 'Design Style', accessor: (r) => r.design_style || 'modern_corporate' },
    { header: 'Ver.', accessor: (r) => `v${r.version || 1}` },
    { header: 'Default', accessor: (r) => r.is_default ? <Badge variant="success">Default</Badge> : '-' },
    { header: 'Status', accessor: (r) => <Badge variant={r.is_active ? 'success' : 'danger'}>{r.is_active ? 'Active' : 'Inactive'}</Badge> },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div className="page-header">
        <div>
          <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <FileText size={22} color="#4f46e5" /> Invoice Templates Master
          </h1>
          <p className="page-subtitle">Manage country-wise Customer and Vendor Invoice templates</p>
        </div>
        <Button variant="primary" onClick={() => setIsBuilderOpen(true)}><Plus size={16} /> New / Design Invoice Template</Button>
      </div>

      <div className="glass-card" style={{ padding: '0.85rem 1rem', display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
        <select className="form-input" style={{ width: '220px' }} value={filterCountry} onChange={(e) => setFilterCountry(e.target.value)}>
          <option value="">All Countries</option>
          {countries.map((c) => <option key={c.country_id} value={c.country_id}>{c.country_name}</option>)}
        </select>
      </div>

      <div className="glass-card">
        <DataTable
          columns={columns}
          data={filtered}
          isLoading={loading}
          searchPlaceholder="Search invoice templates..."
          actions={(row) => (
            <div style={{ display: 'flex', gap: '0.35rem' }}>
              <Button variant="secondary" style={{ padding: '0.3rem 0.55rem' }} onClick={() => handleToggleActive(row)}>
                <Power size={13} /> {row.is_active ? 'Deactivate' : 'Activate'}
              </Button>
            </div>
          )}
        />
      </div>

      <InvoiceTemplateBuilderModal
        isOpen={isBuilderOpen}
        onClose={() => setIsBuilderOpen(false)}
        onSaved={() => { setIsBuilderOpen(false); loadData(); }}
      />
    </div>
  );
};


import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { apiRequest } from '../../services/api';
import { PageHeader } from '../../components/common/PageHeader';
import { Button } from '../../components/common/Button';
import { DataTable } from '../../components/common/DataTable';

export const HrReports: React.FC = () => {
  const [reportType, setReportType] = useState<'directory' | 'leave-balance' | 'payroll-register' | 'advance-outstanding'>('directory');
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setLoading(true);
    apiRequest<any[]>(`/hr/reports?type=${reportType}`).then((res) => {
      if (res.success) setRows(res.data || []);
      setLoading(false);
    });
  }, [reportType]);

  const exportCsv = () => {
    if (!rows.length) return;
    const headers = Object.keys(rows[0]);
    const csv = [headers.join(','), ...rows.map((r) => headers.map((h) => JSON.stringify(r[h] ?? '')).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hr-${reportType}-report.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const columns = rows.length
    ? Object.keys(rows[0]).map((k) => ({ accessor: k, header: k.replace(/_/g, ' ').toUpperCase() }))
    : [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <PageHeader
        title="HR Reports"
        subtitle="Employee directory, leave balances, payroll register & outstanding advances"
        actions={<Button variant="secondary" onClick={exportCsv} disabled={!rows.length}><Download size={14} /> Export CSV</Button>}
      />
      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
        {[
          { id: 'directory', label: 'Employee Directory' },
          { id: 'leave-balance', label: 'Leave Balances' },
          { id: 'payroll-register', label: 'Payroll Register' },
          { id: 'advance-outstanding', label: 'Advance Outstanding' },
        ].map((t) => (
          <Button key={t.id} variant={reportType === t.id ? 'primary' : 'secondary'} onClick={() => setReportType(t.id as any)}>
            {t.label}
          </Button>
        ))}
      </div>
      <div className="card" style={{ padding: '1rem' }}>
        {loading ? <div>Loading report...</div> : <DataTable columns={columns} data={rows} />}
      </div>
    </div>
  );
};

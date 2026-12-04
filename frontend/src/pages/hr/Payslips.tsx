import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { apiRequest } from '../../services/api';
import { downloadWithAuth } from '../../utils/authenticatedDownload';
import { PageHeader } from '../../components/common/PageHeader';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { DataTable } from '../../components/common/DataTable';

export const Payslips: React.FC = () => {
  const [payslips, setPayslips] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<any[]>('/hr/payslips').then((res) => {
      if (res.success) setPayslips(res.data || []);
      setLoading(false);
    });
  }, []);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <PageHeader title="Employee Payslips" subtitle="View and download approved monthly payslip PDFs" />
      <div className="card" style={{ padding: '1rem' }}>
        {loading ? <div>Loading payslips...</div> : (
          <DataTable
            columns={[
              { accessor: 'payroll_month', header: 'Period', render: (p: any) => <strong>{p.payroll_month}/{p.payroll_year}</strong> },
              { accessor: 'employee_name', header: 'Employee', render: (p: any) => <div><strong>{p.employee_name}</strong><div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{p.employee_code}</div></div> },
              { accessor: 'payable_days', header: 'Payable Days' },
              { accessor: 'gross_salary', header: 'Gross', render: (p: any) => `${p.currency_code} ${Number(p.gross_salary).toLocaleString()}` },
              { accessor: 'total_deductions', header: 'Deductions', render: (p: any) => `${p.currency_code} ${Number(p.total_deductions).toLocaleString()}` },
              { accessor: 'net_salary', header: 'Net Salary', render: (p: any) => <strong>{p.currency_code} {Number(p.net_salary).toLocaleString()}</strong> },
              { accessor: 'payment_status', header: 'Status', render: (p: any) => <Badge variant={p.payment_status === 'paid' ? 'success' : 'warning'}>{p.payment_status}</Badge> },
              {
                accessor: 'payroll_item_id',
                header: 'PDF',
                render: (p: any) => (
                  <Button
                    variant="secondary"
                    onClick={() => downloadWithAuth(`/hr/payslips/${p.payroll_item_id}/pdf`, { filename: `Payslip-${p.employee_code}-${p.payroll_year}-${p.payroll_month}.pdf` })}
                  >
                    <Download size={13} /> Download PDF
                  </Button>
                ),
              },
            ]}
            data={payslips}
          />
        )}
      </div>
    </div>
  );
};
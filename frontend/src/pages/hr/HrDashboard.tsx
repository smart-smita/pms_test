import React, { useEffect, useState } from 'react';
import { Users, UserCheck, Clock, CalendarOff, Wallet, Banknote, FileText, ArrowRight } from 'lucide-react';
import { apiRequest } from '../../services/api';
import { PageHeader } from '../../components/common/PageHeader';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { useAuth } from '../../context/AuthContext';

export const HrDashboard: React.FC<{ onNavigate?: (page: string) => void }> = ({ onNavigate }) => {
  const { hasPermission } = useAuth();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<any>('/hr/dashboard').then((res) => {
      if (res.success) setData(res.data);
      setLoading(false);
    });
  }, []);

  const nav = (p: string) => {
    if (onNavigate) onNavigate(p);
    else {
      window.history.pushState({}, '', `/${p}`);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  if (loading) return <div style={{ padding: '2rem', color: 'var(--text-secondary)' }}>Loading HR Dashboard...</div>;

  const cards = [
    { label: 'Active Employees', val: data?.active_employees ?? 0, sub: `${data?.total_employees ?? 0} total`, icon: Users, color: '#4f46e5', link: 'hr/employees' },
    { label: 'Present Today', val: data?.present_today ?? 0, sub: `${data?.late_today ?? 0} late arrivals`, icon: UserCheck, color: '#10b981', link: 'hr/attendance' },
    { label: 'On Leave Today', val: data?.on_leave_today ?? 0, sub: `${data?.pending_leaves ?? 0} pending approvals`, icon: CalendarOff, color: '#f59e0b', link: 'hr/leaves' },
    { label: 'Outstanding Advances', val: `AED ${Number(data?.total_outstanding_advances || 0).toLocaleString()}`, sub: `${data?.pending_advances ?? 0} pending requests`, icon: Banknote, color: '#ef4444', link: 'hr/advances' },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <PageHeader title="HR Management Dashboard" subtitle="Workforce overview, attendance, leave approvals, advances & payroll status" />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <div
              key={c.label}
              onClick={() => nav(c.link)}
              className="card"
              style={{ padding: '1.1rem', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
            >
              <div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', fontWeight: 600 }}>{c.label}</div>
                <div style={{ fontSize: '1.45rem', fontWeight: 800, color: c.color, marginTop: '0.2rem' }}>{c.val}</div>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>{c.sub}</div>
              </div>
              <div style={{ width: 42, height: 42, borderRadius: 10, background: `${c.color}18`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: c.color }}>
                <Icon size={20} />
              </div>
            </div>
          );
        })}
      </div>

      {data?.latest_payroll && (
        <div className="card" style={{ padding: '1.15rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Latest Payroll Run</div>
            <div style={{ fontSize: '1.05rem', fontWeight: 700, marginTop: '0.2rem' }}>
              Period {data.latest_payroll.payroll_month}/{data.latest_payroll.payroll_year} — Net Payable: AED {Number(data.latest_payroll.total_net || 0).toLocaleString()}
            </div>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>
              {data.latest_payroll.total_employees} employees · Paid: AED {Number(data.latest_payroll.total_paid || 0).toLocaleString()}
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <Badge variant={data.latest_payroll.status === 'paid' ? 'success' : 'info'}>{data.latest_payroll.status}</Badge>
            {hasPermission('hr.payroll.view') && (
              <Button variant="primary" onClick={() => nav('hr/payroll')}>
                Open Payroll <ArrowRight size={14} />
              </Button>
            )}
          </div>
        </div>
      )}

      <div className="card" style={{ padding: '1.15rem' }}>
        <h4 style={{ margin: '0 0 0.85rem', fontSize: '0.95rem' }}>Quick Navigation</h4>
        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
          <Button variant="secondary" onClick={() => nav('hr/attendance')}><Clock size={14} /> GPS Attendance</Button>
          <Button variant="secondary" onClick={() => nav('hr/leaves')}><CalendarOff size={14} /> Leave Requests</Button>
          <Button variant="secondary" onClick={() => nav('hr/payslips')}><FileText size={14} /> Payslips</Button>
          {hasPermission('hr.salary.view') && <Button variant="secondary" onClick={() => nav('hr/salary-structures')}><Wallet size={14} /> Salary Structures</Button>}
          {hasPermission('hr.payroll.view') && <Button variant="secondary" onClick={() => nav('hr/payroll')}><Banknote size={14} /> Run Payroll</Button>}
        </div>
      </div>
    </div>
  );
};


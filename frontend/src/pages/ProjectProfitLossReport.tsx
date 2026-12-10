import React, { useState, useEffect, useMemo } from 'react';
import {
  TrendingUp,
  TrendingDown,
  Building2,
  Wallet,
  Receipt,
  Scale,
  Download,
  ChevronDown,
  ChevronUp,
  Layers,
  DollarSign,
} from 'lucide-react';
import { apiService, API_BASE_URL } from '../services/api';
import { useModuleFilter } from '../context/ModuleFilterContext';
import { ReportHeader, ReportSummaryCards, ReportActionFooter } from '../components/reports';
import { exportReportToCSV, printReport } from '../utils/reportExport';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { showSuccess, showError } from '../utils/toast';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend,
} from 'recharts';

interface ProjectProfitLossRow {
  project_id: number;
  project_name: string;
  customer_name?: string;
  currency_code?: string;
  currency_symbol?: string;
  contract_value: number;
  invoice_value: number;
  collected_value: number;
  planned_cost: number;
  actual_labour_cost: number;
  actual_material_cost: number;
  actual_equipment_cost?: number;
  actual_vendor_cost?: number;
  total_actual_cost: number;
  profit_loss: number;
  profit_margin_percentage: number;
}

export const ProjectProfitLossReport: React.FC<{ projectId?: number }> = ({ projectId: propProjectId }) => {
  const { moduleFilter } = useModuleFilter();
  const isLabour = moduleFilter === 'labour';

  const [data, setData] = useState<ProjectProfitLossRow[]>([]);
  const [projects, setProjects] = useState<{ id: number; name: string }[]>([]);
  const [selectedProject, setSelectedProject] = useState<string>(propProjectId ? String(propProjectId) : '');
  const [loading, setLoading] = useState(true);
  const [expandedProjectId, setExpandedProjectId] = useState<number | null>(propProjectId || null);
  const [disciplineData, setDisciplineData] = useState<Record<number, any>>({});
  const [loadingDiscipline, setLoadingDiscipline] = useState<number | null>(null);

  // Derive portfolio-level currency (use first project's currency, or mixed if different)
  const portfolioCurrencySymbol = useMemo(() => {
    if (!data.length) return '₹';
    const symbols = [...new Set(data.map((r) => r.currency_symbol || '₹'))];
    return symbols.length === 1 ? symbols[0] : '₹'; // fallback to ₹ if mixed
  }, [data]);

  // Get per-row currency symbol
  const getRowCurrency = (row: ProjectProfitLossRow) => row.currency_symbol || portfolioCurrencySymbol;

  // Format amount with per-row currency
  const fmtRow = (val: number, row: ProjectProfitLossRow) => {
    const sym = getRowCurrency(row);
    return `${sym}${val.toLocaleString()}`;
  };

  // Format portfolio total
  const fmtTotal = (val: number) => `${portfolioCurrencySymbol}${val.toLocaleString()}`;

  const toggleProjectDiscipline = async (projectId: number) => {
    if (expandedProjectId === projectId) {
      setExpandedProjectId(null);
      return;
    }
    setExpandedProjectId(projectId);
    if (!disciplineData[projectId]) {
      setLoadingDiscipline(projectId);
      try {
        const res = await apiService.get<any>(`/reports/discipline-profit-loss/${projectId}`);
        if (res.data) {
          setDisciplineData((prev) => ({ ...prev, [projectId]: res.data }));
        }
      } catch (err) {
        console.error('Error fetching discipline P&L:', err);
      } finally {
        setLoadingDiscipline(null);
      }
    }
  };

  useEffect(() => {
    if (propProjectId) {
      setSelectedProject(String(propProjectId));
      setExpandedProjectId(propProjectId);
      if (!disciplineData[propProjectId]) {
        setLoadingDiscipline(propProjectId);
        apiService.get<any>(`/reports/discipline-profit-loss/${propProjectId}`)
          .then((res) => {
            if (res.data) setDisciplineData((prev) => ({ ...prev, [propProjectId]: res.data }));
          })
          .catch(() => {})
          .finally(() => setLoadingDiscipline(null));
      }
    }
  }, [propProjectId]);

  useEffect(() => {
    fetchData();
  }, [selectedProject, moduleFilter]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const projRes = await apiService.get<any[]>('/projects');
      if (projRes.data) {
        setProjects(projRes.data.map((p) => ({ id: p.project_id, name: p.project_name })));
      }

      const res = await apiService.get<ProjectProfitLossRow[]>('/reports/project-profit-loss', {
        project_id: selectedProject || undefined,
        module_type: moduleFilter !== 'all' ? moduleFilter : undefined,
      });

      if (res.data) {
        setData(res.data);
      }
    } catch (error) {
      console.error('Error fetching P&L report:', error);
    } finally {
      setLoading(false);
    }
  };

  const resetFilters = () => {
    setSelectedProject('');
  };

  // Executive summary calculations
  const totalContract = useMemo(() => data.reduce((acc, r) => acc + Number(r.contract_value || 0), 0), [data]);
  const totalInvoiced = useMemo(() => data.reduce((acc, r) => acc + Number(r.invoice_value || 0), 0), [data]);
  const totalCollected = useMemo(() => data.reduce((acc, r) => acc + Number(r.collected_value || 0), 0), [data]);
  const totalCost = useMemo(() => data.reduce((acc, r) => acc + Number(r.total_actual_cost || 0), 0), [data]);
  const totalProfit = useMemo(() => data.reduce((acc, r) => acc + Number(r.profit_loss || 0), 0), [data]);
  const overallMargin = totalInvoiced > 0 ? Math.round((totalProfit / totalInvoiced) * 100) : 0;

  // Visual chart data
  const chartData = useMemo(() => {
    return data.map((r) => ({
      name: (r.project_name || 'Project').length > 15 ? `${r.project_name.substring(0, 13)}...` : r.project_name,
      Invoiced: Number(r.invoice_value || 0),
      Collected: Number(r.collected_value || 0),
      Cost: Number(r.total_actual_cost || 0),
      Margin: Number(r.profit_loss || 0),
    }));
  }, [data]);

  // Export handlers
  const handleExportCsv = () => {
    const sym = portfolioCurrencySymbol;
    const exportColumns = [
      { label: 'Project Name', key: 'project_name' },
      { label: 'Customer', key: 'customer_name' },
      { label: `Contract Value (${sym})`, accessor: (r: any) => Number(r.contract_value || 0) },
      { label: `Invoiced Value (${sym})`, accessor: (r: any) => Number(r.invoice_value || 0) },
      { label: `Cash Collected (${sym})`, accessor: (r: any) => Number(r.collected_value || 0) },
      { label: `Labour Cost (${sym})`, accessor: (r: any) => Number(r.actual_labour_cost || 0) },
      ...(!isLabour ? [{ label: `Material Cost (${sym})`, accessor: (r: any) => Number(r.actual_material_cost || 0) }] : []),
      { label: `Total Recognized Cost (${sym})`, accessor: (r: any) => Number(r.total_actual_cost || 0) },
      { label: `Net Profit/Loss (${sym})`, accessor: (r: any) => Number(r.profit_loss || 0) },
      { label: 'Margin %', accessor: (r: any) => `${r.profit_margin_percentage || 0}%` },
    ];

    exportReportToCSV({
      title: 'Project Profit & Loss Report',
      subtitle: 'Complete revenue, recognized costs, and net margin analytics',
      filename: 'project_profit_loss_report',
      columns: exportColumns,
      data,
      summaryMetrics: [
        { label: 'Total Contract Value', value: fmtTotal(totalContract) },
        { label: 'Total Invoiced', value: fmtTotal(totalInvoiced) },
        { label: 'Cash Collected', value: fmtTotal(totalCollected) },
        { label: 'Total Cost Recognized', value: fmtTotal(totalCost) },
        { label: 'Net Profit/Loss', value: `${fmtTotal(totalProfit)} (${overallMargin}%)` },
      ],
      filtersApplied: {
        Project: projects.find((p) => String(p.id) === String(selectedProject))?.name || 'All Projects',
      },
    });
  };

  const handlePrintPdf = () => {
    const sym = portfolioCurrencySymbol;
    const printColumns = [
      { label: 'Project', key: 'project_name' },
      { label: 'Customer', key: 'customer_name' },
      { label: `Contract (${sym})`, accessor: (r: any) => `${r.currency_symbol || sym}${Number(r.contract_value || 0).toLocaleString()}` },
      { label: `Invoiced (${sym})`, accessor: (r: any) => `${r.currency_symbol || sym}${Number(r.invoice_value || 0).toLocaleString()}` },
      { label: `Collected (${sym})`, accessor: (r: any) => `${r.currency_symbol || sym}${Number(r.collected_value || 0).toLocaleString()}` },
      { label: `Cost (${sym})`, accessor: (r: any) => `${r.currency_symbol || sym}${Number(r.total_actual_cost || 0).toLocaleString()}` },
      { label: `Margin (${sym})`, accessor: (r: any) => `${r.currency_symbol || sym}${Number(r.profit_loss || 0).toLocaleString()} (${r.profit_margin_percentage}%)` },
    ];

    printReport({
      title: 'Project Profit & Loss Report',
      subtitle: 'Generated from PMS Real-Time Database',
      filename: 'project_profit_loss_report',
      columns: printColumns,
      data,
      summaryMetrics: [
        { label: 'Contract Value', value: fmtTotal(totalContract) },
        { label: 'Total Invoiced', value: fmtTotal(totalInvoiced) },
        { label: 'Cash Collected', value: fmtTotal(totalCollected) },
        { label: 'Total Cost', value: fmtTotal(totalCost) },
        { label: 'Net Profit', value: fmtTotal(totalProfit) },
      ],
    });
  };

  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);

  const handleDownloadAuthoritativePdf = async () => {
    setIsDownloadingPdf(true);
    try {
      const token = localStorage.getItem('access_token') || localStorage.getItem('token') || '';
      const query = selectedProject ? `?project_id=${selectedProject}` : '';
      const response = await fetch(`${API_BASE_URL}/reports/project-profit-loss/pdf${query}`, {
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });

      if (!response.ok) {
        throw new Error(`Failed to generate Project P&L PDF (HTTP ${response.status})`);
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `ProjectProfitLossStatement-${new Date().toISOString().split('T')[0]}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
      showSuccess('Project P&L Statement PDF downloaded successfully.');
    } catch (err: any) {
      showError(err.message || 'Failed to download P&L PDF.');
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  // Flag loss-making projects
  const lossMaking = data.filter((r) => Number(r.profit_loss || 0) < 0);
  const uncollected = totalInvoiced - totalCollected;

  return (
    <div className="page-body">
      {/* 1. Header with Filters & Working Export Actions */}
      <ReportHeader
        title="Project Profit & Loss Report"
        subtitle="Audited financial margins based on verified invoice payments and full labor & material costs."
        icon={DollarSign}
        badgeText="Financial Health"
        onResetFilters={resetFilters}
        onExportCsv={handleExportCsv}
        onPrintPdf={handleDownloadAuthoritativePdf}
        extraActions={
          <Button
            variant="primary"
            disabled={isDownloadingPdf}
            onClick={handleDownloadAuthoritativePdf}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.82rem' }}
          >
            <Download size={14} />
            <span>{isDownloadingPdf ? 'Generating PDF...' : 'Download Statement PDF'}</span>
          </Button>
        }
        filters={[
          {
            key: 'project',
            label: 'Filter by Project',
            type: 'select',
            value: selectedProject,
            onChange: setSelectedProject,
            options: [
              { value: '', label: 'All Projects' },
              ...projects.map((p) => ({ value: String(p.id), label: p.name })),
            ],
          },
        ]}
      />

      {/* 2. 5 Key Summary Metric Cards */}
      <ReportSummaryCards
        cards={[
          {
            title: 'Total Contract Value',
            value: fmtTotal(totalContract),
            subtitle: `${data.length} projects analyzed`,
            icon: Building2,
            variant: 'primary',
          },
          {
            title: 'Billed Invoices',
            value: fmtTotal(totalInvoiced),
            subtitle: `${totalContract > 0 ? Math.round((totalInvoiced / totalContract) * 100) : 0}% of contract value billed`,
            icon: Receipt,
            variant: 'info',
          },
          {
            title: 'Verified Collections',
            value: fmtTotal(totalCollected),
            subtitle: `${fmtTotal(Math.max(0, uncollected))} uncollected receivables`,
            icon: Wallet,
            variant: 'success',
            trendText: uncollected > 0 ? `${fmtTotal(Math.round(uncollected / 1000))}k pending` : 'Fully collected',
            trendType: uncollected > 0 ? 'negative' : 'positive',
          },
          {
            title: 'Total Recognized Cost',
            value: fmtTotal(totalCost),
            subtitle: isLabour ? 'Direct Employee & Contractor Labour' : 'Labour, Materials, Equipment & Vendors',
            icon: Scale,
            variant: 'warning',
          },
          {
            title: 'Net Profit / Loss',
            value: fmtTotal(totalProfit),
            subtitle: `Overall margin: ${overallMargin}%`,
            icon: totalProfit >= 0 ? TrendingUp : TrendingDown,
            variant: totalProfit >= 0 ? 'success' : 'danger',
            trendText: totalProfit >= 0 ? 'Profitable' : 'Loss Position',
            trendType: totalProfit >= 0 ? 'positive' : 'negative',
          },
        ]}
      />

      {/* 3. Purposeful Financial Comparison Chart */}
      {chartData.length > 0 && (
        <div
          style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-color)',
            borderRadius: '12px',
            padding: '1.25rem',
            marginBottom: '1.5rem',
          }}
        >
          <div style={{ marginBottom: '1rem' }}>
            <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              Revenue Realization vs. Recognized Cost Breakdown
            </h3>
            <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
              Project-by-project comparison of billed revenue, collected cash, actual expenses, and net profit
            </p>
          </div>
          <div style={{ height: '280px', width: '100%' }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-color)" vertical={false} />
                <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis
                  stroke="#94a3b8"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(val) => `${portfolioCurrencySymbol}${(val / 1000).toFixed(0)}k`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--bg-card)',
                    border: '1px solid var(--border-color)',
                    borderRadius: '8px',
                    color: 'var(--text-primary)',
                    fontSize: '12px',
                  }}
                  formatter={(val: any) => [`${portfolioCurrencySymbol}${Number(val).toLocaleString()}`, '']}
                />
                <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                <Bar dataKey="Invoiced" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Collected" fill="#10b981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Cost" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Margin" fill="#6366f1" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* 4. Detailed Financial Table */}
      <div
        style={{
          background: 'var(--bg-card)',
          border: '1px solid var(--border-color)',
          borderRadius: '12px',
          padding: '1.25rem',
          marginBottom: '1.5rem',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '1rem',
          }}
        >
          <div>
            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              Project Financial Ledger & Margin Performance
            </h3>
            <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
              Detailed audit trail per project
            </p>
          </div>
          <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
            {data.length} records found
          </span>
        </div>

        {loading ? (
          <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
            Loading financial records...
          </div>
        ) : data.length === 0 ? (
          <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
            No financial records available for the selected project.
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid var(--border-color)' }}>
                  <th style={{ padding: '0.75rem 0.5rem', textAlign: 'left', color: 'var(--text-secondary)' }}>Project Name</th>
                  <th style={{ padding: '0.75rem 0.5rem', textAlign: 'left', color: 'var(--text-secondary)' }}>Customer</th>
                  <th style={{ padding: '0.75rem 0.5rem', textAlign: 'right', color: 'var(--text-secondary)' }}>Contract</th>
                  <th style={{ padding: '0.75rem 0.5rem', textAlign: 'right', color: 'var(--text-secondary)' }}>Invoiced</th>
                  <th style={{ padding: '0.75rem 0.5rem', textAlign: 'right', color: 'var(--text-secondary)' }}>Collected</th>
                  <th style={{ padding: '0.75rem 0.5rem', textAlign: 'right', color: 'var(--text-secondary)' }}>Labour</th>
                  {!isLabour && <th style={{ padding: '0.75rem 0.5rem', textAlign: 'right', color: 'var(--text-secondary)' }}>Material</th>}
                  <th style={{ padding: '0.75rem 0.5rem', textAlign: 'right', color: 'var(--text-secondary)' }}>Total Cost</th>
                  <th style={{ padding: '0.75rem 0.5rem', textAlign: 'right', color: 'var(--text-secondary)' }}>Net Profit</th>
                  <th style={{ padding: '0.75rem 0.5rem', textAlign: 'center', color: 'var(--text-secondary)' }}>Margin %</th>
                  {!isLabour && <th style={{ padding: '0.75rem 0.5rem', textAlign: 'center', color: 'var(--text-secondary)' }}>Action</th>}
                </tr>
              </thead>
              <tbody>
                {data.map((r) => {
                  const isProfit = Number(r.profit_loss || 0) >= 0;
                  const isExpanded = expandedProjectId === r.project_id;
                  const discInfo = disciplineData[r.project_id];
                  const isDiscLoading = loadingDiscipline === r.project_id;

                  return (
                    <React.Fragment key={r.project_id}>
                      <tr
                        style={{
                          borderBottom: isExpanded ? 'none' : '1px solid var(--border-color)',
                          background: isExpanded ? 'rgba(99, 102, 241, 0.04)' : 'transparent',
                          transition: 'background 0.15s ease',
                        }}
                        onMouseEnter={(e) => { if (!isExpanded) e.currentTarget.style.background = 'rgba(150, 150, 150, 0.04)'; }}
                        onMouseLeave={(e) => { if (!isExpanded) e.currentTarget.style.background = 'transparent'; }}
                      >
                        <td style={{ padding: '0.75rem 0.5rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                          {r.project_name}
                        </td>
                        <td style={{ padding: '0.75rem 0.5rem', color: 'var(--text-secondary)' }}>
                          {r.customer_name || 'Standard Client'}
                        </td>
                        <td style={{ padding: '0.75rem 0.5rem', textAlign: 'right', color: 'var(--text-primary)', fontWeight: 600 }}>
                          {fmtRow(Number(r.contract_value || 0), r)}
                        </td>
                        <td style={{ padding: '0.75rem 0.5rem', textAlign: 'right', color: 'var(--text-primary)' }}>
                          {fmtRow(Number(r.invoice_value || 0), r)}
                        </td>
                        <td style={{ padding: '0.75rem 0.5rem', textAlign: 'right', color: '#10b981', fontWeight: 600 }}>
                          {fmtRow(Number(r.collected_value || 0), r)}
                        </td>
                        <td style={{ padding: '0.75rem 0.5rem', textAlign: 'right', color: 'var(--text-secondary)' }}>
                          {fmtRow(Number(r.actual_labour_cost || 0), r)}
                        </td>
                        {!isLabour && (
                          <td style={{ padding: '0.75rem 0.5rem', textAlign: 'right', color: 'var(--text-secondary)' }}>
                            {fmtRow(Number(r.actual_material_cost || 0), r)}
                          </td>
                        )}
                        <td style={{ padding: '0.75rem 0.5rem', textAlign: 'right', color: 'var(--text-primary)', fontWeight: 600 }}>
                          {fmtRow(Number(r.total_actual_cost || 0), r)}
                        </td>
                        <td
                          style={{
                            padding: '0.75rem 0.5rem',
                            textAlign: 'right',
                            fontWeight: 700,
                            color: isProfit ? '#10b981' : '#ef4444',
                          }}
                        >
                          {isProfit ? '+' : ''}{fmtRow(Number(r.profit_loss || 0), r)}
                        </td>
                        <td style={{ padding: '0.75rem 0.5rem', textAlign: 'center' }}>
                          <Badge variant={isProfit ? 'success' : 'danger'}>
                            {r.profit_margin_percentage || 0}%
                          </Badge>
                        </td>
                        {!isLabour && (
                          <td style={{ padding: '0.75rem 0.5rem', textAlign: 'center' }}>
                            <button
                              type="button"
                              className="btn btn-secondary"
                              style={{
                                padding: '0.25rem 0.55rem',
                                fontSize: '0.75rem',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.3rem',
                                borderRadius: '6px',
                                border: '1px solid var(--border-color)',
                                background: isExpanded ? 'rgba(99, 102, 241, 0.15)' : 'var(--bg-primary)',
                                color: isExpanded ? '#6366f1' : 'var(--text-secondary)',
                                cursor: 'pointer',
                                fontWeight: 600,
                              }}
                              onClick={() => toggleProjectDiscipline(r.project_id)}
                            >
                              <Layers size={12} />
                              {isExpanded ? 'Hide' : 'Drilldown'}
                              {isExpanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                            </button>
                          </td>
                        )}
                      </tr>

                      {/* Expandable Discipline Drill-Down Row */}
                      {!isLabour && isExpanded && (
                        <tr style={{ background: 'rgba(99, 102, 241, 0.02)', borderBottom: '2px solid rgba(99, 102, 241, 0.2)' }}>
                          <td colSpan={11} style={{ padding: '1rem 1.25rem' }}>
                            <div style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '8px', padding: '1rem' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                  <Layers size={16} style={{ color: '#6366f1' }} />
                                  <span style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)' }}>
                                    Discipline & WBS Cost Breakdown: {r.project_name}
                                  </span>
                                </div>
                                <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                                  Selling Value: <strong>{fmtRow(Number(r.contract_value || 0), r)}</strong> | Total Incurred: <strong>{fmtRow(Number(r.total_actual_cost || 0), r)}</strong>
                                </span>
                              </div>

                              {isDiscLoading ? (
                                <div style={{ padding: '1.5rem', textAlign: 'center', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                                  Loading discipline breakdown...
                                </div>
                              ) : !discInfo?.disciplines || discInfo.disciplines.length === 0 ? (
                                <div style={{ padding: '1.5rem', textAlign: 'center', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                                  No disciplines found under this project.
                                </div>
                              ) : (
                                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                                  <thead>
                                    <tr style={{ background: 'var(--bg-primary)', borderBottom: '1px solid var(--border-color)' }}>
                                      <th style={{ padding: '0.4rem 0.6rem', textAlign: 'left' }}>Discipline & Code</th>
                                      <th style={{ padding: '0.4rem 0.6rem', textAlign: 'left' }}>Unit & Qty</th>
                                      <th style={{ padding: '0.4rem 0.6rem', textAlign: 'right' }}>Selling Budget</th>
                                      <th style={{ padding: '0.4rem 0.6rem', textAlign: 'right' }}>Logged Hrs</th>
                                      <th style={{ padding: '0.4rem 0.6rem', textAlign: 'right' }}>Emp. Cost</th>
                                      <th style={{ padding: '0.4rem 0.6rem', textAlign: 'right' }}>Mat. Cost</th>
                                      <th style={{ padding: '0.4rem 0.6rem', textAlign: 'right' }}>Actual Cost</th>
                                      <th style={{ padding: '0.4rem 0.6rem', textAlign: 'right' }}>Discipline Profit</th>
                                      <th style={{ padding: '0.4rem 0.6rem', textAlign: 'center' }}>Margin</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {discInfo.disciplines.map((dw: any) => {
                                      const dwProfit = Number(dw.gross_profit || 0);
                                      const dwIsProfit = dwProfit >= 0;
                                      return (
                                        <tr key={dw.project_wbs_id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                                          <td style={{ padding: '0.5rem 0.6rem', fontWeight: 600 }}>
                                            {dw.discipline_name} <span style={{ color: 'var(--text-secondary)', fontSize: '0.72rem' }}>({dw.discipline_code})</span>
                                          </td>
                                          <td style={{ padding: '0.5rem 0.6rem', color: 'var(--text-secondary)' }}>
                                            {dw.quantity ? `${dw.quantity} ${dw.unit_of_measure || ''}` : '—'}
                                          </td>
                                          <td style={{ padding: '0.5rem 0.6rem', textAlign: 'right', fontWeight: 600 }}>
                                            {getRowCurrency(r)}{Number(dw.selling_budget || 0).toLocaleString()}
                                          </td>
                                          <td style={{ padding: '0.5rem 0.6rem', textAlign: 'right' }}>
                                            {Number(dw.actual_hours || 0).toFixed(1)}h
                                          </td>
                                          <td style={{ padding: '0.5rem 0.6rem', textAlign: 'right', color: 'var(--text-secondary)' }}>
                                            {getRowCurrency(r)}{Number(dw.actual_employee_cost || 0).toLocaleString()}
                                          </td>
                                          <td style={{ padding: '0.5rem 0.6rem', textAlign: 'right', color: 'var(--text-secondary)' }}>
                                            {getRowCurrency(r)}{Number(dw.actual_material_cost || 0).toLocaleString()}
                                          </td>
                                          <td style={{ padding: '0.5rem 0.6rem', textAlign: 'right', fontWeight: 600 }}>
                                            {getRowCurrency(r)}{Number(dw.total_actual_cost || 0).toLocaleString()}
                                          </td>
                                          <td style={{ padding: '0.5rem 0.6rem', textAlign: 'right', fontWeight: 700, color: dwIsProfit ? '#10b981' : '#ef4444' }}>
                                            {dwIsProfit ? '+' : ''}₹{dwProfit.toLocaleString('en-IN')}
                                          </td>
                                          <td style={{ padding: '0.5rem 0.6rem', textAlign: 'center' }}>
                                            <span style={{ fontSize: '0.72rem', fontWeight: 600, padding: '0.1rem 0.4rem', borderRadius: '4px', background: dwIsProfit ? 'rgba(16, 185, 129, 0.1)' : 'rgba(239, 68, 68, 0.1)', color: dwIsProfit ? '#10b981' : '#ef4444' }}>
                                              {dw.gross_margin_percentage || 0}%
                                            </span>
                                          </td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 5. Summary & Recommended Next Actions */}
      <ReportActionFooter
        situation={`Portfolio contract value is ₹${totalContract.toLocaleString('en-IN')} across ${data.length} projects. Total billed revenue is ₹${totalInvoiced.toLocaleString('en-IN')}, with verified collections of ₹${totalCollected.toLocaleString('en-IN')} against recognized actual costs of ₹${totalCost.toLocaleString('en-IN')}.`}
        completedSummary={`₹${totalCollected.toLocaleString('en-IN')} successfully collected and cleared in bank ledger.`}
        pendingSummary={`₹${Math.max(0, uncollected).toLocaleString('en-IN')} in outstanding receivables awaiting collection from customers.`}
        alerts={
          lossMaking.length > 0
            ? [
                {
                  text: `${lossMaking.length} project(s) are currently operating at a financial loss (e.g. ${lossMaking.map((p) => `"${p.project_name}"`).join(', ')}).`,
                  severity: 'danger',
                },
                ...(uncollected > 0
                  ? [{ text: `High outstanding receivables of ₹${uncollected.toLocaleString('en-IN')}.`, severity: 'warning' as const }]
                  : []),
              ]
            : uncollected > 0
            ? [{ text: `Receivables of ₹${uncollected.toLocaleString('en-IN')} are awaiting follow-up.`, severity: 'info' as const }]
            : []
        }
        recommendations={[
          uncollected > 0
            ? 'Issue payment reminders and follow up on pending customer invoices to reduce DSO.'
            : 'Maintain current invoicing cadence on ongoing project milestones.',
          lossMaking.length > 0
            ? 'Audit labor overtime and material requisition logs for projects with negative margins.'
            : 'Project margins are currently within expected profitability targets.',
          'Review upcoming procurement commitments before issuing further purchase orders.',
        ]}
      />
    </div>
  );
};

import React, { useState, useEffect, useMemo } from 'react';
import { Modal } from '../common/Modal';
import { Button } from '../common/Button';
import { apiRequest } from '../../services/api';
import { showSuccess, showError } from '../../utils/toast';
import {
  Users, CheckCircle2, AlertTriangle, Layers, DollarSign, Split, Send, Building2, HelpCircle
} from 'lucide-react';

interface CustomerAllocationItem {
  project_customer_id: number;
  customer_id: number;
  customer_name: string;
  customer_code?: string;
  allocation_id: number;
  unit_code: string;
  unit_type: string;
  agreement_value: number;
  amount: number;
  tax_id: number | null;
  tax_percentage: number;
  tax_amount: number;
  total_amount: number;
}

interface MultiCustomerCompletedWorkModalProps {
  isOpen: boolean;
  onClose: () => void;
  projectId: number;
  projectName?: string;
  currency?: string;
  onSuccess?: () => void;
}

export const MultiCustomerCompletedWorkModal: React.FC<MultiCustomerCompletedWorkModalProps> = ({
  isOpen,
  onClose,
  projectId,
  projectName = 'Project',
  currency = 'AED',
  onSuccess,
}) => {
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [completedTasks, setCompletedTasks] = useState<any[]>([]);

  // Form State
  const [selectedTaskId, setSelectedTaskId] = useState<string>('');
  const [scopeTitle, setScopeTitle] = useState('Structural RCC & Fitout Completed Scope');
  const [description, setDescription] = useState('Completed project discipline work verified on-site');
  const [totalWorkAmount, setTotalWorkAmount] = useState<string>('100000');
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState(new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10));

  // Distribution strategy: 'bhk_config' | 'equal' | 'proportional' | 'custom'
  const [distributionMode, setDistributionMode] = useState<'bhk_config' | 'equal' | 'proportional' | 'custom'>('bhk_config');

  // Customer rows
  const [items, setItems] = useState<CustomerAllocationItem[]>([]);

  // Category rates for BHK config mode (e.g. 1 BHK -> 7000, 2 BHK -> 10000, 3 BHK -> 12000)
  const [categoryRates, setCategoryRates] = useState<Record<string, string>>({});

  // Taxes
  const [taxesList, setTaxesList] = useState<any[]>([]);

  // Load project allocations & tasks
  useEffect(() => {
    if (!isOpen || !projectId) return;

    setLoading(true);
    Promise.all([
      apiRequest<any>(`/projects/${projectId}/consolidated-financials`),
      apiRequest<any[]>(`/tasks?project_id=${projectId}`),
      apiRequest<any[]>('/masters/taxes'),
    ])
      .then(([consRes, taskRes, taxRes]) => {
        let activeTaxes: any[] = [];
        if (taxRes.success && Array.isArray(taxRes.data)) {
          activeTaxes = taxRes.data;
          setTaxesList(activeTaxes);
        }

        // Find default tax for currency
        const curUpper = (currency || 'AED').toUpperCase();
        const defTax = activeTaxes.find((t) => {
          if (curUpper === 'AED') return Number(t.tax_percentage) === 5 || (t.tax_name || '').toUpperCase().includes('VAT');
          if (curUpper === 'INR') return Number(t.tax_percentage) === 18 || (t.tax_name || '').toUpperCase().includes('GST');
          return false;
        }) || activeTaxes[0] || null;

        const defaultTaxId = defTax ? defTax.tax_id : null;
        const defaultTaxPct = defTax ? Number(defTax.tax_percentage || 0) : (curUpper === 'AED' ? 5 : 0);

        if (consRes.success && consRes.data) {
          const rawAllocs = consRes.data.allocations || [];
          const assigned = rawAllocs.filter((a: any) => a.project_customer_id && a.customer_id);

          const distinctCategories = Array.from(new Set(assigned.map((a: any) => a.category_name || a.category_label || 'Standard Unit'))) as string[];
          const initialRates: Record<string, string> = {};
          distinctCategories.forEach((cat, idx) => {
            const catLower = cat.toLowerCase();
            if (catLower.includes('1') || catLower.includes('1bhk') || catLower.includes('executive')) {
              initialRates[cat] = '7000';
            } else if (catLower.includes('2') || catLower.includes('2bhk')) {
              initialRates[cat] = '10000';
            } else if (catLower.includes('3') || catLower.includes('3bhk')) {
              initialRates[cat] = '12000';
            } else {
              initialRates[cat] = String(10000 + idx * 2000);
            }
          });
          setCategoryRates(initialRates);

          const initialItems: CustomerAllocationItem[] = assigned.map((a: any) => {
            const cat = a.category_name || a.category_label || 'Standard Unit';
            const baseAmt = parseFloat(initialRates[cat] || '10000') || 10000;
            const tAmt = Math.round((baseAmt * defaultTaxPct) / 100 * 100) / 100;

            return {
              project_customer_id: Number(a.project_customer_id),
              customer_id: Number(a.customer_id),
              customer_name: a.customer_name || 'Customer',
              customer_code: a.customer_code || '',
              allocation_id: Number(a.id),
              unit_code: a.allocation_code || '',
              unit_type: cat,
              agreement_value: Number(a.agreed_amount || a.base_value || 0),
              amount: baseAmt,
              tax_id: a.tax_id || defaultTaxId,
              tax_percentage: defaultTaxPct,
              tax_amount: tAmt,
              total_amount: Math.round((baseAmt + tAmt) * 100) / 100,
            };
          });

          setItems(initialItems);

          // Update total work amount based on initial category calculation
          const initialSum = initialItems.reduce((s, it) => s + it.amount, 0);
          if (initialSum > 0) {
            setTotalWorkAmount(String(initialSum));
          }
        }

        if (taskRes.success && Array.isArray(taskRes.data)) {
          setCompletedTasks(taskRes.data.filter((t: any) => t.status === 'completed' || t.progress_percentage === 100));
        }
      })
      .catch((err) => {
        showError(err.message || 'Failed to initialize multi-customer billing');
      })
      .finally(() => {
        setLoading(false);
      });
  }, [isOpen, projectId, currency]);

  // Handle task selection
  const handleTaskSelect = (taskId: string) => {
    setSelectedTaskId(taskId);
    if (!taskId) return;
    const t = completedTasks.find((x) => String(x.task_id) === taskId);
    if (t) {
      setScopeTitle(t.task_name);
      setDescription(t.description || `Completed work for task ${t.task_name}`);
      const tBudget = Number(t.budget_amount || t.actual_cost || 0);
      if (tBudget > 0) {
        setTotalWorkAmount(String(tBudget));
        recalculateDistribution(distributionMode, String(tBudget), categoryRates);
      }
    }
  };

  // Recalculate distribution whenever mode or total amount changes
  const recalculateDistribution = (
    mode: 'bhk_config' | 'equal' | 'proportional' | 'custom',
    totalStr: string,
    catRates: Record<string, string>
  ) => {
    const total = parseFloat(totalStr) || 0;
    if (items.length === 0) return;

    if (mode === 'equal') {
      const perCust = Math.round((total / items.length) * 100) / 100;
      setItems((prev) =>
        prev.map((it) => {
          const tAmt = Math.round((perCust * it.tax_percentage) / 100 * 100) / 100;
          return {
            ...it,
            amount: perCust,
            tax_amount: tAmt,
            total_amount: Math.round((perCust + tAmt) * 100) / 100,
          };
        })
      );
    } else if (mode === 'proportional') {
      const sumAgreed = items.reduce((s, it) => s + it.agreement_value, 0) || 1;
      setItems((prev) =>
        prev.map((it) => {
          const propAmt = Math.round(((it.agreement_value / sumAgreed) * total) * 100) / 100;
          const tAmt = Math.round((propAmt * it.tax_percentage) / 100 * 100) / 100;
          return {
            ...it,
            amount: propAmt,
            tax_amount: tAmt,
            total_amount: Math.round((propAmt + tAmt) * 100) / 100,
          };
        })
      );
    } else if (mode === 'bhk_config') {
      setItems((prev) =>
        prev.map((it) => {
          const r = parseFloat(catRates[it.unit_type] || '10000') || 0;
          const tAmt = Math.round((r * it.tax_percentage) / 100 * 100) / 100;
          return {
            ...it,
            amount: r,
            tax_amount: tAmt,
            total_amount: Math.round((r + tAmt) * 100) / 100,
          };
        })
      );
    }
  };

  const handleModeChange = (newMode: 'bhk_config' | 'equal' | 'proportional' | 'custom') => {
    setDistributionMode(newMode);
    recalculateDistribution(newMode, totalWorkAmount, categoryRates);
  };

  const handleTotalAmountChange = (val: string) => {
    setTotalWorkAmount(val);
    if (distributionMode !== 'bhk_config' && distributionMode !== 'custom') {
      recalculateDistribution(distributionMode, val, categoryRates);
    }
  };

  const handleCategoryRateChange = (cat: string, rateVal: string) => {
    const updatedRates = { ...categoryRates, [cat]: rateVal };
    setCategoryRates(updatedRates);

    if (distributionMode === 'bhk_config') {
      setItems((prev) => {
        const next = prev.map((it) => {
          const amt = it.unit_type === cat ? parseFloat(rateVal) || 0 : it.amount;
          const tAmt = Math.round((amt * it.tax_percentage) / 100 * 100) / 100;
          return {
            ...it,
            amount: amt,
            tax_amount: tAmt,
            total_amount: Math.round((amt + tAmt) * 100) / 100,
          };
        });
        const newTotal = next.reduce((s, it) => s + it.amount, 0);
        setTotalWorkAmount(String(newTotal));
        return next;
      });
    }
  };

  const handleItemAmountChange = (idx: number, newAmtStr: string) => {
    const amt = parseFloat(newAmtStr) || 0;
    setItems((prev) => {
      const next = [...prev];
      const cur = next[idx];
      const tAmt = Math.round((amt * cur.tax_percentage) / 100 * 100) / 100;
      next[idx] = {
        ...cur,
        amount: amt,
        tax_amount: tAmt,
        total_amount: Math.round((amt + tAmt) * 100) / 100,
      };
      const newTotal = next.reduce((s, it) => s + it.amount, 0);
      setTotalWorkAmount(String(newTotal));
      return next;
    });
    setDistributionMode('custom');
  };

  // Reconciled totals
  const totalInvoicedBase = items.reduce((s, it) => s + it.amount, 0);
  const totalTaxAmount = items.reduce((s, it) => s + it.tax_amount, 0);
  const grandInvoicedTotal = items.reduce((s, it) => s + it.total_amount, 0);
  const targetTotal = parseFloat(totalWorkAmount) || 0;
  const isBalanced = Math.abs(totalInvoicedBase - targetTotal) < 0.05;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scopeTitle.trim()) {
      showError('Please enter a Scope Title');
      return;
    }
    if (items.length === 0) {
      showError('No assigned customers found to invoice');
      return;
    }
    if (totalInvoicedBase <= 0) {
      showError('Total invoiced amount must be greater than 0');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        project_id: projectId,
        scope_title: scopeTitle.trim(),
        description: description.trim(),
        invoice_date: invoiceDate,
        due_date: dueDate,
        total_work_amount: totalInvoicedBase,
        customer_allocations: items.map((it) => ({
          project_customer_id: it.project_customer_id,
          customer_id: it.customer_id,
          allocation_id: it.allocation_id,
          unit_code: it.unit_code,
          unit_type: it.unit_type,
          amount: it.amount,
          tax_id: it.tax_id,
          tax_percentage: it.tax_percentage,
        })),
      };

      const res = await apiRequest<any>('/invoices/batch-multi-customer', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      if (res.success) {
        showSuccess(res.message || `Successfully sent invoices to ${items.length} customers!`);
        onSuccess?.();
        onClose();
      } else {
        showError(res.message || 'Failed to dispatch invoices');
      }
    } catch (err: any) {
      showError(err.message || 'Error creating batch invoices');
    } finally {
      setSubmitting(false);
    }
  };

  const fmt = (n: number) => `${currency} ${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={`⚡ Bill Completed Work Customer-Wise — ${projectName}`}>
      {loading ? (
        <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
          Loading assigned customers and completed tasks...
        </div>
      ) : (
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {/* Header Info Banner */}
          <div style={{ background: 'rgba(99, 102, 241, 0.08)', border: '1px solid #6366f1', padding: '0.85rem 1rem', borderRadius: '8px', fontSize: '0.85rem', color: 'var(--text-primary)' }}>
            <strong>Multi-Customer Billing:</strong> Generates individual invoices for each allocated customer under this project for verified work progress. All individual invoices sum exactly to the total completed work amount.
          </div>

          {/* Scope & Task Picker */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.9rem' }}>
            <div>
              <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Select Completed Task (Optional)</label>
              <select
                className="form-input"
                value={selectedTaskId}
                onChange={(e) => handleTaskSelect(e.target.value)}
              >
                <option value="">-- Custom Scope Work --</option>
                {completedTasks.map((t) => (
                  <option key={t.task_id} value={String(t.task_id)}>
                    {t.task_name} (Plan: {currency} {Number(t.budget_amount || 0).toLocaleString()})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Total Completed Work Amount ({currency}) *</label>
              <input
                type="number"
                step="0.01"
                className="form-input"
                value={totalWorkAmount}
                onChange={(e) => handleTotalAmountChange(e.target.value)}
                placeholder="e.g. 100000"
                required
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: '0.9rem' }}>
            <div>
              <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Completed Work Scope Title *</label>
              <input
                className="form-input"
                value={scopeTitle}
                onChange={(e) => setScopeTitle(e.target.value)}
                placeholder="e.g. Structural RCC Reinforcement & Shuttering"
                required
              />
            </div>
            <div>
              <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Invoice Date</label>
              <input
                type="date"
                className="form-input"
                value={invoiceDate}
                onChange={(e) => setInvoiceDate(e.target.value)}
              />
            </div>
            <div>
              <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Due Date</label>
              <input
                type="date"
                className="form-input"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>
          </div>

          {/* Distribution Strategy Selector */}
          <div style={{ background: 'var(--bg-secondary)', padding: '1rem', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
            <div style={{ fontSize: '0.85rem', fontWeight: 700, marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <Split size={16} color="#6366f1" /> Choose How Completed Work Is Split Across Customers:
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem' }}>
              <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', cursor: 'pointer', padding: '0.6rem', borderRadius: '6px', border: distributionMode === 'bhk_config' ? '1.5px solid #6366f1' : '1px solid var(--border-color)', background: distributionMode === 'bhk_config' ? 'rgba(99, 102, 241, 0.08)' : 'transparent' }}>
                <input
                  type="radio"
                  name="distributionMode"
                  checked={distributionMode === 'bhk_config'}
                  onChange={() => handleModeChange('bhk_config')}
                  style={{ marginTop: '0.2rem' }}
                />
                <div>
                  <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>By Unit Configuration (BHK)</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>e.g. 1 BHK: 7,000 | 2 BHK: 10,000 | 3 BHK: 12,000</div>
                </div>
              </label>

              <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', cursor: 'pointer', padding: '0.6rem', borderRadius: '6px', border: distributionMode === 'equal' ? '1.5px solid #6366f1' : '1px solid var(--border-color)', background: distributionMode === 'equal' ? 'rgba(99, 102, 241, 0.08)' : 'transparent' }}>
                <input
                  type="radio"
                  name="distributionMode"
                  checked={distributionMode === 'equal'}
                  onChange={() => handleModeChange('equal')}
                  style={{ marginTop: '0.2rem' }}
                />
                <div>
                  <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>Equal Split Per Person</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Split total evenly (e.g. 100,000 / 10 = 10,000 each)</div>
                </div>
              </label>

              <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', cursor: 'pointer', padding: '0.6rem', borderRadius: '6px', border: distributionMode === 'proportional' ? '1.5px solid #6366f1' : '1px solid var(--border-color)', background: distributionMode === 'proportional' ? 'rgba(99, 102, 241, 0.08)' : 'transparent' }}>
                <input
                  type="radio"
                  name="distributionMode"
                  checked={distributionMode === 'proportional'}
                  onChange={() => handleModeChange('proportional')}
                  style={{ marginTop: '0.2rem' }}
                />
                <div>
                  <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>Proportional to Agreement Value</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Weighted by customer flat/unit commercial value</div>
                </div>
              </label>
            </div>

            {/* BHK / Category rate inputs if bhk_config mode active */}
            {distributionMode === 'bhk_config' && Object.keys(categoryRates).length > 0 && (
              <div style={{ marginTop: '0.9rem', paddingTop: '0.85rem', borderTop: '1px dashed var(--border-color)' }}>
                <div style={{ fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.45rem', color: 'var(--text-secondary)' }}>
                  Set Billable Rate Per Configuration / Unit Type:
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
                  {Object.entries(categoryRates).map(([cat, rateVal]) => (
                    <div key={cat} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', background: 'var(--bg-card)', padding: '0.35rem 0.65rem', borderRadius: '6px', border: '1px solid var(--border-color)' }}>
                      <span style={{ fontSize: '0.82rem', fontWeight: 600 }}>{cat}:</span>
                      <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{currency}</span>
                      <input
                        type="number"
                        step="0.01"
                        value={rateVal}
                        onChange={(e) => handleCategoryRateChange(cat, e.target.value)}
                        style={{ width: '95px', padding: '0.3rem 0.45rem', fontSize: '0.82rem', borderRadius: '4px', border: '1px solid var(--border-color)', background: 'var(--bg-input)' }}
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Customer Allocation Table */}
          <div style={{ border: '1px solid var(--border-color)', borderRadius: '8px', overflowX: 'auto', maxHeight: '320px' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem', textAlign: 'left' }}>
              <thead style={{ position: 'sticky', top: 0, background: 'var(--bg-card)', zIndex: 1, borderBottom: '1px solid var(--border-color)' }}>
                <tr style={{ color: 'var(--text-secondary)' }}>
                  <th style={{ padding: '0.6rem 0.75rem' }}>#</th>
                  <th style={{ padding: '0.6rem 0.75rem' }}>Customer</th>
                  <th style={{ padding: '0.6rem 0.75rem' }}>Allocation / Unit</th>
                  <th style={{ padding: '0.6rem 0.75rem' }}>Type / BHK</th>
                  <th style={{ padding: '0.6rem 0.75rem', width: '135px' }}>Bill Amount ({currency})</th>
                  <th style={{ padding: '0.6rem 0.75rem', textAlign: 'right' }}>Tax (5% UAE VAT)</th>
                  <th style={{ padding: '0.6rem 0.75rem', textAlign: 'right' }}>Total Invoice</th>
                </tr>
              </thead>
              <tbody>
                {items.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                      No customers assigned to allocations found for this project.
                    </td>
                  </tr>
                ) : (
                  items.map((it, idx) => (
                    <tr key={it.allocation_id || idx} style={{ borderBottom: '1px solid var(--border-color)' }}>
                      <td style={{ padding: '0.55rem 0.75rem', color: 'var(--text-secondary)' }}>{idx + 1}</td>
                      <td style={{ padding: '0.55rem 0.75rem', fontWeight: 600 }}>{it.customer_name}</td>
                      <td style={{ padding: '0.55rem 0.75rem' }}>
                        <span style={{ padding: '0.2rem 0.45rem', borderRadius: '4px', background: 'rgba(99, 102, 241, 0.12)', color: '#6366f1', fontWeight: 700, fontSize: '0.78rem' }}>
                          {it.unit_code}
                        </span>
                      </td>
                      <td style={{ padding: '0.55rem 0.75rem', color: 'var(--text-secondary)' }}>{it.unit_type}</td>
                      <td style={{ padding: '0.55rem 0.75rem' }}>
                        <input
                          type="number"
                          step="0.01"
                          value={it.amount}
                          onChange={(e) => handleItemAmountChange(idx, e.target.value)}
                          style={{ width: '100%', padding: '0.35rem 0.5rem', borderRadius: '4px', border: '1px solid var(--border-color)', background: 'var(--bg-input)', fontSize: '0.82rem', fontWeight: 600 }}
                        />
                      </td>
                      <td style={{ padding: '0.55rem 0.75rem', textAlign: 'right', color: 'var(--text-secondary)' }}>
                        +{fmt(it.tax_amount)}
                      </td>
                      <td style={{ padding: '0.55rem 0.75rem', textAlign: 'right', fontWeight: 700, color: '#10b981' }}>
                        {fmt(it.total_amount)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Reconciliation & Totals Summary */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem', background: 'var(--bg-secondary)', padding: '0.9rem 1.1rem', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
            <div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Customers to Invoice</div>
              <div style={{ fontSize: '1.05rem', fontWeight: 700 }}>{items.length} Customers</div>
            </div>
            <div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Total Allocated Scope</div>
              <div style={{ fontSize: '1.05rem', fontWeight: 800, color: '#6366f1' }}>{fmt(totalInvoicedBase)}</div>
            </div>
            <div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Target Work Amount</div>
              <div style={{ fontSize: '1.05rem', fontWeight: 700 }}>{fmt(targetTotal)}</div>
            </div>
            <div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Reconciliation Status</div>
              <div style={{ fontSize: '0.85rem', fontWeight: 700, color: isBalanced ? '#10b981' : '#f59e0b', display: 'flex', alignItems: 'center', gap: '0.3rem', marginTop: '0.2rem' }}>
                {isBalanced ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
                {isBalanced ? '100% Balanced' : `Diff: ${fmt(Math.abs(totalInvoicedBase - targetTotal))}`}
              </div>
            </div>
            <div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Grand Total with Tax</div>
              <div style={{ fontSize: '1.15rem', fontWeight: 900, color: '#10b981' }}>{fmt(grandInvoicedTotal)}</div>
            </div>
          </div>

          {/* Action Buttons */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', paddingTop: '0.5rem', borderTop: '1px solid var(--border-color)' }}>
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={submitting || items.length === 0}>
              <Send size={15} style={{ marginRight: '0.4rem' }} />
              {submitting ? 'Generating Invoices...' : `Generate & Dispatch Invoices to ${items.length} Customers`}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
};


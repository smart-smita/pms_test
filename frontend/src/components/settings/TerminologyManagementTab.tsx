import React, { useEffect, useMemo, useState } from 'react';
import { apiRequest } from '../../services/api';
import { useTerminology, TerminologyItem, PhraseItem } from '../../context/TerminologyContext';
import { Button } from '../common/Button';
import { Badge } from '../common/Badge';
import { Modal } from '../common/Modal';
import { showSuccess, showError } from '../../utils/toast';
import {
  Search,
  Edit,
  RotateCcw,
  Download,
  Upload,
  History,
  MessageSquare,
  Type,
  CheckCircle2,
  Eye,
} from 'lucide-react';

export const TerminologyManagementTab: React.FC = () => {
  const { terms, phrases, refreshTerminology } = useTerminology();

  const [subTab, setSubTab] = useState<'terms' | 'phrases' | 'history'>('terms');
  const [search, setSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'customized' | 'default'>('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);

  const [editingTerm, setEditingTerm] = useState<TerminologyItem | null>(null);
  const [termForm, setTermForm] = useState({ custom_label: '', singular_label: '', plural_label: '', description: '' });

  const [editingPhrase, setEditingPhrase] = useState<PhraseItem | null>(null);
  const [phraseForm, setPhraseForm] = useState({ custom_phrase: '' });

  const [historyRows, setHistoryRows] = useState<any[]>([]);
  const [saving, setSaving] = useState(false);

  const loadHistory = async () => {
    try {
      const res = await apiRequest<any[]>('/terminology/history?limit=100');
      if (res.success && Array.isArray(res.data)) setHistoryRows(res.data);
    } catch {}
  };

  useEffect(() => {
    if (subTab === 'history') loadHistory();
  }, [subTab]);

  const modules = useMemo(() => {
    const set = new Set(terms.map((t) => t.module));
    return Array.from(set).sort();
  }, [terms]);

  const filteredTerms = useMemo(() => {
    const q = search.trim().toLowerCase();
    return terms.filter((t) => {
      if (moduleFilter && t.module !== moduleFilter) return false;
      if (statusFilter === 'customized' && !t.is_customized) return false;
      if (statusFilter === 'default' && t.is_customized) return false;
      if (!q) return true;
      return (
        t.default_label.toLowerCase().includes(q) ||
        (t.custom_label || '').toLowerCase().includes(q) ||
        t.terminology_key.toLowerCase().includes(q) ||
        t.module.toLowerCase().includes(q)
      );
    });
  }, [terms, search, moduleFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredTerms.length / pageSize));
  const pagedTerms = filteredTerms.slice((page - 1) * pageSize, page * pageSize);

  const filteredPhrases = useMemo(() => {
    const q = search.trim().toLowerCase();
    return phrases.filter((p) => {
      if (moduleFilter && p.module !== moduleFilter) return false;
      if (statusFilter === 'customized' && !p.is_customized) return false;
      if (statusFilter === 'default' && p.is_customized) return false;
      if (!q) return true;
      return (
        p.default_phrase.toLowerCase().includes(q) ||
        (p.custom_phrase || '').toLowerCase().includes(q) ||
        p.phrase_key.toLowerCase().includes(q)
      );
    });
  }, [phrases, search, moduleFilter, statusFilter]);

  const openEditTerm = (t: TerminologyItem) => {
    setEditingTerm(t);
    setTermForm({
      custom_label: t.custom_label || t.default_label,
      singular_label: t.singular_label || t.custom_label || t.default_label,
      plural_label: t.plural_label || `${t.custom_label || t.default_label}s`,
      description: t.description || '',
    });
  };

  const handleSaveTerm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTerm) return;
    setSaving(true);
    try {
      const res = await apiRequest(`/terminology/${encodeURIComponent(editingTerm.terminology_key)}`, {
        method: 'PUT',
        body: JSON.stringify(termForm),
      });
      if (res.success) {
        showSuccess(`Updated "${editingTerm.default_label}" → "${termForm.custom_label || editingTerm.default_label}"`);
        setEditingTerm(null);
        await refreshTerminology();
      } else {
        showError(res.message || 'Update failed');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleResetTerm = async (key: string) => {
    const res = await apiRequest(`/terminology/${encodeURIComponent(key)}/reset`, { method: 'POST' });
    if (res.success) {
      showSuccess('Terminology reset to default');
      await refreshTerminology();
    } else {
      showError(res.message || 'Reset failed');
    }
  };

  const handleResetAll = async () => {
    if (!window.confirm('Reset ALL custom terminology and phrases back to system defaults?')) return;
    const res = await apiRequest('/terminology/reset-all', { method: 'POST' });
    if (res.success) {
      showSuccess('All terminology reset to defaults');
      await refreshTerminology();
    } else {
      showError(res.message || 'Reset failed');
    }
  };

  const handleSavePhrase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPhrase) return;
    setSaving(true);
    try {
      const res = await apiRequest(`/terminology/phrases/${encodeURIComponent(editingPhrase.phrase_key)}`, {
        method: 'PUT',
        body: JSON.stringify(phraseForm),
      });
      if (res.success) {
        showSuccess('Phrase updated');
        setEditingPhrase(null);
        await refreshTerminology();
      } else {
        showError(res.message || 'Update failed');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleResetPhrase = async (key: string) => {
    const res = await apiRequest(`/terminology/phrases/${encodeURIComponent(key)}/reset`, { method: 'POST' });
    if (res.success) {
      showSuccess('Phrase reset to default');
      await refreshTerminology();
    }
  };

  const handleExportCsv = () => {
    const header = ['Sr No', 'Key', 'Module', 'Default Name', 'Custom Name', 'Singular', 'Plural', 'Status'];
    const rows = filteredTerms.map((t, idx) => [
      idx + 1,
      t.terminology_key,
      t.module,
      t.default_label,
      t.custom_label || t.default_label,
      t.singular_label,
      t.plural_label,
      t.is_customized ? 'Customized' : 'Default',
    ]);
    const csv = [header, ...rows].map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'pms_terminology.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportJson = async () => {
    const res = await apiRequest<any>('/terminology/export');
    if (res.success && res.data) {
      const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'pms_terminology_config.json';
      a.click();
      URL.revokeObjectURL(url);
    }
  };

  const handleImportJson = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        const res = await apiRequest('/terminology/import', { method: 'POST', body: JSON.stringify(parsed) });
        if (res.success) {
          showSuccess(res.message || 'Terminology imported');
          await refreshTerminology();
        } else {
          showError(res.message || 'Import failed');
        }
      } catch {
        showError('Invalid JSON file');
      }
    };
    reader.readAsText(file);
  };

  const previewSing = termForm.singular_label?.trim() || termForm.custom_label?.trim() || editingTerm?.default_label || '';
  const previewPlur = termForm.plural_label?.trim() || `${previewSing}s`;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, color: 'var(--text-primary)' }}>
            System Terminology & Dynamic Labels Management
          </h3>
          <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
            Customize system terms (e.g., WBS → Discipline, Task → Activity) and phrases across Sidebar, Forms, Tables, Reports, and PDFs.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
          <Button variant="secondary" onClick={handleExportCsv}><Download size={14} /> Excel / CSV</Button>
          <Button variant="secondary" onClick={handleExportJson}><Download size={14} /> Export JSON</Button>
          <label style={{ cursor: 'pointer', padding: '0.45rem 0.75rem', borderRadius: '8px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', fontSize: '0.8rem', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
            <Upload size={14} /> Import JSON
            <input type="file" accept=".json" hidden onChange={(e) => handleImportJson(e.target.files?.[0])} />
          </label>
          <Button variant="secondary" onClick={handleResetAll}><RotateCcw size={14} color="#ef4444" /> Reset All</Button>
        </div>
      </div>

      {/* Sub-tabs */}
      <div style={{ display: 'flex', gap: '0.45rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.65rem' }}>
        {[
          { id: 'terms', label: `Terminology (${terms.length})`, icon: Type },
          { id: 'phrases', label: `Dynamic Phrases (${phrases.length})`, icon: MessageSquare },
          { id: 'history', label: 'Change History', icon: History },
        ].map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id as any)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                padding: '0.45rem 0.85rem',
                borderRadius: '8px',
                border: active ? '1px solid var(--primary)' : '1px solid var(--border-color)',
                background: active ? 'var(--primary)' : 'var(--bg-card)',
                color: active ? '#fff' : 'var(--text-primary)',
                fontSize: '0.8rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <Icon size={14} /> {t.label}
            </button>
          );
        })}
      </div>

      {/* Filter Bar */}
      {subTab !== 'history' && (
        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ position: 'relative', flex: '1 1 240px' }}>
            <Search size={15} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input
              className="form-input"
              style={{ paddingLeft: '32px' }}
              placeholder="Search terminology, key, or phrase..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            />
          </div>
          <select className="form-input" style={{ width: '190px' }} value={moduleFilter} onChange={(e) => { setModuleFilter(e.target.value); setPage(1); }}>
            <option value="">All Modules</option>
            {modules.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
          <select className="form-input" style={{ width: '160px' }} value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value as any); setPage(1); }}>
            <option value="all">All Status</option>
            <option value="customized">Customized Only</option>
            <option value="default">Default Only</option>
          </select>
          {subTab === 'terms' && (
            <select className="form-input" style={{ width: '110px' }} value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}>
              <option value={10}>10 / page</option>
              <option value={15}>15 / page</option>
              <option value={25}>25 / page</option>
              <option value={100}>100 / page</option>
            </select>
          )}
        </div>
      )}

      {/* TERMINOLOGY TABLE */}
      {subTab === 'terms' && (
        <>
          <div style={{ overflowX: 'auto', border: '1px solid var(--border-color)', borderRadius: '10px' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
              <thead>
                <tr style={{ background: 'var(--bg-secondary)', textAlign: 'left', borderBottom: '1px solid var(--border-color)' }}>
                  <th style={{ padding: '0.65rem 0.75rem' }}>Sr. No.</th>
                  <th style={{ padding: '0.65rem 0.75rem' }}>Module</th>
                  <th style={{ padding: '0.65rem 0.75rem' }}>Default Name</th>
                  <th style={{ padding: '0.65rem 0.75rem' }}>Custom Name</th>
                  <th style={{ padding: '0.65rem 0.75rem' }}>Singular</th>
                  <th style={{ padding: '0.65rem 0.75rem' }}>Plural</th>
                  <th style={{ padding: '0.65rem 0.75rem' }}>Status</th>
                  <th style={{ padding: '0.65rem 0.75rem', textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {pagedTerms.map((t, idx) => (
                  <tr key={t.terminology_key} style={{ borderBottom: '1px solid var(--border-color)' }}>
                    <td style={{ padding: '0.6rem 0.75rem' }}>{(page - 1) * pageSize + idx + 1}</td>
                    <td style={{ padding: '0.6rem 0.75rem', color: 'var(--text-secondary)' }}>{t.module}</td>
                    <td style={{ padding: '0.6rem 0.75rem', fontWeight: 600 }}>{t.default_label}</td>
                    <td style={{ padding: '0.6rem 0.75rem', fontWeight: 700, color: t.is_customized ? 'var(--primary)' : 'var(--text-primary)' }}>
                      {t.custom_label || t.default_label}
                    </td>
                    <td style={{ padding: '0.6rem 0.75rem' }}>{t.singular_label}</td>
                    <td style={{ padding: '0.6rem 0.75rem' }}>{t.plural_label}</td>
                    <td style={{ padding: '0.6rem 0.75rem' }}>
                      <Badge variant={t.is_customized ? 'success' : 'info'}>{t.is_customized ? 'Customized' : 'Default'}</Badge>
                    </td>
                    <td style={{ padding: '0.6rem 0.75rem', textAlign: 'right', display: 'flex', justifyContent: 'flex-end', gap: '0.35rem' }}>
                      <Button variant="secondary" onClick={() => openEditTerm(t)}><Edit size={13} /> Edit</Button>
                      {t.is_customized && (
                        <Button variant="secondary" onClick={() => handleResetTerm(t.terminology_key)} title="Reset to Default">
                          <RotateCcw size={13} color="#ef4444" />
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
            <span>Showing {pagedTerms.length} of {filteredTerms.length} terminology keys</span>
            <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
              <Button variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Prev</Button>
              <span>Page {page} of {totalPages}</span>
              <Button variant="secondary" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Next</Button>
            </div>
          </div>
        </>
      )}

      {/* PHRASES TABLE */}
      {subTab === 'phrases' && (
        <div style={{ overflowX: 'auto', border: '1px solid var(--border-color)', borderRadius: '10px' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
            <thead>
              <tr style={{ background: 'var(--bg-secondary)', textAlign: 'left', borderBottom: '1px solid var(--border-color)' }}>
                <th style={{ padding: '0.65rem 0.75rem' }}>Sr. No.</th>
                <th style={{ padding: '0.65rem 0.75rem' }}>Module</th>
                <th style={{ padding: '0.65rem 0.75rem' }}>Default Phrase</th>
                <th style={{ padding: '0.65rem 0.75rem' }}>Custom Phrase</th>
                <th style={{ padding: '0.65rem 0.75rem' }}>Status</th>
                <th style={{ padding: '0.65rem 0.75rem', textAlign: 'right' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredPhrases.map((p, idx) => (
                <tr key={p.phrase_key} style={{ borderBottom: '1px solid var(--border-color)' }}>
                  <td style={{ padding: '0.6rem 0.75rem' }}>{idx + 1}</td>
                  <td style={{ padding: '0.6rem 0.75rem', color: 'var(--text-secondary)' }}>{p.module}</td>
                  <td style={{ padding: '0.6rem 0.75rem', fontWeight: 600 }}>{p.default_phrase}</td>
                  <td style={{ padding: '0.6rem 0.75rem', fontWeight: 700, color: p.is_customized ? 'var(--primary)' : 'var(--text-primary)' }}>
                    {p.custom_phrase || p.default_phrase}
                  </td>
                  <td style={{ padding: '0.6rem 0.75rem' }}>
                    <Badge variant={p.is_customized ? 'success' : 'info'}>{p.is_customized ? 'Customized' : 'Default'}</Badge>
                  </td>
                  <td style={{ padding: '0.6rem 0.75rem', textAlign: 'right', display: 'flex', justifyContent: 'flex-end', gap: '0.35rem' }}>
                    <Button variant="secondary" onClick={() => { setEditingPhrase(p); setPhraseForm({ custom_phrase: p.custom_phrase || p.default_phrase }); }}>
                      <Edit size={13} /> Edit
                    </Button>
                    {p.is_customized && (
                      <Button variant="secondary" onClick={() => handleResetPhrase(p.phrase_key)}><RotateCcw size={13} color="#ef4444" /></Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* HISTORY TABLE */}
      {subTab === 'history' && (
        <div style={{ overflowX: 'auto', border: '1px solid var(--border-color)', borderRadius: '10px' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
            <thead>
              <tr style={{ background: 'var(--bg-secondary)', textAlign: 'left', borderBottom: '1px solid var(--border-color)' }}>
                <th style={{ padding: '0.65rem 0.75rem' }}>Date</th>
                <th style={{ padding: '0.65rem 0.75rem' }}>Module</th>
                <th style={{ padding: '0.65rem 0.75rem' }}>Key</th>
                <th style={{ padding: '0.65rem 0.75rem' }}>Previous Value</th>
                <th style={{ padding: '0.65rem 0.75rem' }}>New Value</th>
                <th style={{ padding: '0.65rem 0.75rem' }}>Changed By</th>
              </tr>
            </thead>
            <tbody>
              {historyRows.length === 0 ? (
                <tr><td colSpan={6} style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-muted)' }}>No terminology changes recorded yet.</td></tr>
              ) : (
                historyRows.map((h) => (
                  <tr key={h.history_id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                    <td style={{ padding: '0.6rem 0.75rem' }}>{new Date(h.changed_at).toLocaleString()}</td>
                    <td style={{ padding: '0.6rem 0.75rem' }}>{h.module}</td>
                    <td style={{ padding: '0.6rem 0.75rem', fontFamily: 'monospace', fontSize: '0.76rem' }}>{h.terminology_key}</td>
                    <td style={{ padding: '0.6rem 0.75rem', color: 'var(--text-muted)' }}>{h.previous_value}</td>
                    <td style={{ padding: '0.6rem 0.75rem', fontWeight: 700, color: 'var(--primary)' }}>{h.new_value}</td>
                    <td style={{ padding: '0.6rem 0.75rem' }}>{h.changed_by_name}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* EDIT TERMINOLOGY MODAL WITH LIVE PREVIEW */}
      {editingTerm && (
        <Modal isOpen={!!editingTerm} onClose={() => setEditingTerm(null)} size="lg" title={`Edit Terminology: ${editingTerm.default_label}`}>
          <form onSubmit={handleSaveTerm} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Module</label>
                <input className="form-input" disabled value={editingTerm.module} />
              </div>
              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Default Terminology</label>
                <input className="form-input" disabled value={editingTerm.default_label} />
              </div>
              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Custom Terminology *</label>
                <input
                  className="form-input"
                  required
                  value={termForm.custom_label}
                  onChange={(e) => {
                    const v = e.target.value;
                    setTermForm({
                      ...termForm,
                      custom_label: v,
                      singular_label: v,
                      plural_label: v.endsWith('s') ? v : `${v}s`,
                    });
                  }}
                />
              </div>
              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Singular Name *</label>
                <input className="form-input" required value={termForm.singular_label} onChange={(e) => setTermForm({ ...termForm, singular_label: e.target.value })} />
              </div>
              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Plural Name *</label>
                <input className="form-input" required value={termForm.plural_label} onChange={(e) => setTermForm({ ...termForm, plural_label: e.target.value })} />
              </div>
              <div>
                <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Description</label>
                <input className="form-input" value={termForm.description} onChange={(e) => setTermForm({ ...termForm, description: e.target.value })} />
              </div>
            </div>

            {/* LIVE PREVIEW */}
            <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '8px', padding: '0.85rem' }}>
              <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--primary)', display: 'flex', alignItems: 'center', gap: '0.35rem', marginBottom: '0.5rem' }}>
                <Eye size={14} /> Live Application Preview
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.45rem', fontSize: '0.8rem' }}>
                <div><strong>Page Title:</strong> {previewSing} Management</div>
                <div><strong>Sidebar Item:</strong> {previewPlur}</div>
                <div><strong>Add Button:</strong> + Create {previewSing}</div>
                <div><strong>List Heading:</strong> {previewSing} List</div>
                <div><strong>Detail View:</strong> {previewSing} Details</div>
                <div><strong>KPI Metric:</strong> Total {previewPlur}</div>
                <div><strong>Dropdown:</strong> Select {previewSing}</div>
                <div><strong>Report Title:</strong> {previewSing} Report</div>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <Button type="button" variant="secondary" onClick={() => setEditingTerm(null)}>Cancel</Button>
              <Button type="submit" variant="primary" disabled={saving}><CheckCircle2 size={14} /> {saving ? 'Saving...' : 'Save & Apply'}</Button>
            </div>
          </form>
        </Modal>
      )}

      {/* EDIT PHRASE MODAL */}
      {editingPhrase && (
        <Modal isOpen={!!editingPhrase} onClose={() => setEditingPhrase(null)} size="md" title={`Edit Phrase (${editingPhrase.module})`}>
          <form onSubmit={handleSavePhrase} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Default Phrase</label>
              <input className="form-input" disabled value={editingPhrase.default_phrase} />
            </div>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Custom Phrase *</label>
              <input className="form-input" required value={phraseForm.custom_phrase} onChange={(e) => setPhraseForm({ custom_phrase: e.target.value })} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <Button type="button" variant="secondary" onClick={() => setEditingPhrase(null)}>Cancel</Button>
              <Button type="submit" variant="primary" disabled={saving}><CheckCircle2 size={14} /> Save Phrase</Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};


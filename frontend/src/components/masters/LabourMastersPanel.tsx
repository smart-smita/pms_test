import React, { useEffect, useState } from 'react';
import { apiRequest } from '../../services/api';
import { Button } from '../common/Button';
import { Badge } from '../common/Badge';
import { Modal } from '../common/Modal';
import { showSuccess, showError } from '../../utils/toast';
import { Plus, Edit2, Trash2, Layers, Wrench, Coins } from 'lucide-react';

export const LabourMastersPanel: React.FC = () => {
  const [subTab, setSubTab] = useState<'categories' | 'skills' | 'rates'>('categories');
  const [categories, setCategories] = useState<any[]>([]);
  const [skills, setSkills] = useState<any[]>([]);
  const [rates, setRates] = useState<any[]>([]);
  const [countries, setCountries] = useState<any[]>([]);
  const [currencies, setCurrencies] = useState<any[]>([]);
  const [units, setUnits] = useState<any[]>([]);
  const [taxes, setTaxes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [catModal, setCatModal] = useState<{ open: boolean; item?: any }>({ open: false });
  const [catForm, setCatForm] = useState({ category_code: '', category_name: '', description: '', is_active: true });

  const [skillModal, setSkillModal] = useState<{ open: boolean; item?: any }>({ open: false });
  const [skillForm, setSkillForm] = useState({ skill_code: '', skill_name: '', category_id: '', description: '', is_active: true });

  const [rateModal, setRateModal] = useState<{ open: boolean; item?: any }>({ open: false });
  const [rateForm, setRateForm] = useState({
    country_id: '',
    currency_id: '',
    category_id: '',
    skill_id: '',
    unit_id: '',
    unit_name: 'Hours',
    standard_rate: '',
    overtime_rate: '0',
    effective_date: new Date().toISOString().slice(0, 10),
    tax_applicable: false,
    tax_id: '',
    is_active: true,
  });

  const loadAll = async () => {
    setLoading(true);
    try {
      const [cRes, sRes, rRes, coRes, curRes, uRes, tRes] = await Promise.all([
        apiRequest<any[]>('/masters/labour-categories'),
        apiRequest<any[]>('/masters/labour-skills'),
        apiRequest<any[]>('/masters/labour-rates'),
        apiRequest<any[]>('/masters/countries'),
        apiRequest<any[]>('/masters/currencies'),
        apiRequest<any[]>('/masters/units'),
        apiRequest<any[]>('/masters/taxes'),
      ]);
      if (cRes.success && Array.isArray(cRes.data)) setCategories(cRes.data);
      if (sRes.success && Array.isArray(sRes.data)) setSkills(sRes.data);
      if (rRes.success && Array.isArray(rRes.data)) setRates(rRes.data);
      if (coRes.success && Array.isArray(coRes.data)) setCountries(coRes.data);
      if (curRes.success && Array.isArray(curRes.data)) setCurrencies(curRes.data);
      if (uRes.success && Array.isArray(uRes.data)) setUnits(uRes.data);
      if (tRes.success && Array.isArray(tRes.data)) setTaxes(tRes.data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const saveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const isEdit = Boolean(catModal.item?.category_id);
    const url = isEdit ? `/masters/labour-categories/${catModal.item.category_id}` : '/masters/labour-categories';
    const res = await apiRequest(url, {
      method: isEdit ? 'PUT' : 'POST',
      body: JSON.stringify(catForm),
    });
    if (res.success) {
      showSuccess(isEdit ? 'Category updated' : 'Category created');
      setCatModal({ open: false });
      loadAll();
    } else {
      showError(res.message || 'Failed to save category');
    }
  };

  const deleteCategory = async (id: number) => {
    const res = await apiRequest(`/masters/labour-categories/${id}`, { method: 'DELETE' });
    if (res.success) {
      showSuccess('Category deleted');
      loadAll();
    }
  };

  const saveSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    const isEdit = Boolean(skillModal.item?.skill_id);
    const url = isEdit ? `/masters/labour-skills/${skillModal.item.skill_id}` : '/masters/labour-skills';
    const res = await apiRequest(url, {
      method: isEdit ? 'PUT' : 'POST',
      body: JSON.stringify({
        ...skillForm,
        category_id: skillForm.category_id ? Number(skillForm.category_id) : null,
      }),
    });
    if (res.success) {
      showSuccess(isEdit ? 'Skill updated' : 'Skill created');
      setSkillModal({ open: false });
      loadAll();
    } else {
      showError(res.message || 'Failed to save skill');
    }
  };

  const deleteSkill = async (id: number) => {
    const res = await apiRequest(`/masters/labour-skills/${id}`, { method: 'DELETE' });
    if (res.success) {
      showSuccess('Skill deleted');
      loadAll();
    }
  };

  const saveRate = async (e: React.FormEvent) => {
    e.preventDefault();
    const isEdit = Boolean(rateModal.item?.rate_id);
    const url = isEdit ? `/masters/labour-rates/${rateModal.item.rate_id}` : '/masters/labour-rates';
    const selectedUnit = units.find((u) => String(u.unit_id) === String(rateForm.unit_id));
    const res = await apiRequest(url, {
      method: isEdit ? 'PUT' : 'POST',
      body: JSON.stringify({
        country_id: rateForm.country_id ? Number(rateForm.country_id) : null,
        currency_id: rateForm.currency_id ? Number(rateForm.currency_id) : null,
        category_id: rateForm.category_id ? Number(rateForm.category_id) : null,
        skill_id: rateForm.skill_id ? Number(rateForm.skill_id) : null,
        unit_id: rateForm.unit_id ? Number(rateForm.unit_id) : null,
        unit_name: selectedUnit?.unit_name || rateForm.unit_name || 'Hours',
        standard_rate: Number(rateForm.standard_rate || 0),
        overtime_rate: Number(rateForm.overtime_rate || 0),
        effective_date: rateForm.effective_date || null,
        tax_applicable: rateForm.tax_applicable,
        tax_id: rateForm.tax_id ? Number(rateForm.tax_id) : null,
        is_active: rateForm.is_active,
      }),
    });
    if (res.success) {
      showSuccess(isEdit ? 'Rate updated' : 'Rate created');
      setRateModal({ open: false });
      loadAll();
    } else {
      showError(res.message || 'Failed to save rate');
    }
  };

  const deleteRate = async (id: number) => {
    const res = await apiRequest(`/masters/labour-rates/${id}`, { method: 'DELETE' });
    if (res.success) {
      showSuccess('Rate deleted');
      loadAll();
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <Button variant={subTab === 'categories' ? 'primary' : 'secondary'} onClick={() => setSubTab('categories')}>
            <Layers size={14} /> Labour Categories ({categories.length})
          </Button>
          <Button variant={subTab === 'skills' ? 'primary' : 'secondary'} onClick={() => setSubTab('skills')}>
            <Wrench size={14} /> Labour Skills ({skills.length})
          </Button>
          <Button variant={subTab === 'rates' ? 'primary' : 'secondary'} onClick={() => setSubTab('rates')}>
            <Coins size={14} /> Labour Rate Master ({rates.length})
          </Button>
        </div>

        {subTab === 'categories' && (
          <Button
            variant="primary"
            onClick={() => {
              setCatForm({ category_code: '', category_name: '', description: '', is_active: true });
              setCatModal({ open: true });
            }}
          >
            <Plus size={14} /> Add Category
          </Button>
        )}
        {subTab === 'skills' && (
          <Button
            variant="primary"
            onClick={() => {
              setSkillForm({ skill_code: '', skill_name: '', category_id: '', description: '', is_active: true });
              setSkillModal({ open: true });
            }}
          >
            <Plus size={14} /> Add Skill
          </Button>
        )}
        {subTab === 'rates' && (
          <Button
            variant="primary"
            onClick={() => {
              setRateForm({
                country_id: '',
                currency_id: '',
                category_id: '',
                skill_id: '',
                unit_id: '',
                unit_name: 'Hours',
                standard_rate: '',
                overtime_rate: '0',
                effective_date: new Date().toISOString().slice(0, 10),
                tax_applicable: false,
                tax_id: '',
                is_active: true,
              });
              setRateModal({ open: true });
            }}
          >
            <Plus size={14} /> Add Rate
          </Button>
        )}
      </div>

      {loading ? (
        <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)' }}>Loading labour masters...</div>
      ) : subTab === 'categories' ? (
        <div className="glass-card" style={{ padding: 0, overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-color)', background: 'var(--bg-secondary)', textAlign: 'left' }}>
                <th style={{ padding: '0.65rem 0.9rem' }}>Code</th>
                <th style={{ padding: '0.65rem 0.9rem' }}>Category Name</th>
                <th style={{ padding: '0.65rem 0.9rem' }}>Description</th>
                <th style={{ padding: '0.65rem 0.9rem' }}>Status</th>
                <th style={{ padding: '0.65rem 0.9rem', textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {categories.map((c) => (
                <tr key={c.category_id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                  <td style={{ padding: '0.6rem 0.9rem' }}>{c.category_code || '-'}</td>
                  <td style={{ padding: '0.6rem 0.9rem', fontWeight: 700 }}>{c.category_name}</td>
                  <td style={{ padding: '0.6rem 0.9rem', color: 'var(--text-secondary)' }}>{c.description || '-'}</td>
                  <td style={{ padding: '0.6rem 0.9rem' }}><Badge variant={c.is_active ? 'success' : 'neutral'}>{c.is_active ? 'Active' : 'Inactive'}</Badge></td>
                  <td style={{ padding: '0.6rem 0.9rem', textAlign: 'right' }}>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.35rem' }}>
                      <Button variant="secondary" onClick={() => { setCatForm({ category_code: c.category_code || '', category_name: c.category_name, description: c.description || '', is_active: Boolean(c.is_active) }); setCatModal({ open: true, item: c }); }}>
                        <Edit2 size={13} />
                      </Button>
                      <Button variant="secondary" onClick={() => deleteCategory(c.category_id)} style={{ color: 'var(--danger)' }}>
                        <Trash2 size={13} />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : subTab === 'skills' ? (
        <div className="glass-card" style={{ padding: 0, overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-color)', background: 'var(--bg-secondary)', textAlign: 'left' }}>
                <th style={{ padding: '0.65rem 0.9rem' }}>Code</th>
                <th style={{ padding: '0.65rem 0.9rem' }}>Skill Name</th>
                <th style={{ padding: '0.65rem 0.9rem' }}>Category</th>
                <th style={{ padding: '0.65rem 0.9rem' }}>Status</th>
                <th style={{ padding: '0.65rem 0.9rem', textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {skills.map((s) => (
                <tr key={s.skill_id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                  <td style={{ padding: '0.6rem 0.9rem' }}>{s.skill_code || '-'}</td>
                  <td style={{ padding: '0.6rem 0.9rem', fontWeight: 700 }}>{s.skill_name}</td>
                  <td style={{ padding: '0.6rem 0.9rem' }}>{s.category_name || '-'}</td>
                  <td style={{ padding: '0.6rem 0.9rem' }}><Badge variant={s.is_active ? 'success' : 'neutral'}>{s.is_active ? 'Active' : 'Inactive'}</Badge></td>
                  <td style={{ padding: '0.6rem 0.9rem', textAlign: 'right' }}>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.35rem' }}>
                      <Button variant="secondary" onClick={() => { setSkillForm({ skill_code: s.skill_code || '', skill_name: s.skill_name, category_id: s.category_id ? String(s.category_id) : '', description: s.description || '', is_active: Boolean(s.is_active) }); setSkillModal({ open: true, item: s }); }}>
                        <Edit2 size={13} />
                      </Button>
                      <Button variant="secondary" onClick={() => deleteSkill(s.skill_id)} style={{ color: 'var(--danger)' }}>
                        <Trash2 size={13} />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="glass-card" style={{ padding: 0, overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-color)', background: 'var(--bg-secondary)', textAlign: 'left' }}>
                <th style={{ padding: '0.65rem 0.9rem' }}>Country / Currency</th>
                <th style={{ padding: '0.65rem 0.9rem' }}>Category / Skill</th>
                <th style={{ padding: '0.65rem 0.9rem' }}>Unit</th>
                <th style={{ padding: '0.65rem 0.9rem', textAlign: 'right' }}>Standard Rate</th>
                <th style={{ padding: '0.65rem 0.9rem', textAlign: 'right' }}>Overtime Rate</th>
                <th style={{ padding: '0.65rem 0.9rem' }}>Effective</th>
                <th style={{ padding: '0.65rem 0.9rem' }}>Status</th>
                <th style={{ padding: '0.65rem 0.9rem', textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {rates.length === 0 ? (
                <tr><td colSpan={8} style={{ padding: '1.25rem', textAlign: 'center', color: 'var(--text-muted)' }}>No labour rates configured yet.</td></tr>
              ) : (
                rates.map((r) => (
                  <tr key={r.rate_id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                    <td style={{ padding: '0.6rem 0.9rem' }}>{r.country_name || 'All'} ({r.currency_code || 'AED'})</td>
                    <td style={{ padding: '0.6rem 0.9rem', fontWeight: 600 }}>{r.category_name || '-'} / {r.skill_name || '-'}</td>
                    <td style={{ padding: '0.6rem 0.9rem' }}>{r.master_unit_name || r.unit_name || 'Hours'}</td>
                    <td style={{ padding: '0.6rem 0.9rem', textAlign: 'right', fontWeight: 700 }}>{r.currency_symbol || ''} {Number(r.standard_rate || 0).toFixed(2)}</td>
                    <td style={{ padding: '0.6rem 0.9rem', textAlign: 'right' }}>{r.currency_symbol || ''} {Number(r.overtime_rate || 0).toFixed(2)}</td>
                    <td style={{ padding: '0.6rem 0.9rem' }}>{r.effective_date ? String(r.effective_date).slice(0, 10) : '-'}</td>
                    <td style={{ padding: '0.6rem 0.9rem' }}><Badge variant={r.is_active ? 'success' : 'neutral'}>{r.is_active ? 'Active' : 'Inactive'}</Badge></td>
                    <td style={{ padding: '0.6rem 0.9rem', textAlign: 'right' }}>
                      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.35rem' }}>
                        <Button variant="secondary" onClick={() => {
                          setRateForm({
                            country_id: r.country_id ? String(r.country_id) : '',
                            currency_id: r.currency_id ? String(r.currency_id) : '',
                            category_id: r.category_id ? String(r.category_id) : '',
                            skill_id: r.skill_id ? String(r.skill_id) : '',
                            unit_id: r.unit_id ? String(r.unit_id) : '',
                            unit_name: r.unit_name || 'Hours',
                            standard_rate: String(r.standard_rate || 0),
                            overtime_rate: String(r.overtime_rate || 0),
                            effective_date: r.effective_date ? String(r.effective_date).slice(0, 10) : '',
                            tax_applicable: Boolean(r.tax_applicable),
                            tax_id: r.tax_id ? String(r.tax_id) : '',
                            is_active: Boolean(r.is_active),
                          });
                          setRateModal({ open: true, item: r });
                        }}>
                          <Edit2 size={13} />
                        </Button>
                        <Button variant="secondary" onClick={() => deleteRate(r.rate_id)} style={{ color: 'var(--danger)' }}>
                          <Trash2 size={13} />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Category Modal */}
      <Modal isOpen={catModal.open} onClose={() => setCatModal({ open: false })} title={catModal.item ? 'Edit Labour Category' : 'Add Labour Category'} size="sm">
        <form onSubmit={saveCategory} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div><label className="form-label">Category Code</label><input className="form-input" value={catForm.category_code} onChange={(e) => setCatForm({ ...catForm, category_code: e.target.value })} /></div>
          <div><label className="form-label">Category Name *</label><input className="form-input" required value={catForm.category_name} onChange={(e) => setCatForm({ ...catForm, category_name: e.target.value })} /></div>
          <div><label className="form-label">Description</label><input className="form-input" value={catForm.description} onChange={(e) => setCatForm({ ...catForm, description: e.target.value })} /></div>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.82rem' }}>
            <input type="checkbox" checked={catForm.is_active} onChange={(e) => setCatForm({ ...catForm, is_active: e.target.checked })} /> Active
          </label>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <Button type="button" variant="secondary" onClick={() => setCatModal({ open: false })}>Cancel</Button>
            <Button type="submit" variant="primary">Save</Button>
          </div>
        </form>
      </Modal>

      {/* Skill Modal */}
      <Modal isOpen={skillModal.open} onClose={() => setSkillModal({ open: false })} title={skillModal.item ? 'Edit Labour Skill' : 'Add Labour Skill'} size="sm">
        <form onSubmit={saveSkill} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div><label className="form-label">Skill Code</label><input className="form-input" value={skillForm.skill_code} onChange={(e) => setSkillForm({ ...skillForm, skill_code: e.target.value })} /></div>
          <div><label className="form-label">Skill Name *</label><input className="form-input" required value={skillForm.skill_name} onChange={(e) => setSkillForm({ ...skillForm, skill_name: e.target.value })} /></div>
          <div>
            <label className="form-label">Labour Category</label>
            <select className="form-select" value={skillForm.category_id} onChange={(e) => setSkillForm({ ...skillForm, category_id: e.target.value })}>
              <option value="">-- Select Category --</option>
              {categories.map((c) => <option key={c.category_id} value={String(c.category_id)}>{c.category_name}</option>)}
            </select>
          </div>
          <div><label className="form-label">Description</label><input className="form-input" value={skillForm.description} onChange={(e) => setSkillForm({ ...skillForm, description: e.target.value })} /></div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <Button type="button" variant="secondary" onClick={() => setSkillModal({ open: false })}>Cancel</Button>
            <Button type="submit" variant="primary">Save</Button>
          </div>
        </form>
      </Modal>

      {/* Rate Modal */}
      <Modal isOpen={rateModal.open} onClose={() => setRateModal({ open: false })} title={rateModal.item ? 'Edit Labour Rate' : 'Add Labour Rate'} size="md">
        <form onSubmit={saveRate} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div>
              <label className="form-label">Country</label>
              <select className="form-select" value={rateForm.country_id} onChange={(e) => setRateForm({ ...rateForm, country_id: e.target.value })}>
                <option value="">-- All Countries --</option>
                {countries.map((c) => <option key={c.country_id} value={String(c.country_id)}>{c.country_name}</option>)}
              </select>
            </div>
            <div>
              <label className="form-label">Currency</label>
              <select className="form-select" value={rateForm.currency_id} onChange={(e) => setRateForm({ ...rateForm, currency_id: e.target.value })}>
                <option value="">-- Select Currency --</option>
                {currencies.map((c) => <option key={c.currency_id} value={String(c.currency_id)}>{c.currency_code} ({c.symbol})</option>)}
              </select>
            </div>
            <div>
              <label className="form-label">Labour Category</label>
              <select className="form-select" value={rateForm.category_id} onChange={(e) => setRateForm({ ...rateForm, category_id: e.target.value })}>
                <option value="">-- Select Category --</option>
                {categories.map((c) => <option key={c.category_id} value={String(c.category_id)}>{c.category_name}</option>)}
              </select>
            </div>
            <div>
              <label className="form-label">Labour Skill</label>
              <select className="form-select" value={rateForm.skill_id} onChange={(e) => setRateForm({ ...rateForm, skill_id: e.target.value })}>
                <option value="">-- Select Skill --</option>
                {skills.map((s) => <option key={s.skill_id} value={String(s.skill_id)}>{s.skill_name}</option>)}
              </select>
            </div>
            <div>
              <label className="form-label">Unit</label>
              <select className="form-select" value={rateForm.unit_id} onChange={(e) => setRateForm({ ...rateForm, unit_id: e.target.value })}>
                <option value="">-- Hours / Default --</option>
                {units.map((u) => <option key={u.unit_id} value={String(u.unit_id)}>{u.unit_name}</option>)}
              </select>
            </div>
            <div>
              <label className="form-label">Effective Date</label>
              <input className="form-input" type="date" value={rateForm.effective_date} onChange={(e) => setRateForm({ ...rateForm, effective_date: e.target.value })} />
            </div>
            <div>
              <label className="form-label">Standard Rate *</label>
              <input className="form-input" type="number" step="0.01" min="0" required value={rateForm.standard_rate} onChange={(e) => setRateForm({ ...rateForm, standard_rate: e.target.value })} />
            </div>
            <div>
              <label className="form-label">Overtime Rate</label>
              <input className="form-input" type="number" step="0.01" min="0" value={rateForm.overtime_rate} onChange={(e) => setRateForm({ ...rateForm, overtime_rate: e.target.value })} />
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.82rem' }}>
              <input type="checkbox" checked={rateForm.tax_applicable} onChange={(e) => setRateForm({ ...rateForm, tax_applicable: e.target.checked })} /> Tax Applicable
            </label>
            {rateForm.tax_applicable && (
              <select className="form-select" value={rateForm.tax_id} onChange={(e) => setRateForm({ ...rateForm, tax_id: e.target.value })} style={{ maxWidth: '220px' }}>
                <option value="">-- Select Tax --</option>
                {taxes.map((t) => <option key={t.tax_id} value={String(t.tax_id)}>{t.tax_name} ({t.tax_percentage}%)</option>)}
              </select>
            )}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <Button type="button" variant="secondary" onClick={() => setRateModal({ open: false })}>Cancel</Button>
            <Button type="submit" variant="primary">Save Rate</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};


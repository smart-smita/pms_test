import React, { useState, useEffect } from 'react';
import { Modal } from '../common/Modal';
import { Button } from '../common/Button';
import { apiRequest } from '../../services/api';
import { showSuccess, showError } from '../../utils/toast';
import { Camera, CheckSquare, Plus, Trash2, Upload, FileText, Image, Layers, CheckCircle2, AlertTriangle, Link2 } from 'lucide-react';

interface DemandSurveyModalProps {
  isOpen: boolean;
  onClose: () => void;
  projectId: number;
  customerId: number;
  quotationId?: number;
  projectName?: string;
  customerName?: string;
  currencySymbol?: string;
  taxPercentage?: number;
  taxName?: string;
  onSuccess: (demand: any) => void;
}

export const DemandSurveyModal: React.FC<DemandSurveyModalProps> = ({
  isOpen,
  onClose,
  projectId,
  customerId,
  quotationId = 1,
  projectName = 'Project',
  customerName = 'Customer',
  currencySymbol = 'AED',
  taxPercentage: propTaxPercentage,
  taxName: propTaxName,
  onSuccess,
}) => {
  const [isLoadingTasks, setIsLoadingTasks] = useState(false);
  const [eligibleTasks, setEligibleTasks] = useState<any[]>([]);
  const [selectedTaskIds, setSelectedTaskIds] = useState<number[]>([]);
  const [taskQuantities, setTaskQuantities] = useState<{ [taskId: number]: number }>({});
  const [customItems, setCustomItems] = useState<any[]>([]);

  // Survey Mode: 'attach_existing' vs 'create_new'
  const [surveyMode, setSurveyMode] = useState<'attach_existing' | 'create_new'>('attach_existing');
  const [existingSurveys, setExistingSurveys] = useState<any[]>([]);
  const [selectedExistingSurveyId, setSelectedExistingSurveyId] = useState<string>('');
  const [isLoadingSurveys, setIsLoadingSurveys] = useState(false);

  // Duplicate demand override flag
  const [allowDuplicate, setAllowDuplicate] = useState(false);

  // Survey metadata for Create New mode
  const [periodFrom, setPeriodFrom] = useState(new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10));
  const [periodTo, setPeriodTo] = useState(new Date().toISOString().slice(0, 10));
  const [reportNumber, setReportNumber] = useState(`PL1348PR${Math.floor(10 + Math.random() * 90)}`);
  const [documentNumber, setDocumentNumber] = useState('PLN-03-F04');
  const [revisionNumber, setRevisionNumber] = useState('R1');
  const [preparedBy, setPreparedBy] = useState('Site Engineer (Rahul Deshmukh)');
  const [verifiedBy, setVerifiedBy] = useState('QA/QC Head (Amit Kulkarni)');
  const [endorsedBy, setEndorsedBy] = useState('Project Director (Dr. S. Nair)');
  const [locationDetails, setLocationDetails] = useState('Tower A - 9th Floor Zone 2');
  const [observations, setObservations] = useState('Completed RCC column casting and shuttering verified with plumb-line & slump test compliance.');
  const [workDescription, setWorkDescription] = useState('Turnkey Discipline Scope Completion & Verification');
  const [taxPercentage, setTaxPercentage] = useState<number>(propTaxPercentage !== undefined ? propTaxPercentage : 5);
  const [taxName, setTaxName] = useState<string>(propTaxName || 'VAT');

  // Photos for Create New mode
  const [photos, setPhotos] = useState<Array<{ photo_name: string; file_path: string; caption: string }>>([
    {
      photo_name: 'Column Reinforcement & Shuttering',
      file_path: '/uploads/surveys/test_col_1.jpg',
      caption: 'Grid C4 column verticality verified with laser transit before concrete pour',
    },
    {
      photo_name: 'Concrete Pouring & Mechanical Vibration',
      file_path: '/uploads/surveys/test_col_2.jpg',
      caption: 'M35 grade concrete poured under continuous needle vibration inspection',
    },
  ]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Fetch unbilled completed tasks and existing surveys for this project
  useEffect(() => {
    if (isOpen && projectId) {
      setIsLoadingTasks(true);
      apiRequest<any[]>(`/demands/eligible-tasks/${projectId}`)
        .then((res) => {
          if (res.success && res.data && res.data.length > 0) {
            setEligibleTasks(res.data);
            setSelectedTaskIds(res.data.map((t: any) => t.task_id));
            const initialQty: { [id: number]: number } = {};
            res.data.forEach((t: any) => {
              initialQty[t.task_id] = Number(t.approved_quantity) || 1;
            });
            setTaskQuantities(initialQty);
          } else {
            setEligibleTasks([]);
            setCustomItems([
              {
                id: 1,
                item_name: 'RCC Column Shuttering & Reinforcement',
                description: 'High tensile steel reinforcement and ply shuttering on 9th Floor',
                unit: 'Sq.Mtr',
                approved_quantity: 450,
                approved_rate: 650,
                completion_date: new Date().toISOString().slice(0, 10),
              },
              {
                id: 2,
                item_name: 'M35 Grade Ready-Mix Concrete Casting',
                description: 'Machine pouring and compaction for 9th floor columns',
                unit: 'Cu.Mtr',
                approved_quantity: 85,
                approved_rate: 4200,
                completion_date: new Date().toISOString().slice(0, 10),
              },
            ]);
          }
        })
        .catch(() => { })
        .finally(() => setIsLoadingTasks(false));

      // Fetch existing site surveys for project
      setIsLoadingSurveys(true);
      apiRequest<any[]>(`/site-surveys?project_id=${projectId}`)
        .then((res) => {
          if (res.success && res.data && res.data.length > 0) {
            setExistingSurveys(res.data);
            setSelectedExistingSurveyId(String(res.data[0].survey_id));
            setSurveyMode('attach_existing');
          } else {
            setExistingSurveys([]);
            setSurveyMode('create_new');
          }
        })
        .catch(() => {
          setExistingSurveys([]);
          setSurveyMode('create_new');
        })
        .finally(() => setIsLoadingSurveys(false));

      // Dynamically fetch project quotation tax settings if not passed via props
      if (propTaxPercentage === undefined) {
        apiRequest<any>(`/projects/${projectId}`).then((res) => {
          if (res.success && res.data) {
            if (res.data.tax_percentage !== undefined && res.data.tax_percentage !== null) {
              setTaxPercentage(Number(res.data.tax_percentage));
            }
            if (res.data.tax_name || res.data.tax_type) {
              setTaxName(res.data.tax_name || res.data.tax_type);
            }
          }
        }).catch(() => {});
      }
    }
  }, [isOpen, projectId]);

  // Handle task selection toggle
  const toggleTask = (taskId: number) => {
    setSelectedTaskIds((prev) =>
      prev.includes(taskId) ? prev.filter((id) => id !== taskId) : [...prev, taskId]
    );
  };

  const updateQuantity = (taskId: number, qty: number) => {
    setTaskQuantities((prev) => ({
      ...prev,
      [taskId]: Math.max(0, qty),
    }));
  };

  // Add a new photo
  const handleAddPhoto = () => {
    setPhotos([
      ...photos,
      {
        photo_name: `Photo ${photos.length + 1}`,
        file_path: `/uploads/surveys/site_photo_${Date.now()}.jpg`,
        caption: 'Site work inspection photograph',
      },
    ]);
  };

  const handleRemovePhoto = (index: number) => {
    setPhotos(photos.filter((_, idx) => idx !== index));
  };

  // Calculate totals
  const selectedTaskItems = eligibleTasks
    .filter((t) => selectedTaskIds.includes(t.task_id))
    .map((t) => ({
      ...t,
      actual_quantity: taskQuantities[t.task_id] !== undefined ? taskQuantities[t.task_id] : Number(t.approved_quantity) || 1,
    }));

  const activeItems = eligibleTasks.length > 0 ? selectedTaskItems : customItems;

  const basicSubtotal = activeItems.reduce((acc, it) => {
    const qty = Number(it.actual_quantity || it.approved_quantity) || 1;
    const rate = Number(it.approved_rate) || 0;
    return acc + qty * rate;
  }, 0);

  const gstTax = Number(((basicSubtotal * taxPercentage) / 100).toFixed(2));
  const grandTotal = basicSubtotal + gstTax;

  const formatCurr = (v: number) =>
    `${currencySymbol} ${Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const selectedSurveyDetails = existingSurveys.find((s) => String(s.survey_id) === String(selectedExistingSurveyId));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (activeItems.length === 0) {
      showError('Please select at least one completed scope item for demand creation');
      return;
    }

    if (surveyMode === 'attach_existing' && !selectedExistingSurveyId) {
      showError('Please select an existing Site Survey report to attach');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload: any = {
        project_id: projectId,
        customer_id: customerId,
        quotation_id: quotationId,
        reporting_period_from: periodFrom,
        reporting_period_to: periodTo,
        work_description: workDescription,
        remarks: observations,
        tax_percentage: taxPercentage,
        tax_name: taxName,
        allow_duplicate: allowDuplicate,
        items: activeItems.map((it) => ({
          task_id: it.task_id || null,
          wbs_id: it.wbs_id || null,
          item_name: it.item_name || it.task_name,
          description: it.description || it.task_name,
          unit: it.unit || 'Lot',
          approved_quantity: it.actual_quantity || it.approved_quantity || 1,
          approved_rate: it.approved_rate || 0,
          completion_percentage: 100,
          completion_date: it.completion_date || new Date().toISOString().slice(0, 10),
        })),
      };

      if (surveyMode === 'attach_existing') {
        payload.existing_survey_id = Number(selectedExistingSurveyId);
      } else {
        payload.survey = {
          report_number: reportNumber,
          document_number: documentNumber,
          revision_number: revisionNumber,
          prepared_by_name: preparedBy,
          verified_by_name: verifiedBy,
          endorsed_by_name: endorsedBy,
          observations,
          location_details: locationDetails,
          photos,
        };
      }

      const res = await apiRequest<any>('/demands/survey-completion', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      if (res.success && res.data) {
        showSuccess(`Discipline Demand #${res.data.demand_number} created with Photographic Report!`);
        onSuccess(res.data);
        onClose();
      } else {
        showError(res.message || 'Failed to create demand with survey');
      }
    } catch (err: any) {
      showError(err.message || 'Error submitting demand and survey');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Customer Demand against Completed Work (with Site Survey Verification)" size="xl">
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>

        {/* Banner */}
        <div style={{ background: 'linear-gradient(135deg, rgba(79, 70, 229, 0.08) 0%, rgba(99, 102, 241, 0.04) 100%)', border: '1px solid rgba(99, 102, 241, 0.25)', borderRadius: '8px', padding: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div>
            <div style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '0.95rem' }}>
              {projectName}
            </div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
              Client: <strong>{customerName}</strong> | Quotation Ref: <strong>#{quotationId}</strong>
            </div>
          </div>
          <span style={{ fontSize: '0.75rem', color: '#4f46e5', fontWeight: 600, background: 'rgba(79, 70, 229, 0.1)', padding: '0.25rem 0.6rem', borderRadius: '6px' }}>
            Traceable Completed Work & Photographic Evidence
          </span>
        </div>

        {/* 1. Eligible Completed Work Items Section */}
        <div style={{ border: '1px solid var(--border-color)', borderRadius: '8px', overflow: 'hidden' }}>
          <div style={{ background: 'var(--bg-secondary)', padding: '0.65rem 0.85rem', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
            <span style={{ fontWeight: 700, fontSize: '0.85rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <CheckSquare size={16} color="#10b981" /> Completed Scope / Tasks (Enter Actual Completed Quantity)
            </span>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
              Rates derived from approved Quotation & Costing
            </span>
          </div>

          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
            <thead>
              <tr style={{ background: 'var(--bg-primary)', borderBottom: '1px solid var(--border-color)', color: 'var(--text-secondary)', textAlign: 'left' }}>
                <th style={{ padding: '0.5rem 0.75rem', width: '40px' }}></th>
                <th style={{ padding: '0.5rem 0.75rem', fontWeight: 600 }}>Completed Work / Scope Description</th>
                <th style={{ padding: '0.5rem 0.75rem', fontWeight: 600 }}>Completion Date</th>
                <th style={{ padding: '0.5rem 0.75rem', fontWeight: 600 }}>Unit</th>
                <th style={{ padding: '0.5rem 0.75rem', fontWeight: 600, width: '130px', textAlign: 'right' }}>Actual Completed Qty</th>
                <th style={{ padding: '0.5rem 0.75rem', fontWeight: 600, textAlign: 'right' }}>Approved Rate ({currencySymbol})</th>
                <th style={{ padding: '0.5rem 0.75rem', fontWeight: 600, textAlign: 'right' }}>Total Cost ({currencySymbol})</th>
              </tr>
            </thead>
            <tbody>
              {eligibleTasks.length > 0 ? (
                eligibleTasks.map((t) => {
                  const isChecked = selectedTaskIds.includes(t.task_id);
                  const currentQty = taskQuantities[t.task_id] !== undefined ? taskQuantities[t.task_id] : (Number(t.approved_quantity) || 1);
                  const amt = currentQty * (Number(t.approved_rate) || 0);
                  return (
                    <tr key={t.task_id} style={{ borderBottom: '1px solid var(--border-color)', background: isChecked ? 'rgba(79, 70, 229, 0.04)' : undefined }}>
                      <td style={{ padding: '0.5rem 0.75rem', textAlign: 'center' }}>
                        <input type="checkbox" checked={isChecked} onChange={() => toggleTask(t.task_id)} />
                      </td>
                      <td style={{ padding: '0.5rem 0.75rem' }}>
                        <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{t.task_name}</div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                          {t.wbs_name ? `WBS: ${t.wbs_name} · ` : ''}Discipline: {t.discipline_name || 'General'}
                        </div>
                      </td>
                      <td style={{ padding: '0.5rem 0.75rem', color: 'var(--text-secondary)' }}>
                        {t.completion_date || t.actual_end_date || 'Completed'}
                      </td>
                      <td style={{ padding: '0.5rem 0.75rem' }}>{t.unit || 'Lot'}</td>
                      <td style={{ padding: '0.5rem 0.75rem', textAlign: 'right' }}>
                        <input
                          type="number"
                          step="0.01"
                          min="0.01"
                          value={currentQty}
                          disabled={!isChecked}
                          onChange={(e) => updateQuantity(t.task_id, parseFloat(e.target.value) || 0)}
                          className="form-input"
                          style={{ width: '90px', padding: '0.25rem 0.45rem', fontSize: '0.8rem', textAlign: 'right', fontWeight: 600 }}
                        />
                      </td>
                      <td style={{ padding: '0.5rem 0.75rem', textAlign: 'right' }}>{formatCurr(t.approved_rate || 0)}</td>
                      <td style={{ padding: '0.5rem 0.75rem', textAlign: 'right', fontWeight: 700, color: 'var(--text-primary)' }}>{formatCurr(amt)}</td>
                    </tr>
                  );
                })
              ) : (
                customItems.map((it, idx) => {
                  const amt = it.approved_quantity * it.approved_rate;
                  return (
                    <tr key={it.id || idx} style={{ borderBottom: '1px solid var(--border-color)', background: 'rgba(79, 70, 229, 0.04)' }}>
                      <td style={{ padding: '0.5rem 0.75rem', textAlign: 'center' }}>
                        <input type="checkbox" checked={true} readOnly />
                      </td>
                      <td style={{ padding: '0.5rem 0.75rem' }}>
                        <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{it.item_name}</div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>{it.description}</div>
                      </td>
                      <td style={{ padding: '0.5rem 0.75rem', color: 'var(--text-secondary)' }}>{it.completion_date}</td>
                      <td style={{ padding: '0.5rem 0.75rem' }}>{it.unit}</td>
                      <td style={{ padding: '0.5rem 0.75rem', textAlign: 'right', fontWeight: 600 }}>{it.approved_quantity}</td>
                      <td style={{ padding: '0.5rem 0.75rem', textAlign: 'right' }}>{formatCurr(it.approved_rate)}</td>
                      <td style={{ padding: '0.5rem 0.75rem', textAlign: 'right', fontWeight: 700, color: 'var(--text-primary)' }}>{formatCurr(amt)}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>

          {/* Subtotals & GST Box */}
          <div style={{ padding: '0.75rem 1rem', background: 'var(--bg-secondary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--border-color)', flexWrap: 'wrap', gap: '0.75rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <input
                type="checkbox"
                id="allowDuplicateCheck"
                checked={allowDuplicate}
                onChange={(e) => setAllowDuplicate(e.target.checked)}
              />
              <label htmlFor="allowDuplicateCheck" style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                Authorized Duplicate Demand Override (if creating supplementary claim for completed task)
              </label>
            </div>

            <div style={{ width: '280px', display: 'flex', flexDirection: 'column', gap: '0.25rem', fontSize: '0.82rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                <span>Completed Work Subtotal:</span>
                <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{formatCurr(basicSubtotal)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                <span>Applicable {taxName} ({taxPercentage}%):</span>
                <span>{formatCurr(gstTax)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--border-color)', paddingTop: '0.35rem', fontWeight: 800, fontSize: '0.95rem', color: '#4f46e5' }}>
                <span>Total Demand Amount:</span>
                <span>{formatCurr(grandTotal)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* 2. Site Survey Linking Section (Attach Existing vs Create New) */}
        <div style={{ border: '1px solid var(--border-color)', borderRadius: '8px', padding: '1rem', background: 'var(--bg-primary)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem', flexWrap: 'wrap', gap: '0.5rem' }}>
            <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <Camera size={16} color="#6366f1" /> Linked Site Survey & Photographic Evidence
            </div>

            {/* Mode Toggle Buttons */}
            <div style={{ display: 'flex', background: 'var(--bg-secondary)', padding: '0.2rem', borderRadius: '6px', border: '1px solid var(--border-color)' }}>
              <button
                type="button"
                onClick={() => setSurveyMode('attach_existing')}
                style={{
                  padding: '0.25rem 0.65rem',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  borderRadius: '4px',
                  border: 'none',
                  cursor: 'pointer',
                  background: surveyMode === 'attach_existing' ? '#4f46e5' : 'transparent',
                  color: surveyMode === 'attach_existing' ? '#fff' : 'var(--text-secondary)',
                }}
              >
                <Link2 size={13} style={{ display: 'inline', marginRight: '4px', verticalAlign: '-2px' }} />
                Attach Existing Survey ({existingSurveys.length})
              </button>
              <button
                type="button"
                onClick={() => setSurveyMode('create_new')}
                style={{
                  padding: '0.25rem 0.65rem',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  borderRadius: '4px',
                  border: 'none',
                  cursor: 'pointer',
                  background: surveyMode === 'create_new' ? '#4f46e5' : 'transparent',
                  color: surveyMode === 'create_new' ? '#fff' : 'var(--text-secondary)',
                }}
              >
                <Plus size={13} style={{ display: 'inline', marginRight: '4px', verticalAlign: '-2px' }} />
                Create New Survey (PLN-03-F04)
              </button>
            </div>
          </div>

          {/* Mode A: Attach Existing Survey */}
          {surveyMode === 'attach_existing' ? (
            <div>
              {existingSurveys.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  <div>
                    <label style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', fontWeight: 600, display: 'block', marginBottom: '0.3rem' }}>
                      Select Verified Site Survey Report
                    </label>
                    <select
                      value={selectedExistingSurveyId}
                      onChange={(e) => setSelectedExistingSurveyId(e.target.value)}
                      className="form-input"
                      style={{ width: '100%', padding: '0.45rem', fontSize: '0.82rem' }}
                    >
                      {existingSurveys.map((s) => (
                        <option key={s.survey_id} value={s.survey_id}>
                          {s.survey_code} {s.report_number ? `(Report #${s.report_number})` : ''} · {new Date(s.survey_date).toLocaleDateString('en-IN')} · Inspector: {s.conducted_by_name || s.prepared_by_name || 'Staff'} · {s.photo_count || 0} Photos · Status: {(s.status || 'completed').toUpperCase()}
                        </option>
                      ))}
                    </select>
                  </div>

                  {selectedSurveyDetails && (
                    <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '6px', padding: '0.75rem', fontSize: '0.8rem', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.5rem' }}>
                      <div>
                        <span style={{ color: 'var(--text-secondary)' }}>Survey Reference:</span> <strong>{selectedSurveyDetails.survey_code}</strong>
                      </div>
                      <div>
                        <span style={{ color: 'var(--text-secondary)' }}>Report No:</span> <strong>{selectedSurveyDetails.report_number || 'PLN-03-F04'}</strong>
                      </div>
                      <div>
                        <span style={{ color: 'var(--text-secondary)' }}>Conducted Date:</span> <strong>{new Date(selectedSurveyDetails.survey_date).toLocaleDateString('en-IN')}</strong>
                      </div>
                      <div>
                        <span style={{ color: 'var(--text-secondary)' }}>Attached Photos:</span> <strong>{selectedSurveyDetails.photo_count || 0} inspection photos</strong>
                      </div>
                      <div>
                        <span style={{ color: 'var(--text-secondary)' }}>Signatory (Prepared):</span> {selectedSurveyDetails.prepared_by_name || selectedSurveyDetails.conducted_by_name || 'Site Engineer'}
                      </div>
                      <div>
                        <span style={{ color: 'var(--text-secondary)' }}>Signatory (Verified):</span> {selectedSurveyDetails.verified_by_name || 'QA/QC Lead'}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div style={{ textAlign: 'center', padding: '1.25rem', color: 'var(--text-secondary)', fontSize: '0.82rem' }}>
                  No existing site surveys found for this project.
                  <div style={{ marginTop: '0.5rem' }}>
                    <Button type="button" variant="primary" onClick={() => setSurveyMode('create_new')}>
                      + Create New Site Survey Report
                    </Button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* Mode B: Create New Survey using existing form fields */
            <div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem', marginBottom: '0.85rem' }}>
                <div>
                  <label style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', fontWeight: 600, display: 'block', marginBottom: '0.2rem' }}>Report Number</label>
                  <input type="text" value={reportNumber} onChange={(e) => setReportNumber(e.target.value)} required className="form-input" style={{ width: '100%', padding: '0.4rem', fontSize: '0.8rem' }} />
                </div>
                <div>
                  <label style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', fontWeight: 600, display: 'block', marginBottom: '0.2rem' }}>Doc. No / Rev</label>
                  <div style={{ display: 'flex', gap: '0.3rem' }}>
                    <input type="text" value={documentNumber} onChange={(e) => setDocumentNumber(e.target.value)} required className="form-input" style={{ width: '70%', padding: '0.4rem', fontSize: '0.8rem' }} />
                    <input type="text" value={revisionNumber} onChange={(e) => setRevisionNumber(e.target.value)} required className="form-input" style={{ width: '30%', padding: '0.4rem', fontSize: '0.8rem' }} />
                  </div>
                </div>
                <div>
                  <label style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', fontWeight: 600, display: 'block', marginBottom: '0.2rem' }}>Reporting Period (From - To)</label>
                  <div style={{ display: 'flex', gap: '0.3rem' }}>
                    <input type="date" value={periodFrom} onChange={(e) => setPeriodFrom(e.target.value)} required className="form-input" style={{ width: '50%', padding: '0.4rem', fontSize: '0.76rem' }} />
                    <input type="date" value={periodTo} onChange={(e) => setPeriodTo(e.target.value)} required className="form-input" style={{ width: '50%', padding: '0.4rem', fontSize: '0.76rem' }} />
                  </div>
                </div>
                <div>
                  <label style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', fontWeight: 600, display: 'block', marginBottom: '0.2rem' }}>Site Location / Work Area</label>
                  <input type="text" value={locationDetails} onChange={(e) => setLocationDetails(e.target.value)} required className="form-input" style={{ width: '100%', padding: '0.4rem', fontSize: '0.8rem' }} />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem', marginBottom: '0.85rem' }}>
                <div>
                  <label style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', fontWeight: 600, display: 'block', marginBottom: '0.2rem' }}>Prepared By</label>
                  <input type="text" value={preparedBy} onChange={(e) => setPreparedBy(e.target.value)} className="form-input" style={{ width: '100%', padding: '0.4rem', fontSize: '0.8rem' }} />
                </div>
                <div>
                  <label style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', fontWeight: 600, display: 'block', marginBottom: '0.2rem' }}>Verified By</label>
                  <input type="text" value={verifiedBy} onChange={(e) => setVerifiedBy(e.target.value)} className="form-input" style={{ width: '100%', padding: '0.4rem', fontSize: '0.8rem' }} />
                </div>
                <div>
                  <label style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', fontWeight: 600, display: 'block', marginBottom: '0.2rem' }}>Endorsed By</label>
                  <input type="text" value={endorsedBy} onChange={(e) => setEndorsedBy(e.target.value)} className="form-input" style={{ width: '100%', padding: '0.4rem', fontSize: '0.8rem' }} />
                </div>
              </div>

              <div>
                <label style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', fontWeight: 600, display: 'block', marginBottom: '0.2rem' }}>Survey Observations & Compliance Remarks</label>
                <textarea rows={2} value={observations} onChange={(e) => setObservations(e.target.value)} className="form-input" style={{ width: '100%', padding: '0.45rem', fontSize: '0.8rem' }} />
              </div>

              {/* Photographs Section */}
              <div style={{ marginTop: '0.85rem', borderTop: '1px solid var(--border-color)', paddingTop: '0.75rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                  <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <Image size={15} color="#4f46e5" /> Inspection Photographs ({photos.length} Attached)
                  </span>
                  <button type="button" onClick={handleAddPhoto} className="btn btn-outline" style={{ padding: '0.25rem 0.6rem', fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                    <Plus size={13} /> Add Photo Slot
                  </button>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.65rem' }}>
                  {photos.map((p, idx) => (
                    <div key={idx} style={{ border: '1px solid var(--border-color)', borderRadius: '6px', padding: '0.55rem', background: 'var(--bg-secondary)', position: 'relative' }}>
                      <button
                        type="button"
                        onClick={() => handleRemovePhoto(idx)}
                        style={{ position: 'absolute', top: '6px', right: '6px', background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer' }}
                        title="Remove photo"
                      >
                        <Trash2 size={13} />
                      </button>
                      <div style={{ fontWeight: 600, fontSize: '0.76rem', color: 'var(--text-primary)', marginBottom: '0.3rem' }}>
                        #{idx + 1}: {p.photo_name}
                      </div>
                      <input
                        type="text"
                        placeholder="Photo Caption / Verification Note"
                        value={p.caption}
                        onChange={(e) => {
                          const updated = [...photos];
                          updated[idx].caption = e.target.value;
                          setPhotos(updated);
                        }}
                        className="form-input"
                        style={{ width: '100%', padding: '0.3rem', fontSize: '0.74rem', marginBottom: '0.3rem' }}
                      />
                      <input
                        type="text"
                        placeholder="File Path or Image URL"
                        value={p.file_path}
                        onChange={(e) => {
                          const updated = [...photos];
                          updated[idx].file_path = e.target.value;
                          setPhotos(updated);
                        }}
                        className="form-input"
                        style={{ width: '100%', padding: '0.3rem', fontSize: '0.74rem' }}
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', borderTop: '1px solid var(--border-color)', paddingTop: '0.85rem' }}>
          <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={isSubmitting} style={{ background: '#4f46e5', minWidth: '200px' }}>
            {isSubmitting ? 'Creating Demand...' : `Create Demand (${formatCurr(grandTotal)})`}
          </Button>
        </div>
      </form>
    </Modal>
  );
};

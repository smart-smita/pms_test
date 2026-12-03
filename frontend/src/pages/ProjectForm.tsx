import React, { useState, useEffect, useMemo } from 'react';
import { Button } from '../components/common/Button';
import { FormPageLayout } from '../components/layout/FormPageLayout';
import { Badge } from '../components/common/Badge';
import { Modal } from '../components/common/Modal';
import { FormInput } from '../components/forms/FormInput';
import { FormSelect } from '../components/forms/FormSelect';
import { SearchableSelect, SearchableOption } from '../components/common/SearchableSelect';
import { MultiSelectDropdown } from '../components/common/MultiSelectDropdown';
import {
  ArrowLeft, MapPin, Plus, Trash2, Save, HardHat, Package, Truck, Layers,
  FileText, Paperclip, Upload, Eye, Download, Check, X, Sparkles,
  Calendar, CheckCircle2, AlertCircle, Building2, FolderKanban, DollarSign
} from 'lucide-react';
import { apiRequest, parseApiErrors } from '../services/api';
import { Project, Customer, ProjectType, EntityDocument } from '../types';
import { showSuccess, showError, showWarning } from '../utils/toast';
import { useConfirm } from '../context/ConfirmationContext';
import { ConfirmDeleteModal } from '../components/common/ConfirmDeleteModal';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { useModuleFilter } from '../context/ModuleFilterContext';
import { useWorkCategory } from '../context/WorkCategoryContext';
import { getModuleTerminology } from '../utils/moduleTerminology';

interface ProjectFormProps {
  projectId?: number;
  onBack?: () => void;
  isWorkspace?: boolean;
}

const getTodayStr = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

interface WbsLabourRow {
  id: string | number;
  labour_id?: number | null;
  labour_name: string;
  labour_type?: string;
  start_date?: string;
  end_date?: string;
  hours: number;
  rate: number;
  amount: number;
  notes?: string;
}

interface WbsMaterialRow {
  id: string | number;
  material_id?: number | null;
  material_name: string;
  unit: string;
  start_date?: string;
  end_date?: string;
  quantity: number;
  rate: number;
  amount: number;
  is_equipment?: boolean;
}

interface WbsContractorRow {
  id: string | number;
  contractor_name: string;
  work_description?: string;
  quantity: number;
  rate: number;
  amount: number;
}

interface ProjectWbsAllocation {
  id: string | number;
  wbs_id?: number | null;
  wbs_code?: string;
  wbs_name: string;
  wbs_type: 'labour' | 'material' | 'both' | 'discipline';
  unit: string;
  planned_quantity: number;
  rate: number;
  budget_amount: number;
  total_hours: number;
  planned_labour_cost: number;
  planned_material_cost: number;
  start_date: string;
  end_date: string;
  is_custom?: boolean; // clearly marks custom project-added WBS
  note?: string;
  labours?: WbsLabourRow[];
  materials?: WbsMaterialRow[];
  contractors?: WbsContractorRow[];
}

export const ProjectForm: React.FC<ProjectFormProps> = ({ projectId, onBack, isWorkspace }) => {
  const getFormattedDate = (d?: string) => {
    if (!d) return new Date().toISOString().split('T')[0];
    return d.split('T')[0].split(' ')[0];
  };

  const [isLoadingProject, setIsLoadingProject] = useState(!!projectId);
  const [project, setProject] = useState<Project | null>(null);

  // Active Tab: 'details' | 'wbs' | 'documents'
  const [activeTab, setActiveTab] = useState<'details' | 'wbs' | 'documents'>('details');

  const { moduleFilter } = useModuleFilter();
  const { clientModuleConfiguration } = useWorkCategory();

  // Core Form Fields
  const [selectedModules, setSelectedModules] = useState<('labour' | 'materials' | 'discipline')[]>(() => {
    if (clientModuleConfiguration === 'discipline_only') return ['discipline'];
    if (clientModuleConfiguration === 'materials_only') return ['materials'];
    if (clientModuleConfiguration === 'labour_only') return ['labour'];
    if (moduleFilter === 'discipline') return ['discipline'];
    if (moduleFilter === 'materials') return ['materials'];
    if (moduleFilter === 'labour') return ['labour'];
    return ['labour', 'materials'];
  });

  const hasLabour = selectedModules.includes('labour');
  const hasMaterials = selectedModules.includes('materials');
  const hasDiscipline = selectedModules.includes('discipline');
  const isDisciplineOnly = hasDiscipline && !hasLabour && !hasMaterials;
  const terminology = getModuleTerminology(isDisciplineOnly ? 'discipline' : (hasDiscipline ? 'discipline' : moduleFilter), selectedModules);
  const [projectCode, setProjectCode] = useState(`PRJ-${new Date().getFullYear()}-${Math.floor(10 + Math.random() * 90)}`);
  const [projectName, setProjectName] = useState('');
  const [customerManagementType, setCustomerManagementType] = useState<'single_customer' | 'multiple_customers'>('single_customer');
  const [customerId, setCustomerId] = useState('');
  const [sourceQuotationId, setSourceQuotationId] = useState('');
  const [quotationReference, setQuotationReference] = useState('');
  const [projectTypeId, setProjectTypeId] = useState('');
  const [companyLocationId, setCompanyLocationId] = useState('');
  const [companyLocations, setCompanyLocations] = useState<any[]>([]);
  const [projectManagerId, setProjectManagerId] = useState('');
  const [managersList, setManagersList] = useState<any[]>([]);
  const [currencyId, setCurrencyId] = useState('1');
  const [budgetAmount, setBudgetAmount] = useState<string>('0');
  const [startDate, setStartDate] = useState(getFormattedDate());
  const [endDate, setEndDate] = useState('');
  const [status, setStatus] = useState('active');
  const [projectAddress, setProjectAddress] = useState('');
  const [note, setNote] = useState('');

  // Master lists
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [quotations, setQuotations] = useState<any[]>([]);
  const [projectTypes, setProjectTypes] = useState<ProjectType[]>([]);
  const [currencies, setCurrencies] = useState<any[]>([]);
  const [wbsTemplates, setWbsTemplates] = useState<any[]>([]);
  const [selectedWbsTemplateIds, setSelectedWbsTemplateIds] = useState<number[]>([]);
  const [taxesList, setTaxesList] = useState<any[]>([]);
  const [selectedTaxIds, setSelectedTaxIds] = useState<number[]>([]);
  const [laboursList, setLaboursList] = useState<any[]>([]);
  const [materialsList, setMaterialsList] = useState<any[]>([]);
  const [equipmentList, setEquipmentList] = useState<any[]>([]);

  // Searchable Select Options for Workforce & Material
  const labourOptions: SearchableOption[] = useMemo(
    () => laboursList.map((l) => ({ value: String(l.labour_id), label: l.name, subLabel: l.labour_type })),
    [laboursList]
  );

  const materialOptions: SearchableOption[] = useMemo(() => {
    const matOpts = materialsList.map((m) => ({
      value: `mat_${m.material_id || m.id}`,
      label: m.material_name,
      subLabel: `Material (${m.material_code || m.category || 'General'}) - Rate: ₹${m.billing_rate || m.rate || 0}`,
    }));

    const eqOpts = equipmentList.map((eq) => ({
      value: `eq_${eq.equipment_id}`,
      label: `🚜 [Equipment Rent] ${eq.equipment_name} (${eq.equipment_code})`,
      subLabel: `Rental (${eq.rental_rate_unit || 'hour'}) - Rate: ₹${eq.rental_rate || eq.internal_hourly_rate || 0}`,
    }));

    return [...matOpts, ...eqOpts];
  }, [materialsList, equipmentList]);

  // WBS Allocations State
  const [wbsAllocations, setWbsAllocations] = useState<ProjectWbsAllocation[]>([]);
  const [isWbsModalOpen, setIsWbsModalOpen] = useState(false);
  const [editingWbsItem, setEditingWbsItem] = useState<ProjectWbsAllocation | null>(null);

  // Project Documents State
  const [documents, setDocuments] = useState<EntityDocument[]>([]);
  const [isLoadingDocs, setIsLoadingDocs] = useState(false);
  const [isDocUploadModalOpen, setIsDocUploadModalOpen] = useState(false);
  const [uploadDocName, setUploadDocName] = useState('');
  const [uploadDocType, setUploadDocType] = useState('291'); // Default to 291 (Other Document) which has no expiry
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [isUploadingDoc, setIsUploadingDoc] = useState(false);

  // Quick Customer Modal
  const [isCustomerModalOpen, setIsCustomerModalOpen] = useState(false);
  const [quickCustName, setQuickCustName] = useState('');
  const [quickCustContact, setQuickCustContact] = useState('');
  const [quickCustPhone, setQuickCustPhone] = useState('');
  const [quickCustEmail, setQuickCustEmail] = useState('');
  const [isSavingCustomer, setIsSavingCustomer] = useState(false);

  // Submit State
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Selected Currency Details
  const selectedCurrency = useMemo(() => {
    return currencies.find((c) => String(c.currency_id) === currencyId) || {
      currency_id: 1,
      currency_code: 'INR',
      symbol: '₹',
    };
  }, [currencies, currencyId]);

  // Displayed taxes filtered by project currency
  const displayedTaxes = useMemo(() => {
    const code = (selectedCurrency?.currency_code || 'INR').toUpperCase();
    const seen = new Set<string>();
    const uniqueTaxes = taxesList.filter((t) => {
      const key = `${(t.tax_name || '').trim().toLowerCase()}_${t.tax_percentage}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    const filtered = uniqueTaxes.filter((t) => {
      const tCountry = (t.country_code || '').toUpperCase();
      const tName = (t.tax_name || '').toUpperCase();
      const tType = (t.tax_type || '').toUpperCase();

      if (code === 'AED') {
        if (tCountry && tCountry !== 'AE') return false;
        if (tType.includes('GST') || tName.includes('GST') || tName.includes('CGST') || tName.includes('SGST') || tName.includes('IGST')) return false;
        return tCountry === 'AE' || tType === 'VAT' || tName.includes('VAT') || tName.includes('UAE');
      }
      if (code === 'INR') {
        if (tCountry && tCountry !== 'IN') return false;
        if (tType === 'VAT' && !tName.includes('GST')) return false;
        return tCountry === 'IN' || ['GST', 'CGST_SGST', 'IGST'].includes(tType) || tName.includes('GST');
      }
      if (code === 'SAR' || code === 'SA') {
        if (tCountry && tCountry !== 'SA') return false;
        if (tType.includes('GST')) return false;
        return tCountry === 'SA' || tName.includes('SAUDI');
      }
      if (code === 'GBP') {
        if (tCountry && tCountry !== 'GB') return false;
        if (tType.includes('GST')) return false;
        return tCountry === 'GB' || (tType === 'VAT' && (Number(t.tax_percentage) === 20 || Number(t.tax_percentage) === 5));
      }
      if (code === 'USD') {
        if (tCountry && tCountry !== 'US') return false;
        if (tType.includes('GST')) return false;
        return tCountry === 'US' || tType === 'SALES_TAX' || tName.includes('SALES');
      }
      if (code === 'EUR') {
        if (tType.includes('GST')) return false;
        return tType === 'VAT' || tName.includes('VAT');
      }
      return true;
    });

    return filtered.length > 0 ? filtered : uniqueTaxes;
  }, [taxesList, selectedCurrency]);

  // Selected Taxes
  const selectedTaxes = useMemo(() => {
    return taxesList.filter((t) => selectedTaxIds.includes(t.tax_id));
  }, [taxesList, selectedTaxIds]);

  // Overall Financial Breakdown matching Quotation
  const financialSummary = useMemo(() => {
    let totalLabourHours = 0;
    let totalLabourCost = 0;
    let totalMaterialCost = 0;
    let totalDisciplineBudget = 0;
    let totalDisciplineHours = 0;

    wbsAllocations.forEach((w) => {
      if (w.wbs_type === 'discipline' || isDisciplineOnly) {
        totalDisciplineBudget += Number(w.budget_amount || (Number(w.planned_quantity || 0) * Number(w.rate || 0)) || 0);
        totalDisciplineHours += Number(w.total_hours || 0);
      } else {
        totalLabourHours += Number(w.total_hours || 0);
        totalLabourCost += Number(w.planned_labour_cost || 0);
        totalMaterialCost += Number(w.planned_material_cost || 0);
      }
    });

    const subtotalDirectBudget = (isDisciplineOnly || (!hasLabour && !hasMaterials))
      ? totalDisciplineBudget
      : (totalLabourCost + totalMaterialCost + totalDisciplineBudget);
    let totalTaxAmount = 0;
    const taxesCalculated = selectedTaxes.map((tax) => {
      const taxPct = Number(tax.tax_percentage || 0);
      const taxAmt = (subtotalDirectBudget * taxPct) / 100;
      totalTaxAmount += taxAmt;
      return {
        ...tax,
        calculated_amount: taxAmt,
      };
    });

    const grandTotalBudget = subtotalDirectBudget + totalTaxAmount;

    return {
      totalLabourHours,
      totalLabourCost,
      totalMaterialCost,
      totalDisciplineBudget,
      totalDisciplineHours,
      subtotalDirectBudget,
      totalTaxAmount,
      taxesCalculated,
      grandTotalBudget,
    };
  }, [wbsAllocations, selectedTaxes, isDisciplineOnly, hasLabour, hasMaterials]);

  // Available WBS Templates for selected Project Type
  const availableWbsTemplates = useMemo(() => {
    if (!projectTypeId) return wbsTemplates;
    const ptId = Number(projectTypeId);
    return wbsTemplates.filter((t) => {
      if (t.project_type_ids && Array.isArray(t.project_type_ids)) {
        return t.project_type_ids.includes(ptId);
      }
      return true;
    });
  }, [wbsTemplates, projectTypeId]);

  // Load Masters & Project Data
  useEffect(() => {
    Promise.all([
      apiRequest<Customer[]>('/customers'),
      apiRequest<any[]>('/quotations'),
      apiRequest<ProjectType[]>('/masters/project-types'),
      apiRequest<any[]>('/masters/currencies?all=true'),
      apiRequest<any[]>('/wbs-templates'),
      apiRequest<any[]>('/masters/taxes'),
      apiRequest<any[]>('/labours'),
      apiRequest<any[]>('/materials/master'),
      apiRequest<any[]>('/equipment'),
      apiRequest<any[]>('/employees'),
      apiRequest<any[]>('/company-profile/locations?active=true'),
    ]).then(([cRes, qRes, ptRes, curRes, wtRes, taxRes, labRes, matRes, eqRes, empRes, locRes]) => {
      if (cRes.success && cRes.data) setCustomers(cRes.data);
      if (qRes.success && qRes.data) setQuotations(qRes.data);
      if (ptRes.success && ptRes.data) setProjectTypes(ptRes.data);
      if (curRes.success && curRes.data) setCurrencies(curRes.data);
      if (wtRes.success && wtRes.data) setWbsTemplates(wtRes.data);
      if (taxRes.success && taxRes.data) setTaxesList(taxRes.data);
      if (labRes.success && labRes.data) setLaboursList(labRes.data);
      if (matRes.success && matRes.data) setMaterialsList(matRes.data);
      if (eqRes.success && eqRes.data) setEquipmentList(eqRes.data);
      if (empRes.success && empRes.data) setManagersList(empRes.data);
      if (locRes.success && locRes.data) setCompanyLocations(locRes.data);
    });

    if (projectId) {
      setIsLoadingProject(true);
      // Fetch Project Details and WBS Allocations in parallel
      Promise.all([
        apiRequest<Project & any>(`/projects/${projectId}`),
        apiRequest<any[]>(`/projects/${projectId}/wbs`),
      ]).then(async ([pRes, wbsRes]) => {
        let sourceQuotDisciplines: any[] = [];
        if (pRes.success && pRes.data) {
          const p = pRes.data;
          setProject(p);
          setProjectCode(p.project_code || '');
          setProjectName(p.project_name || '');
          setCustomerManagementType(p.customer_management_type === 'multiple_customers' ? 'multiple_customers' : 'single_customer');
          setCustomerId(p.customer_id ? String(p.customer_id) : '');
          if (p.source_quotation_id) setSourceQuotationId(String(p.source_quotation_id));
          if (p.quotation_reference) setQuotationReference(p.quotation_reference);
          setProjectTypeId(p.project_type_id ? String(p.project_type_id) : '');
          setCompanyLocationId(p.company_location_id ? String(p.company_location_id) : '');
          if (p.project_manager_id) setProjectManagerId(String(p.project_manager_id));
          setCurrencyId(p.currency_id ? String(p.currency_id) : '1');
          setBudgetAmount(p.budget_amount ? String(p.budget_amount) : '0');
          setStatus(p.status || 'active');
          if (p.start_date) setStartDate(p.start_date.split('T')[0]);
          if (p.end_date) setEndDate(p.end_date.split('T')[0]);
          setProjectAddress(p.project_address || '');
          setNote(p.note || '');
          if (p.taxes && Array.isArray(p.taxes)) {
            setSelectedTaxIds(p.taxes.map((t: any) => t.tax_id));
          }
          if (p.modules && Array.isArray(p.modules) && p.modules.length > 0) {
            setSelectedModules(p.modules);
          } else if (p.module_types) {
            setSelectedModules(p.module_types.split(',') as any);
          }

          if (p.source_quotation_id) {
            try {
              const qRes = await apiRequest<any>(`/quotations/${p.source_quotation_id}`);
              if (qRes.success && qRes.data && Array.isArray(qRes.data.disciplines)) {
                sourceQuotDisciplines = qRes.data.disciplines;
              }
            } catch (_e) { }
          }
        }

        if (wbsRes.success && wbsRes.data) {
          setWbsAllocations(
            wbsRes.data.map((w, idx) => {
              let wLabours = Array.isArray(w.labours) ? w.labours : [];
              let wMaterials = Array.isArray(w.materials) ? w.materials : [];
              let wContractors = Array.isArray(w.contractors) ? w.contractors : [];
              if (wLabours.length === 0 && wMaterials.length === 0 && wContractors.length === 0 && w.note && typeof w.note === 'string' && w.note.trim().startsWith('{')) {
                try {
                  const parsed = JSON.parse(w.note);
                  if (Array.isArray(parsed.labours)) wLabours = parsed.labours;
                  if (Array.isArray(parsed.materials)) wMaterials = parsed.materials;
                  if (Array.isArray(parsed.contractors)) wContractors = parsed.contractors;
                } catch (_e) { }
              }

              // Fallback match from source quotation if labours & materials still empty
              if (wLabours.length === 0 && wMaterials.length === 0 && sourceQuotDisciplines.length > 0) {
                const matchedQd = sourceQuotDisciplines.find((qd: any) =>
                  qd.id === w.quotation_discipline_id ||
                  (qd.discipline_name && qd.discipline_name.trim().toLowerCase() === w.wbs_name?.trim().toLowerCase()) ||
                  (qd.wbs_name && qd.wbs_name.trim().toLowerCase() === w.wbs_name?.trim().toLowerCase())
                ) || (wbsRes.data && wbsRes.data.length === sourceQuotDisciplines.length ? sourceQuotDisciplines[idx] : null);

                if (matchedQd) {
                  if (Array.isArray(matchedQd.labours) && matchedQd.labours.length > 0) {
                    wLabours = matchedQd.labours.map((l: any, lIdx: number) => ({
                      id: l.id || `quo-lab-${idx}-${lIdx}`,
                      labour_id: l.labour_id || null,
                      labour_name: l.labour_name || l.role || 'General Labour',
                      labour_type: l.labour_type || 'Direct',
                      start_date: l.start_date ? String(l.start_date).split('T')[0] : (w.start_date ? String(w.start_date).split('T')[0] : ''),
                      end_date: l.end_date ? String(l.end_date).split('T')[0] : (w.end_date ? String(w.end_date).split('T')[0] : ''),
                      hours: Number(l.hours || 0),
                      rate: Number(l.rate || 0),
                      amount: Number(l.amount || (Number(l.hours || 0) * Number(l.rate || 0))),
                      notes: l.notes || '',
                    }));
                  }
                  if (Array.isArray(matchedQd.materials) && matchedQd.materials.length > 0) {
                    wMaterials = matchedQd.materials.map((m: any, mIdx: number) => ({
                      id: m.id || `quo-mat-${idx}-${mIdx}`,
                      material_id: m.material_id || undefined,
                      material_name: m.material_name || 'Material Item',
                      unit: m.unit || 'Nos',
                      start_date: m.start_date ? String(m.start_date).split('T')[0] : (w.start_date ? String(w.start_date).split('T')[0] : ''),
                      end_date: m.end_date ? String(m.end_date).split('T')[0] : (w.end_date ? String(w.end_date).split('T')[0] : ''),
                      quantity: Number(m.quantity || 0),
                      rate: Number(m.rate || 0),
                      amount: Number(m.amount || (Number(m.quantity || 0) * Number(m.rate || 0))),
                      is_equipment: !!(m.is_equipment || (m.notes && m.notes.toLowerCase().includes('equipment'))),
                    }));
                  }
                  if (Array.isArray(matchedQd.contractors) && matchedQd.contractors.length > 0) {
                    wContractors = matchedQd.contractors;
                  }
                }
              }

              return {
                id: w.id,
                wbs_id: w.wbs_id,
                wbs_code: w.wbs_code,
                wbs_name: w.wbs_name || 'WBS Task',
                wbs_type: w.wbs_type || 'both',
                unit: w.unit || 'hours',
                planned_quantity: Number(w.planned_quantity || 1),
                rate: Number(w.rate || 0),
                budget_amount: Number(w.budget_amount || ((Number(w.planned_labour_cost || 0) + Number(w.planned_material_cost || 0)))),
                total_hours: Number(w.total_hours || 0),
                planned_labour_cost: Number(w.planned_labour_cost || 0),
                planned_material_cost: Number(w.planned_material_cost || 0),
                start_date: w.start_date ? w.start_date.split('T')[0] : '',
                end_date: w.end_date ? w.end_date.split('T')[0] : '',
                is_custom: !w.wbs_template_id && !w.quotation_discipline_id,
                note: w.note || '',
                labours: wLabours,
                materials: wMaterials,
                contractors: wContractors,
              };
            })
          );
        }
        setIsLoadingProject(false);
      });

      // Fetch Project Documents
      fetchProjectDocuments();
    }
  }, [projectId]);

  const fetchProjectDocuments = async () => {
    if (!projectId) return;
    setIsLoadingDocs(true);
    const res = await apiRequest<EntityDocument[]>(`/documents?entity_type=project&entity_id=${projectId}`);
    if (res.success && res.data) setDocuments(res.data);
    setIsLoadingDocs(false);
  };

  // Pre-populate when user selects a Source Quotation (if creating new project manually from a quotation)
  const handleSelectQuotation = async (qId: string) => {
    setSourceQuotationId(qId);
    if (!qId) return;

    try {
      const res = await apiRequest<any>(`/quotations/${qId}`);
      if (res.success && res.data) {
        const q = res.data;
        if (q.customer_id) setCustomerId(String(q.customer_id));
        if (q.project_type_id) setProjectTypeId(String(q.project_type_id));
        if (q.currency_id) setCurrencyId(String(q.currency_id));
        if (!projectName) setProjectName(q.new_project_name || `${q.customer_name || 'Client'} Project`);
        if (q.total_amount) setBudgetAmount(String(q.total_amount));
        if (q.quotation_code) setQuotationReference(q.quotation_code);
        if (q.start_date) setStartDate(q.start_date.split('T')[0]);
        if (q.end_date) setEndDate(q.end_date.split('T')[0]);
        if (q.taxes && Array.isArray(q.taxes)) {
          setSelectedTaxIds(q.taxes.map((t: any) => t.tax_id));
        }

        // Automatically import quotation WBS allocations
        if (q.disciplines && q.disciplines.length > 0) {
          const isQuoDiscipline = q.quotation_type === 'discipline';
          if (isQuoDiscipline) {
            setSelectedModules(['discipline']);
          } else if (q.quotation_type === 'labour') {
            setSelectedModules(['labour']);
          } else if (q.quotation_type === 'materials') {
            setSelectedModules(['materials']);
          } else if (q.quotation_type === 'combined') {
            setSelectedModules(['labour', 'materials', 'discipline']);
          }

          const importedWbs: ProjectWbsAllocation[] = q.disciplines.map((d: any, idx: number) => {
            const hasLab = Array.isArray(d.labours) && d.labours.length > 0;
            const hasMat = Array.isArray(d.materials) && d.materials.length > 0;
            const isMat = d.wbs_type === 'material';
            const isBoth = d.wbs_type === 'both' || (hasLab && hasMat);
            const wbsType = isQuoDiscipline ? 'discipline' : (isBoth ? 'both' : isMat ? 'material' : 'labour');

            const wLabours: WbsLabourRow[] = isQuoDiscipline ? [] : (d.labours || []).map((l: any, lIdx: number) => ({
              id: l.id || `quo-lab-${idx}-${lIdx}-${Date.now()}`,
              labour_name: l.labour_name || l.role || 'General Labour',
              labour_type: l.labour_type || 'Direct',
              hours: Number(l.hours || 0),
              rate: Number(l.rate || 0),
              amount: Number(l.amount || (Number(l.hours || 0) * Number(l.rate || 0))),
              notes: l.notes || '',
            }));

            const wMaterials: WbsMaterialRow[] = isQuoDiscipline ? [] : (d.materials || []).map((m: any, mIdx: number) => ({
              id: m.id || `quo-mat-${idx}-${mIdx}-${Date.now()}`,
              material_id: m.material_id || undefined,
              material_name: m.material_name || 'Material Item',
              unit: m.unit || 'Nos',
              quantity: Number(m.quantity || 0),
              rate: Number(m.rate || 0),
              amount: Number(m.amount || (Number(m.quantity || 0) * Number(m.rate || 0))),
            }));

            const labSumCost = wLabours.reduce((sum, l) => sum + l.amount, 0);
            const matSumCost = wMaterials.reduce((sum, m) => sum + m.amount, 0);
            const labSumHrs = wLabours.reduce((sum, l) => sum + l.hours, 0);

            const plannedLabCost = isQuoDiscipline ? 0 : (wLabours.length > 0 ? labSumCost : (isMat ? 0 : Number(d.labour_cost || d.amount || 0)));
            const plannedMatCost = isQuoDiscipline ? 0 : (wMaterials.length > 0 ? matSumCost : (isMat ? Number(d.material_cost || d.amount || 0) : 0));
            const totalHrs = isQuoDiscipline ? 0 : (wLabours.length > 0 ? labSumHrs : (isMat ? 0 : Number(d.labour_hours || d.quantity || 0)));
            const taskBudget = isQuoDiscipline ? Number(d.amount || 0) : ((plannedLabCost + plannedMatCost > 0) ? (plannedLabCost + plannedMatCost) : Number(d.amount || 0));

            const qty = Number(d.quantity || 1);
            const rate = Number(d.rate || 0);

            return {
              id: `quo-wbs-${idx}-${Date.now()}`,
              wbs_id: d.wbs_id || d.discipline_id || null,
              wbs_code: d.wbs_code || `WBS-${idx + 1}`,
              wbs_name: d.discipline_name || `Task ${idx + 1}`,
              wbs_type: wbsType,
              unit: d.unit || (isQuoDiscipline ? 'L.S' : isMat ? 'Nos' : 'hours'),
              planned_quantity: qty,
              rate: rate,
              budget_amount: taskBudget,
              total_hours: totalHrs,
              planned_labour_cost: plannedLabCost,
              planned_material_cost: plannedMatCost,
              start_date: d.start_date ? d.start_date.split('T')[0] : q.start_date ? q.start_date.split('T')[0] : '',
              end_date: d.end_date ? d.end_date.split('T')[0] : q.end_date ? q.end_date.split('T')[0] : '',
              is_custom: false,
              labours: wLabours,
              materials: wMaterials,
            };
          });

          setWbsAllocations(importedWbs);
          showSuccess(`Imported ${importedWbs.length} ${isQuoDiscipline ? 'Discipline' : 'WBS'} items from Quotation ${q.quotation_code}`);
        }
      }
    } catch (err: any) {
      showError('Failed to import quotation: ' + err.message);
    }
  };

  // Quick Customer Creation
  const handleQuickCustomerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickCustName.trim()) {
      showError('Customer name is required');
      return;
    }

    setIsSavingCustomer(true);
    const res = await apiRequest<Customer>('/customers', {
      method: 'POST',
      body: JSON.stringify({
        customer_name: quickCustName.trim(),
        customer_code: `CUST-${Date.now().toString().slice(-4)}`,
        contact_person: quickCustContact,
        contact_number: quickCustPhone,
        email: quickCustEmail,
      }),
    });
    setIsSavingCustomer(false);

    if (res.success && res.data) {
      const newCust = res.data;
      showSuccess(`Customer "${newCust.customer_name}" created`);
      setCustomers((prev) => [newCust, ...prev]);
      setCustomerId(String(newCust.customer_id));
      setIsCustomerModalOpen(false);
      setQuickCustName('');
      setQuickCustContact('');
      setQuickCustPhone('');
      setQuickCustEmail('');
    } else {
      showError(res.message || 'Failed to create customer');
    }
  };

  // Multi-WBS Template Import into Project
  const handleToggleWbsTemplate = async (templateId: number) => {
    const isSelected = selectedWbsTemplateIds.includes(templateId);
    const newSelected = isSelected
      ? selectedWbsTemplateIds.filter((id) => id !== templateId)
      : [...selectedWbsTemplateIds, templateId];

    setSelectedWbsTemplateIds(newSelected);

    if (!isSelected) {
      try {
        const ptId = projectTypeId ? Number(projectTypeId) : 0;
        const endpoint = ptId
          ? `/wbs-templates/${templateId}/project-types/${ptId}/wbs`
          : `/wbs-templates/${templateId}`;

        const res = await apiRequest<any>(endpoint);
        if (res.success && res.data) {
          const tmpl = wbsTemplates.find((t) => t.id === templateId);
          const detailsList = Array.isArray(res.data) ? res.data : res.data.details || [];

          const newItems: ProjectWbsAllocation[] = detailsList.map((d: any, idx: number) => {
            const taskName = d.wbs_name || d.task_name || d.name || `Task ${idx + 1}`;
            const isMatOnly = d.wbs_type === 'material';
            const isLabOnly = d.wbs_type === 'labour';

            // Find matching standard labour if any, or default to skilled
            const stdLabour = laboursList.length > 0 ? laboursList[idx % laboursList.length] : null;
            const defaultLabourRate = stdLabour ? Number(stdLabour.standard_hourly_rate || 500) : 500;
            const defaultLabourHours = 8;
            const defaultLabourCost = defaultLabourHours * defaultLabourRate;

            // Find matching material if any
            const stdMat = materialsList.length > 0 ? materialsList[idx % materialsList.length] : null;
            const defaultMatQty = 10;
            const defaultMatRate = stdMat ? Number(stdMat.billing_rate || stdMat.rate || 100) : 100;
            const defaultMatCost = defaultMatQty * defaultMatRate;

            const defaultLabours: WbsLabourRow[] = (isMatOnly || isDisciplineOnly || !hasLabour) ? [] : [
              {
                id: `l_${Date.now()}_${idx}`,
                labour_id: stdLabour ? stdLabour.labour_id : null,
                labour_name: stdLabour ? stdLabour.name : 'Skilled Civil / Site Worker',
                labour_type: stdLabour ? (stdLabour.labour_type || 'Skilled') : 'Skilled',
                start_date: startDate || '',
                end_date: endDate || '',
                hours: defaultLabourHours,
                rate: defaultLabourRate,
                amount: defaultLabourCost,
              }
            ];

            const defaultMaterials: WbsMaterialRow[] = (isLabOnly || isDisciplineOnly || !hasMaterials) ? [] : [
              {
                id: `m_${Date.now()}_${idx}`,
                material_id: stdMat ? (stdMat.material_id || stdMat.id) : null,
                material_name: stdMat ? stdMat.material_name : 'Standard Construction Consumables & Materials',
                unit: stdMat?.unit || 'Nos',
                start_date: startDate || '',
                end_date: endDate || '',
                quantity: defaultMatQty,
                rate: defaultMatRate,
                amount: defaultMatCost,
                is_equipment: false,
              }
            ];

            const totalLabCost = defaultLabours.reduce((s, l) => s + l.amount, 0);
            const totalMatCost = defaultMaterials.reduce((s, m) => s + m.amount, 0);
            const totalHrs = defaultLabours.reduce((s, l) => s + l.hours, 0);

            return {
              id: `tmpl-${templateId}-${idx}-${Date.now()}`,
              wbs_id: d.wbs_id || null,
              wbs_code: d.wbs_code || `WBS-${idx + 1}`,
              wbs_name: taskName,
              wbs_type: isDisciplineOnly ? 'discipline' : (isMatOnly ? 'material' : (isLabOnly ? 'labour' : 'both')),
              unit: isDisciplineOnly ? 'L.S' : (isMatOnly ? 'Nos' : 'hours'),
              planned_quantity: isDisciplineOnly ? 1 : (isMatOnly ? defaultMatQty : totalHrs),
              rate: isDisciplineOnly ? 0 : (isMatOnly ? defaultMatRate : defaultLabourRate),
              budget_amount: totalLabCost + totalMatCost,
              total_hours: totalHrs,
              planned_labour_cost: totalLabCost,
              planned_material_cost: totalMatCost,
              start_date: startDate || '',
              end_date: endDate || '',
              is_custom: false,
              labours: defaultLabours,
              materials: defaultMaterials,
            };
          });

          setWbsAllocations((prev) => [...prev, ...newItems]);
          showSuccess(`Imported ${newItems.length} WBS tasks with workforce & costing from "${tmpl?.template_name || 'Template'}"`);
        }
      } catch (err: any) {
        showError('Could not import template: ' + err.message);
      }
    }
  };

  // Add Custom Project WBS
  const handleAddCustomWbs = () => {
    const isDisc = isDisciplineOnly || (!hasLabour && !hasMaterials && hasDiscipline);
    const newItem: ProjectWbsAllocation = {
      id: `custom-proj-wbs-${Date.now()}`,
      wbs_name: '',
      wbs_type: isDisc ? 'discipline' : (hasLabour && hasMaterials ? 'both' : (hasMaterials ? 'material' : 'labour')),
      unit: isDisc ? 'Sq.Ft' : (hasMaterials && !hasLabour ? 'Nos' : 'hours'),
      planned_quantity: isDisc ? 1 : (hasMaterials && !hasLabour ? 1 : 8),
      rate: 0,
      budget_amount: 0,
      total_hours: 0,
      planned_labour_cost: 0,
      planned_material_cost: 0,
      start_date: startDate || '',
      end_date: endDate || '',
      is_custom: true,
      labours: isDisc || !hasLabour ? [] : [
        {
          id: `l_${Date.now()}_1`,
          labour_name: '',
          labour_type: 'Skilled',
          start_date: startDate || '',
          end_date: endDate || '',
          hours: 0,
          rate: 0,
          amount: 0,
        }
      ],
      materials: isDisc || !hasMaterials ? [] : [
        {
          id: `m_${Date.now()}_1`,
          material_name: '',
          unit: 'Nos',
          start_date: startDate || '',
          end_date: endDate || '',
          quantity: 0,
          rate: 0,
          amount: 0,
          is_equipment: false,
        }
      ],
      contractors: [],
    };
    setWbsAllocations((prev) => [...prev, newItem]);
  };

  const handleRemoveWbs = (id: string | number) => {
    setWbsAllocations((prev) => prev.filter((w) => w.id !== id));
  };

  const handleUpdateWbs = (id: string | number, updates: Partial<ProjectWbsAllocation>) => {
    setWbsAllocations((prev) =>
      prev.map((w) => {
        if (w.id !== id) return w;
        const updated = { ...w, ...updates };

        if (updated.wbs_type === 'discipline' || isDisciplineOnly) {
          const qty = Number(updated.planned_quantity !== undefined ? updated.planned_quantity : w.planned_quantity || 0);
          const r = Number(updated.rate !== undefined ? updated.rate : w.rate || 0);
          if (updates.budget_amount !== undefined) {
            updated.budget_amount = Number(updates.budget_amount);
          } else {
            updated.budget_amount = qty * r;
          }
          updated.planned_labour_cost = 0;
          updated.planned_material_cost = 0;
          updated.total_hours = 0;
          return updated;
        }

        const lab = Number(updated.planned_labour_cost !== undefined ? updated.planned_labour_cost : 0);
        const mat = Number(updated.planned_material_cost !== undefined ? updated.planned_material_cost : 0);

        // Auto-calculate budget amount from labour + material costs
        if (updates.planned_labour_cost !== undefined || updates.planned_material_cost !== undefined) {
          updated.budget_amount = lab + mat;
        } else if (updates.planned_quantity !== undefined || updates.rate !== undefined) {
          const qty = Number(updated.planned_quantity || 0);
          const r = Number(updated.rate || 0);
          if (qty > 0 && r > 0 && lab === 0 && mat === 0) {
            updated.budget_amount = qty * r;
          } else {
            updated.budget_amount = lab + mat;
          }
        }

        return updated;
      })
    );
  };

  const handleAddLabourToWbs = (wbsId: string | number) => {
    setWbsAllocations((prev) =>
      prev.map((w) => {
        if (w.id !== wbsId) return w;
        const currentLabours = Array.isArray(w.labours) ? [...w.labours] : [];
        const newLabour: WbsLabourRow = {
          id: `l_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
          labour_id: null,
          labour_name: '',
          labour_type: 'Skilled',
          start_date: w.start_date || startDate || '',
          end_date: w.end_date || endDate || '',
          hours: 0,
          rate: 0,
          amount: 0,
        };
        const updatedLabours = [...currentLabours, newLabour];
        const sumLabCost = updatedLabours.reduce((sum, l) => sum + Number(l.amount || 0), 0) + (w.contractors || []).reduce((sum, c) => sum + Number(c.amount || 0), 0);
        const sumHrs = updatedLabours.reduce((sum, l) => sum + Number(l.hours || 0), 0);
        const matCost = Number(w.planned_material_cost || 0);

        return {
          ...w,
          labours: updatedLabours,
          planned_labour_cost: sumLabCost,
          total_hours: sumHrs,
          budget_amount: sumLabCost + matCost,
        };
      })
    );
  };

  const handleUpdateLabourItem = (wbsId: string | number, labId: string | number, updates: Partial<WbsLabourRow>) => {
    setWbsAllocations((prev) =>
      prev.map((w) => {
        if (w.id !== wbsId) return w;
        const currentLabours = Array.isArray(w.labours) ? [...w.labours] : [];
        const updatedLabours = currentLabours.map((l) => {
          if (l.id !== labId) return l;
          const u = { ...l, ...updates };
          const h = Number(u.hours !== undefined ? u.hours : l.hours || 0);
          const r = Number(u.rate !== undefined ? u.rate : l.rate || 0);
          u.amount = Math.round(h * r * 100) / 100;
          return u;
        });
        const sumLabCost = updatedLabours.reduce((sum, l) => sum + Number(l.amount || 0), 0) + (w.contractors || []).reduce((sum, c) => sum + Number(c.amount || 0), 0);
        const sumHrs = updatedLabours.reduce((sum, l) => sum + Number(l.hours || 0), 0);
        const matCost = Number(w.planned_material_cost || 0);

        return {
          ...w,
          labours: updatedLabours,
          planned_labour_cost: sumLabCost,
          total_hours: sumHrs,
          budget_amount: sumLabCost + matCost,
        };
      })
    );
  };

  const handleRemoveLabourFromWbs = (wbsId: string | number, labId: string | number) => {
    setWbsAllocations((prev) =>
      prev.map((w) => {
        if (w.id !== wbsId) return w;
        const currentLabours = Array.isArray(w.labours) ? [...w.labours] : [];
        const updatedLabours = currentLabours.filter((l) => l.id !== labId);
        const sumLabCost = updatedLabours.reduce((sum, l) => sum + Number(l.amount || 0), 0) + (w.contractors || []).reduce((sum, c) => sum + Number(c.amount || 0), 0);
        const sumHrs = updatedLabours.reduce((sum, l) => sum + Number(l.hours || 0), 0);
        const matCost = Number(w.planned_material_cost || 0);

        return {
          ...w,
          labours: updatedLabours,
          planned_labour_cost: sumLabCost,
          total_hours: sumHrs,
          budget_amount: sumLabCost + matCost,
        };
      })
    );
  };

  const handleAddMaterialToWbs = (wbsId: string | number) => {
    setWbsAllocations((prev) =>
      prev.map((w) => {
        if (w.id !== wbsId) return w;
        const currentMaterials = Array.isArray(w.materials) ? [...w.materials] : [];
        const newMaterial: WbsMaterialRow = {
          id: `mat_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
          material_id: null,
          material_name: '',
          unit: 'Nos',
          start_date: w.start_date || startDate || '',
          end_date: w.end_date || endDate || '',
          quantity: 0,
          rate: 0,
          amount: 0,
          is_equipment: false,
        };
        const updatedMaterials = [...currentMaterials, newMaterial];
        const sumMatCost = updatedMaterials.reduce((sum, m) => sum + Number(m.amount || 0), 0);
        const labCost = Number(w.planned_labour_cost || 0);

        return {
          ...w,
          materials: updatedMaterials,
          planned_material_cost: sumMatCost,
          budget_amount: labCost + sumMatCost,
        };
      })
    );
  };

  const handleAddEquipmentToWbs = (wbsId: string | number) => {
    setWbsAllocations((prev) =>
      prev.map((w) => {
        if (w.id !== wbsId) return w;
        const currentMaterials = Array.isArray(w.materials) ? [...w.materials] : [];
        const newMaterial: WbsMaterialRow = {
          id: `eq_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
          material_id: null,
          material_name: '',
          unit: 'Hours',
          start_date: w.start_date || startDate || '',
          end_date: w.end_date || endDate || '',
          quantity: 0,
          rate: 0,
          amount: 0,
          is_equipment: true,
        };
        const updatedMaterials = [...currentMaterials, newMaterial];
        const sumMatCost = updatedMaterials.reduce((sum, m) => sum + Number(m.amount || 0), 0);
        const labCost = Number(w.planned_labour_cost || 0);

        return {
          ...w,
          materials: updatedMaterials,
          planned_material_cost: sumMatCost,
          budget_amount: labCost + sumMatCost,
        };
      })
    );
  };

  const handleUpdateMaterialItem = (wbsId: string | number, matId: string | number, updates: Partial<WbsMaterialRow>) => {
    setWbsAllocations((prev) =>
      prev.map((w) => {
        if (w.id !== wbsId) return w;
        const currentMaterials = Array.isArray(w.materials) ? [...w.materials] : [];
        const updatedMaterials = currentMaterials.map((m) => {
          if (m.id !== matId) return m;
          const u = { ...m, ...updates };
          const q = Number(u.quantity !== undefined ? u.quantity : m.quantity || 0);
          const r = Number(u.rate !== undefined ? u.rate : m.rate || 0);
          u.amount = Math.round(q * r * 100) / 100;
          return u;
        });
        const sumMatCost = updatedMaterials.reduce((sum, m) => sum + Number(m.amount || 0), 0);
        const labCost = Number(w.planned_labour_cost || 0);

        return {
          ...w,
          materials: updatedMaterials,
          planned_material_cost: sumMatCost,
          budget_amount: labCost + sumMatCost,
        };
      })
    );
  };

  const handleRemoveMaterialFromWbs = (wbsId: string | number, matId: string | number) => {
    setWbsAllocations((prev) =>
      prev.map((w) => {
        if (w.id !== wbsId) return w;
        const currentMaterials = Array.isArray(w.materials) ? [...w.materials] : [];
        const updatedMaterials = currentMaterials.filter((m) => m.id !== matId);
        const sumMatCost = updatedMaterials.reduce((sum, m) => sum + Number(m.amount || 0), 0);
        const labCost = Number(w.planned_labour_cost || 0);

        return {
          ...w,
          materials: updatedMaterials,
          planned_material_cost: sumMatCost,
          budget_amount: labCost + sumMatCost,
        };
      })
    );
  };

  const handleAddContractorToWbs = (wbsId: string | number) => {
    setWbsAllocations((prev) =>
      prev.map((w) => {
        if (w.id !== wbsId) return w;
        const currentContractors = Array.isArray(w.contractors) ? [...w.contractors] : [];
        const newContractor: WbsContractorRow = {
          id: `c_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
          contractor_name: '',
          work_description: '',
          quantity: 1,
          rate: 0,
          amount: 0,
        };
        const updatedContractors = [...currentContractors, newContractor];
        const sumContCost = updatedContractors.reduce((sum, c) => sum + Number(c.amount || 0), 0);
        const labCost = (w.labours || []).reduce((sum, l) => sum + Number(l.amount || 0), 0) + sumContCost;
        const matCost = Number(w.planned_material_cost || 0);

        return {
          ...w,
          contractors: updatedContractors,
          planned_labour_cost: labCost,
          budget_amount: labCost + matCost,
        };
      })
    );
  };

  const handleUpdateContractorItem = (wbsId: string | number, contId: string | number, updates: Partial<WbsContractorRow>) => {
    setWbsAllocations((prev) =>
      prev.map((w) => {
        if (w.id !== wbsId) return w;
        const currentContractors = Array.isArray(w.contractors) ? [...w.contractors] : [];
        const updatedContractors = currentContractors.map((c) => {
          if (c.id !== contId) return c;
          const u = { ...c, ...updates };
          const q = Number(u.quantity !== undefined ? u.quantity : c.quantity || 0);
          const r = Number(u.rate !== undefined ? u.rate : c.rate || 0);
          u.amount = Math.round(q * r * 100) / 100;
          return u;
        });
        const sumContCost = updatedContractors.reduce((sum, c) => sum + Number(c.amount || 0), 0);
        const labCost = (w.labours || []).reduce((sum, l) => sum + Number(l.amount || 0), 0) + sumContCost;
        const matCost = Number(w.planned_material_cost || 0);

        return {
          ...w,
          contractors: updatedContractors,
          planned_labour_cost: labCost,
          budget_amount: labCost + matCost,
        };
      })
    );
  };

  const handleRemoveContractorFromWbs = (wbsId: string | number, contId: string | number) => {
    setWbsAllocations((prev) =>
      prev.map((w) => {
        if (w.id !== wbsId) return w;
        const currentContractors = Array.isArray(w.contractors) ? [...w.contractors] : [];
        const updatedContractors = currentContractors.filter((c) => c.id !== contId);
        const sumContCost = updatedContractors.reduce((sum, c) => sum + Number(c.amount || 0), 0);
        const labCost = (w.labours || []).reduce((sum, l) => sum + Number(l.amount || 0), 0) + sumContCost;
        const matCost = Number(w.planned_material_cost || 0);

        return {
          ...w,
          contractors: updatedContractors,
          planned_labour_cost: labCost,
          budget_amount: labCost + matCost,
        };
      })
    );
  };

  // Document Upload
  const handleUploadDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId) {
      showWarning('Please save the project first before uploading documents.');
      return;
    }
    if (!uploadDocName.trim() || !uploadFile) {
      showError('Document name and file are required');
      return;
    }

    setIsUploadingDoc(true);
    const reader = new FileReader();
    reader.onload = async () => {
      const base64 = reader.result as string;
      const res = await apiRequest<EntityDocument>('/documents', {
        method: 'POST',
        body: JSON.stringify({
          entity_type: 'project',
          entity_id: projectId,
          doc_type_id: Number(uploadDocType),
          document_name: uploadDocName.trim(),
          file_base64: base64,
          file_name: uploadFile.name,
        }),
      });

      setIsUploadingDoc(false);
      if (res.success) {
        showSuccess('Document uploaded successfully');
        setIsDocUploadModalOpen(false);
        setUploadDocName('');
        setUploadFile(null);
        fetchProjectDocuments();
      } else {
        showError(res.message || 'Upload failed');
      }
    };
    reader.readAsDataURL(uploadFile);
  };

  const { confirm } = useConfirm();

  const handleDeleteDocument = async (docId: number) => {
    const isConfirmed = await confirm({
      title: 'Delete Document',
      message: 'Are you sure you want to delete this document?',
      confirmText: 'Delete Document',
      type: 'danger',
    });
    if (!isConfirmed) return;
    const res = await apiRequest(`/documents/${docId}`, { method: 'DELETE' });
    if (res.success) {
      showSuccess('Document deleted');
      fetchProjectDocuments();
    } else {
      showError(res.message || 'Delete failed');
    }
  };

  // Main Submit (Create or Update Project)
  const handleSubmitProject = async (e?: React.FormEvent | React.MouseEvent) => {
    e?.preventDefault?.();
    if (!projectName.trim()) {
      showError('Project Name is required');
      return;
    }
    if (customerManagementType === 'single_customer' && !customerId) {
      showError('Customer is required for Single Customer projects');
      return;
    }
    if (startDate && endDate && new Date(startDate) > new Date(endDate)) {
      showError('Project End Date must be on or after Start Date');
      return;
    }

    // WBS Validations
    for (let i = 0; i < wbsAllocations.length; i++) {
      const w = wbsAllocations[i];
      if (!w.wbs_name || !w.wbs_name.trim()) {
        showError(`Please enter a valid name for WBS item #${i + 1}`);
        setActiveTab('wbs');
        return;
      }
      if (w.start_date && w.end_date && new Date(w.start_date) > new Date(w.end_date)) {
        showError(`WBS #${i + 1} (${w.wbs_name}): End date must be on or after start date`);
        setActiveTab('wbs');
        return;
      }
      if (
        Number(w.total_hours) < 0 ||
        Number(w.planned_labour_cost) < 0 ||
        Number(w.planned_material_cost) < 0 ||
        Number(w.budget_amount) < 0
      ) {
        showError(`WBS #${i + 1} (${w.wbs_name}): Hours, costs, and amounts cannot be negative`);
        setActiveTab('wbs');
        return;
      }
    }

    const today = getTodayStr();
    if (!projectId && startDate && startDate < today) {
      showError('Start Date cannot be a past date');
      return;
    }
    if (!projectId && endDate && endDate < today) {
      showError('End Date cannot be a past date');
      return;
    }
    if (startDate && endDate && endDate < startDate) {
      showError('End Date cannot be earlier than Start Date');
      return;
    }

    if (!selectedModules || selectedModules.length === 0) {
      showError('Please select at least one applicable module for this project (Labour, Materials, or Discipline)');
      return;
    }

    setIsSubmitting(true);
    const finalBudget = financialSummary.grandTotalBudget > 0 ? financialSummary.grandTotalBudget : (parseFloat(budgetAmount) || 0);

    const payload = {
      project_code: projectCode,
      project_name: projectName.trim(),
      customer_management_type: customerManagementType,
      customer_id: customerManagementType === 'multiple_customers' ? null : Number(customerId),
      source_quotation_id: sourceQuotationId ? Number(sourceQuotationId) : null,
      quotation_reference: quotationReference || null,
      project_type_id: projectTypeId ? Number(projectTypeId) : null,
      company_location_id: companyLocationId ? Number(companyLocationId) : null,
      project_manager_id: projectManagerId ? Number(projectManagerId) : null,
      currency_id: Number(currencyId || 1),
      budget_amount: finalBudget,
      status,
      modules: selectedModules,
      start_date: startDate || null,
      end_date: endDate || null,
      project_address: projectAddress || null,
      note: note || null,
      taxes: financialSummary.taxesCalculated.map((t) => ({
        tax_id: t.tax_id,
        tax_name: t.tax_name,
        tax_code: t.tax_code,
        tax_type: t.tax_type,
        tax_percentage: Number(t.tax_percentage || 0),
        taxable_amount: financialSummary.subtotalDirectBudget,
        tax_amount: t.calculated_amount,
      })),
      wbs_allocations: wbsAllocations.map((w) => {
        const numId = Number(w.id);
        const validId = (!isNaN(numId) && numId > 0 && numId < 1000000000000) ? numId : undefined;
        const labCost = hasLabour ? Number(w.planned_labour_cost || 0) : 0;
        const matCost = hasMaterials ? Number(w.planned_material_cost || 0) : 0;
        const taskBudget = Number(w.budget_amount) > 0 ? Number(w.budget_amount) : (labCost + matCost);

        const calculatedType = isDisciplineOnly
          ? 'discipline'
          : (hasLabour && hasMaterials ? (w.wbs_type || 'both') : hasLabour ? 'labour' : hasMaterials ? 'material' : 'discipline');

        return {
          id: validId,
          wbs_id: w.wbs_id ? Number(w.wbs_id) : null,
          wbs_code: w.wbs_code || null,
          wbs_name: w.wbs_name.trim(),
          wbs_type: calculatedType,
          unit: w.unit || (isDisciplineOnly ? 'L.S' : hasMaterials ? 'Nos' : 'hours'),
          planned_quantity: Number(w.planned_quantity || 1),
          rate: Number(w.rate || 0),
          budget_amount: taskBudget,
          total_hours: hasLabour ? Number(w.total_hours || 0) : 0,
          planned_labour_cost: labCost,
          planned_material_cost: matCost,
          start_date: w.start_date || null,
          end_date: w.end_date || null,
          is_custom: w.is_custom ? 1 : 0,
          labours: hasLabour ? (w.labours || []) : [],
          materials: hasMaterials ? (w.materials || []) : [],
          contractors: hasLabour ? (w.contractors || []) : [],
          note: w.note || null,
        };
      }),
    };

    try {
      let res;
      if (projectId) {
        res = await apiRequest(`/projects/${projectId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        res = await apiRequest('/projects', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }

      if (res.success) {
        showSuccess(`Project ${projectId ? 'updated' : 'created'} successfully!`);
        if (onBack) onBack();
      } else {
        showError(res.message || 'Failed to save project');
      }
    } catch (err: any) {
      showError(err.message || 'Network error occurred');
    } finally {
      setIsSubmitting(false);
    }
  };

  const customerOptions: SearchableOption[] = customers.map((c) => ({
    value: c.customer_id,
    label: c.customer_name,
    code: c.customer_code,
    subLabel: c.contact_number || c.email || '',
  }));

  if (isLoadingProject) {
    return (
      <div style={{ padding: '4rem', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.75rem' }}>
        <LoadingSpinner />
        <span style={{ color: 'var(--text-secondary)' }}>Loading project details...</span>
      </div>
    );
  }

  return (
    <FormPageLayout
      title={projectId ? `Project: ${projectName || projectCode}` : 'New Project'}
      subtitle="Manage project execution, WBS hierarchy, optional labour & materials, and project documents"
      onBack={onBack}
      onSave={handleSubmitProject}
      isSaving={isSubmitting}
      saveLabel="Save Project"
    >

      {/* Linked Quotation Banner */}
      {(sourceQuotationId || quotationReference) && (
        <div
          style={{
            background: 'rgba(16,185,129,0.1)',
            border: '1px solid rgba(16,185,129,0.3)',
            padding: '0.75rem 1.25rem',
            borderRadius: '8px',
            marginBottom: '1.25rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <Sparkles size={18} color="#10b981" />
            <span style={{ fontSize: '0.88rem', fontWeight: 600, color: '#10b981' }}>
              Linked to Approved Quotation {quotationReference ? `(${quotationReference})` : `(#${sourceQuotationId})`}
            </span>
          </div>
          <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
            Quotation details, WBS trees, and documents have been imported automatically.
          </span>
        </div>
      )}

      {/* Tabs */}
      <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.25rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.25rem' }}>
        {[
          { key: 'details', label: '1. Project Details', icon: FolderKanban },
          { key: 'wbs', label: `2. ${terminology.wbsAndTasksLabel} (${wbsAllocations.length})`, icon: Layers },
          { key: 'documents', label: `3. Project Documents (${documents.length})`, icon: Paperclip },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key as any)}
              style={{
                padding: '0.65rem 1.2rem',
                background: 'transparent',
                border: 'none',
                borderBottom: isActive ? '2px solid #6366f1' : '2px solid transparent',
                color: isActive ? '#6366f1' : 'var(--text-secondary)',
                fontWeight: 600,
                fontSize: '0.9rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '0.45rem',
              }}
            >
              <Icon size={16} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* ── TAB 1: PROJECT DETAILS ───────────────────────────────────────────── */}
      {activeTab === 'details' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <div className="glass-card" style={{ padding: '1.5rem' }}>
            <h3 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: '1.25rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <FolderKanban size={18} color="#6366f1" /> General Information
            </h3>

            {/* Applicable Work Modules Selector */}
            <div style={{ marginBottom: '1.25rem', padding: '1rem', background: 'var(--bg-secondary)', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                <label style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                  Applicable Work Modules <span style={{ color: 'var(--danger)' }}>*</span>
                </label>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                  Select which modules apply to this project. Lists, forms, and quotations strictly respect this configuration.
                </span>
              </div>
              <div style={{ display: 'flex', gap: '1.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
                {clientModuleConfiguration === 'discipline_only' ? (
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.88rem', fontWeight: 600, color: '#4f46e5' }}>
                    <input type="checkbox" checked={true} readOnly disabled />
                    <span>📐 Discipline (Turnkey Contracting Only)</span>
                  </label>
                ) : clientModuleConfiguration === 'labour_only' ? (
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.88rem', fontWeight: 600, color: '#d97706' }}>
                    <input type="checkbox" checked={true} readOnly disabled />
                    <span>👷 Labour (Workforce Management Only)</span>
                  </label>
                ) : clientModuleConfiguration === 'materials_only' ? (
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.88rem', fontWeight: 600, color: '#059669' }}>
                    <input type="checkbox" checked={true} readOnly disabled />
                    <span>📦 Materials (Supply Chain & Inventory Only)</span>
                  </label>
                ) : (
                  <>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.88rem', fontWeight: 600, color: selectedModules.includes('labour') ? '#d97706' : 'var(--text-secondary)' }}>
                      <input
                        type="checkbox"
                        checked={selectedModules.includes('labour')}
                        onChange={(e) => {
                          if (e.target.checked) setSelectedModules([...selectedModules, 'labour']);
                          else setSelectedModules(selectedModules.filter((m) => m !== 'labour'));
                        }}
                      />
                      <span>👷 Labour</span>
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.88rem', fontWeight: 600, color: selectedModules.includes('materials') ? '#059669' : 'var(--text-secondary)' }}>
                      <input
                        type="checkbox"
                        checked={selectedModules.includes('materials')}
                        onChange={(e) => {
                          if (e.target.checked) setSelectedModules([...selectedModules, 'materials']);
                          else setSelectedModules(selectedModules.filter((m) => m !== 'materials'));
                        }}
                      />
                      <span>📦 Materials</span>
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.88rem', fontWeight: 600, color: selectedModules.includes('discipline') ? '#4f46e5' : 'var(--text-secondary)' }}>
                      <input
                        type="checkbox"
                        checked={selectedModules.includes('discipline')}
                        onChange={(e) => {
                          if (e.target.checked) setSelectedModules([...selectedModules, 'discipline']);
                          else setSelectedModules(selectedModules.filter((m) => m !== 'discipline'));
                        }}
                      />
                      <span>📐 Discipline</span>
                    </label>
                  </>
                )}
              </div>
            </div>

            <div
              style={{
                background: 'var(--bg-secondary)',
                border: '1px solid var(--border-color)',
                borderRadius: '10px',
                padding: '0.85rem 1rem',
                marginBottom: '1.25rem',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
                <div>
                  <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                    Customer Management Type *
                  </div>
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginTop: '0.15rem' }}>
                    Choose whether this project bills a single client or manages multiple independent customer allocations, quotations, and milestones.
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => setCustomerManagementType('single_customer')}
                    style={{
                      padding: '0.5rem 0.9rem',
                      borderRadius: '8px',
                      fontSize: '0.82rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      border: customerManagementType === 'single_customer' ? '1.5px solid #4f46e5' : '1px solid var(--border-color)',
                      background: customerManagementType === 'single_customer' ? 'rgba(79, 70, 229, 0.14)' : 'var(--bg-card)',
                      color: customerManagementType === 'single_customer' ? '#818cf8' : 'var(--text-secondary)',
                    }}
                  >
                    Single Customer
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCustomerManagementType('multiple_customers');
                      setCustomerId('');
                    }}
                    style={{
                      padding: '0.5rem 0.9rem',
                      borderRadius: '8px',
                      fontSize: '0.82rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      border: customerManagementType === 'multiple_customers' ? '1.5px solid #4f46e5' : '1px solid var(--border-color)',
                      background: customerManagementType === 'multiple_customers' ? 'rgba(79, 70, 229, 0.14)' : 'var(--bg-card)',
                      color: customerManagementType === 'multiple_customers' ? '#818cf8' : 'var(--text-secondary)',
                    }}
                  >
                    Multiple Customers
                  </button>
                </div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1.25rem' }}>
              {/* Project Code */}
              <FormInput
                label="Project Code"
                type="text"
                value={projectCode}
                onChange={(e) => setProjectCode(e.target.value)}
                required
              />

              {/* Project Name */}
              <FormInput
                label="Project Name"
                type="text"
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                placeholder="e.g. Green Valley Residency or Commercial Campus"
                required
              />

              {/* Customer Searchable Select (Single Customer) OR Multi-Customer Info Box */}
              {customerManagementType === 'single_customer' ? (
                <SearchableSelect
                  label="Customer"
                  placeholder="Search customer..."
                  options={customerOptions}
                  value={customerId}
                  onChange={(val) => setCustomerId(String(val))}
                  onAddNew={() => setIsCustomerModalOpen(true)}
                  addNewLabel="+ Add New Customer"
                  required
                />
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                  <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                    Customer Allocation Mode
                  </label>
                  <div
                    style={{
                      padding: '0.6rem 0.85rem',
                      borderRadius: '8px',
                      border: '1px dashed rgba(99, 102, 241, 0.45)',
                      background: 'rgba(99, 102, 241, 0.08)',
                      color: 'var(--text-secondary)',
                      fontSize: '0.8rem',
                      lineHeight: 1.4,
                    }}
                  >
                    Customers, deliverable units/lots, individual quotations, and milestones are managed inside <strong>Project Workspace → Allocations & Customers</strong>.
                  </div>
                </div>
              )}

              {/* Project Type */}
              <FormSelect
                label="Project Type"
                value={projectTypeId}
                onChange={(e) => setProjectTypeId(e.target.value)}
                options={[
                  { value: '', label: 'Select Project Type...' },
                  ...projectTypes.map((pt) => ({
                    value: String(pt.type_id),
                    label: `${pt.type_name} (${pt.type_code})`,
                  })),
                ]}
                required
              />

              {/* Company Branch / Location */}
              <FormSelect
                label="Company Branch / Location (for Document Branding)"
                value={companyLocationId}
                onChange={(e) => setCompanyLocationId(e.target.value)}
                options={[
                  { value: '', label: 'Default Company Head Office' },
                  ...companyLocations.map((loc) => ({
                    value: String(loc.location_id),
                    label: `${loc.location_name} (${loc.location_code})${loc.is_default ? ' — Default' : ''}`,
                  })),
                ]}
              />

              {/* Assigned Project Manager */}
              <FormSelect
                label="Assign Project Manager"
                value={projectManagerId}
                onChange={(e) => setProjectManagerId(e.target.value)}
                options={[
                  { value: '', label: 'Select Project Manager (Optional)...' },
                  ...managersList.map((m) => ({
                    value: String(m.employee_id),
                    label: `${m.name || `${m.first_name || ''} ${m.last_name || ''}`.trim()} (${m.employee_code}) - ${m.role_name || 'Staff'}`,
                  })),
                ]}
              />

              {/* Currency */}
              <FormSelect
                label="Currency"
                value={currencyId}
                onChange={(e) => setCurrencyId(e.target.value)}
                options={currencies.map((c) => ({
                  value: String(c.currency_id),
                  label: `${c.currency_code} (${c.symbol}) — ${c.currency_name}`,
                }))}
                required
              />

              {/* Budget Amount */}
              <FormInput
                label={`Budget / Contract Value (${selectedCurrency.symbol})`}
                type="number"
                step="0.01"
                value={budgetAmount}
                onChange={(e) => setBudgetAmount(e.target.value)}
              />

              {/* Start & End Dates */}
              <FormInput
                label="Start Date"
                type="date"
                value={startDate}
                min={projectId ? undefined : getTodayStr()}
                onChange={(e) => {
                  const val = e.target.value;
                  const today = getTodayStr();
                  if (!projectId && val && val < today) {
                    showWarning('Start Date cannot be a past date');
                    return;
                  }
                  setStartDate(val);
                  if (endDate && endDate < val) {
                    setEndDate(val);
                  }
                }}
                required
              />

              <FormInput
                label="Target End Date"
                type="date"
                value={endDate}
                min={startDate || (projectId ? undefined : getTodayStr())}
                onChange={(e) => {
                  const val = e.target.value;
                  const today = getTodayStr();
                  if (!projectId && val && val < today) {
                    showWarning('End Date cannot be a past date');
                    return;
                  }
                  if (startDate && val && val < startDate) {
                    showWarning('End Date cannot be earlier than Start Date');
                    return;
                  }
                  setEndDate(val);
                }}
              />

              {/* Status */}
              <FormSelect
                label="Status"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                options={[
                  { value: 'active', label: 'Active / In Progress' },
                  { value: 'draft', label: 'Draft' },
                  { value: 'completed', label: 'Completed' },
                  { value: 'on_hold', label: 'On Hold' },
                  { value: 'cancelled', label: 'Cancelled' },
                ]}
                required
              />

              {/* Source Quotation Dropdown (optional) */}
              {!projectId && (
                <div>
                  <FormSelect
                    label="Import from Quotation (Optional)"
                    value={sourceQuotationId}
                    onChange={(e) => handleSelectQuotation(e.target.value)}
                    options={[
                      { value: '', label: 'None (Start from scratch)' },
                      ...quotations.map((q) => ({
                        value: String(q.quotation_id),
                        label: `${q.quotation_code} — ${q.customer_name || 'Client'} (${q.status})`,
                      })),
                    ]}
                  />
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                    Selecting an approved quotation imports all WBS trees and pricing.
                  </span>
                </div>
              )}
            </div>

            {/* Address & Notes */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.25rem', marginTop: '1.25rem' }}>
              <FormInput
                label="Site Address / Location"
                type="text"
                value={projectAddress}
                onChange={(e) => setProjectAddress(e.target.value)}
                placeholder="e.g. Palm Jumeirah Villa 42, Dubai"
              />

              <FormInput
                label="Project Notes / Scope"
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Key project milestones or client instructions..."
              />
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 2: WBS & TASKS ──────────────────────────────────────────────── */}
      {activeTab === 'wbs' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <div className="glass-card" style={{ padding: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.75rem' }}>
              <div>
                <h3 style={{ fontSize: '1rem', fontWeight: 700, margin: 0, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Layers size={18} color={(isDisciplineOnly || (!hasLabour && !hasMaterials && hasDiscipline)) ? '#4f46e5' : '#a855f7'} /> {(isDisciplineOnly || (!hasLabour && !hasMaterials && hasDiscipline)) ? 'Project Disciplines & Turnkey Scope' : 'Discipline'}
                </h3>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: '0.2rem 0 0 0' }}>
                  {(isDisciplineOnly || (!hasLabour && !hasMaterials && hasDiscipline))
                    ? 'Define turnkey discipline scopes, units, planned quantities, unit rates, planned hours, and budget milestones without labour/materials mixing.'
                    : 'Single combined WBS tree imported from quotation or template. Add extra project-specific tasks anytime.'}
                </p>
              </div>

              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <Button type="button" variant="secondary" onClick={handleAddCustomWbs}>
                  <Sparkles size={14} /> + {terminology.addWbsLabel}
                </Button>
              </div>
            </div>

            {/* Financial Summary & Tax Calculation Box */}
            <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '1.25rem', marginBottom: '1.25rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.75rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <DollarSign size={18} color="#10b981" />
                  <span style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-primary)' }}>
                    Project Budget & Tax Calculation ({selectedCurrency.currency_code} - {selectedCurrency.symbol})
                  </span>
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  Total {wbsAllocations.length} {terminology.wbsLabelPlural}
                </div>
              </div>

              {/* Stat Cards */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.85rem', marginBottom: '1.1rem' }}>
                {hasLabour && (
                  <div style={{ background: 'var(--bg-card)', padding: '0.75rem 1rem', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Planned Labour Hours</div>
                    <div style={{ fontSize: '1.05rem', fontWeight: 700, color: '#3b82f6', marginTop: '0.2rem' }}>
                      {financialSummary.totalLabourHours.toFixed(1)} hrs
                    </div>
                  </div>
                )}

                {hasLabour && (
                  <div style={{ background: 'var(--bg-card)', padding: '0.75rem 1rem', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Planned Labour Cost</div>
                    <div style={{ fontSize: '1.05rem', fontWeight: 700, color: '#6366f1', marginTop: '0.2rem' }}>
                      {selectedCurrency.symbol} {financialSummary.totalLabourCost.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                  </div>
                )}

                {hasMaterials && (
                  <div style={{ background: 'var(--bg-card)', padding: '0.75rem 1rem', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Planned Material Cost</div>
                    <div style={{ fontSize: '1.05rem', fontWeight: 700, color: '#f59e0b', marginTop: '0.2rem' }}>
                      {selectedCurrency.symbol} {financialSummary.totalMaterialCost.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                  </div>
                )}

                {(isDisciplineOnly || hasDiscipline) && (
                  <>
                    <div style={{ background: 'var(--bg-card)', padding: '0.75rem 1rem', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Discipline Planned Hours</div>
                      <div style={{ fontSize: '1.05rem', fontWeight: 700, color: '#3b82f6', marginTop: '0.2rem' }}>
                        {financialSummary.totalDisciplineHours.toFixed(1)} hrs
                      </div>
                    </div>
                    <div style={{ background: 'var(--bg-card)', padding: '0.75rem 1rem', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Total Disciplines</div>
                      <div style={{ fontSize: '1.05rem', fontWeight: 700, color: '#4f46e5', marginTop: '0.2rem' }}>
                        {wbsAllocations.length} Items
                      </div>
                    </div>
                  </>
                )}

                <div style={{ background: 'var(--bg-card)', padding: '0.75rem 1rem', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Direct Budget Subtotal</div>
                  <div style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '0.2rem' }}>
                    {selectedCurrency.symbol} {financialSummary.subtotalDirectBudget.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                </div>
              </div>

              {/* Tax Selection & Grand Total */}
              <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', flex: 1, minWidth: '280px', maxWidth: '600px' }}>
                  <MultiSelectDropdown
                    label={`Applicable Taxes (${selectedCurrency.currency_code})`}
                    placeholder={`Select ${selectedCurrency.currency_code} Taxes...`}
                    options={displayedTaxes.map((tax) => ({
                      value: tax.tax_id,
                      label: `${tax.tax_name} (${tax.tax_percentage}%)`,
                    }))}
                    selectedValues={selectedTaxIds}
                    onChange={(vals) => setSelectedTaxIds(vals.map(Number))}
                  />
                  {financialSummary.taxesCalculated.length > 0 && (
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.35rem', background: 'var(--bg-secondary)', padding: '0.4rem 0.65rem', borderRadius: '6px', border: '1px solid var(--border-color)' }}>
                      <strong style={{ color: 'var(--text-secondary)' }}>Calculated Tax Breakdown: </strong>
                      {financialSummary.taxesCalculated.map(t => `${t.tax_name} (${t.tax_percentage}%): ${selectedCurrency.symbol}${t.calculated_amount.toFixed(2)}`).join(' + ')} = <span style={{ color: '#10b981', fontWeight: 600 }}>{selectedCurrency.symbol}{financialSummary.totalTaxAmount.toFixed(2)}</span>
                    </div>
                  )}
                </div>

                <div style={{ textAlign: 'right', minWidth: '180px', paddingTop: '0.5rem' }}>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Grand Total Project Budget</div>
                  <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#10b981' }}>
                    {selectedCurrency.symbol} {financialSummary.grandTotalBudget.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                </div>
              </div>
            </div>

            {/* Available WBS Templates */}
            {availableWbsTemplates.length > 0 && (
              <div style={{ background: 'var(--border-color)', padding: '0.75rem 1rem', borderRadius: '8px', border: '1px solid var(--border-color)', marginBottom: '1.25rem' }}>
                <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.5rem' }}>
                  Import WBS from Master Templates:
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                  {availableWbsTemplates.map((t) => {
                    const isSelected = selectedWbsTemplateIds.includes(t.id);
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => handleToggleWbsTemplate(t.id)}
                        style={{
                          padding: '0.4rem 0.75rem',
                          borderRadius: '20px',
                          border: isSelected ? '1px solid #a855f7' : '1px solid var(--border-color)',
                          background: isSelected ? 'rgba(168,85,247,0.15)' : 'transparent',
                          color: isSelected ? '#d8b4fe' : 'var(--text-secondary)',
                          fontSize: '0.82rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.35rem',
                        }}
                      >
                        {isSelected && <Check size={13} color="#a855f7" />}
                        {t.template_name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* WBS Allocations List */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {wbsAllocations.map((wbs, idx) => {
                const isDateInvalid = wbs.start_date && wbs.end_date && new Date(wbs.start_date) > new Date(wbs.end_date);
                const isNameInvalid = !wbs.wbs_name || !wbs.wbs_name.trim();

                const labourCount = (wbs.labours || []).length;
                const matCount = (wbs.materials || []).filter(m => !m.is_equipment && !m.material_name?.toLowerCase().includes('equipment')).length;
                const eqCount = (wbs.materials || []).filter(m => m.is_equipment || m.material_name?.toLowerCase().includes('equipment')).length;
                const contCount = (wbs.contractors || []).length;

                return (
                  <div
                    key={wbs.id}
                    style={{
                      padding: '1.25rem',
                      borderRadius: '10px',
                      background: 'var(--border-color)',
                      border: isDateInvalid || isNameInvalid
                        ? '1px solid #ef4444'
                        : (wbs.is_custom ? '1px solid rgba(168,85,247,0.5)' : '1px solid var(--border-color)'),
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '1rem',
                      boxShadow: '0 2px 10px rgba(0,0,0,0.06)',
                    }}
                  >
                    {/* Header Row: Task Name, Status Badges & Delete Button */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flex: 1, minWidth: '280px', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '0.9rem', fontWeight: 700, color: '#a855f7' }}>#{idx + 1}</span>
                        <input
                          type="text"
                          value={wbs.wbs_name}
                          onChange={(e) => handleUpdateWbs(wbs.id, { wbs_name: e.target.value })}
                          placeholder="WBS Task Name *"
                          style={{
                            flex: 1,
                            minWidth: '200px',
                            padding: '0.5rem 0.75rem',
                            borderRadius: '6px',
                            border: isNameInvalid ? '1px solid #ef4444' : '1px solid var(--border-color)',
                            background: 'var(--bg-input)',
                            color: 'var(--text-primary)',
                            fontWeight: 600,
                            fontSize: '0.95rem',
                          }}
                          required
                        />

                        {/* Breakdown Badges */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                          {wbs.is_custom && <Badge variant="warning">✨ Extra Project WBS</Badge>}
                          {hasLabour && (
                            <span style={{ fontSize: '0.72rem', fontWeight: 600, padding: '0.2rem 0.5rem', borderRadius: '4px', background: 'rgba(245, 158, 11, 0.15)', color: '#f59e0b', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                              👷 Labour ({labourCount})
                            </span>
                          )}
                          {hasMaterials && (
                            <span style={{ fontSize: '0.72rem', fontWeight: 600, padding: '0.2rem 0.5rem', borderRadius: '4px', background: 'rgba(6, 182, 212, 0.15)', color: '#06b6d4', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                              📦 Material ({matCount})
                            </span>
                          )}
                          {eqCount > 0 && (
                            <span style={{ fontSize: '0.72rem', fontWeight: 600, padding: '0.2rem 0.5rem', borderRadius: '4px', background: 'rgba(245, 158, 11, 0.2)', color: '#b45309', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                              🚜 Equipment ({eqCount})
                            </span>
                          )}
                          {contCount > 0 && (
                            <span style={{ fontSize: '0.72rem', fontWeight: 600, padding: '0.2rem 0.5rem', borderRadius: '4px', background: 'rgba(139, 92, 246, 0.15)', color: '#8b5cf6', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                              🤝 Contractor ({contCount})
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Controls: Type, Dates, Remove */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                        {hasLabour && hasMaterials ? (
                          <select
                            className="form-select"
                            value={wbs.wbs_type || 'both'}
                            onChange={(e) => handleUpdateWbs(wbs.id, { wbs_type: e.target.value as any })}
                            style={{ padding: '0.4rem 0.65rem', fontSize: '0.8rem', borderRadius: '4px' }}
                          >
                            <option value="both">Labour & Material (Both)</option>
                            <option value="labour">Labour Only</option>
                            <option value="material">Material Only</option>
                          </select>
                        ) : isDisciplineOnly ? (
                          <span style={{ fontSize: '0.75rem', fontWeight: 600, padding: '0.3rem 0.6rem', borderRadius: '4px', background: '#e0e7ff', color: '#3730a3' }}>
                            📐 Discipline Scope
                          </span>
                        ) : null}

                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                          <input
                            type="date"
                            value={wbs.start_date}
                            onChange={(e) => handleUpdateWbs(wbs.id, { start_date: e.target.value })}
                            title="Start Date"
                            style={{ padding: '0.4rem', borderRadius: '4px', border: isDateInvalid ? '1px solid #ef4444' : '1px solid var(--border-color)', background: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.8rem' }}
                          />
                          <span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>to</span>
                          <input
                            type="date"
                            value={wbs.end_date}
                            onChange={(e) => handleUpdateWbs(wbs.id, { end_date: e.target.value })}
                            title="End Date"
                            style={{ padding: '0.4rem', borderRadius: '4px', border: isDateInvalid ? '1px solid #ef4444' : '1px solid var(--border-color)', background: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.8rem' }}
                          />
                        </div>

                        <Button
                          type="button"
                          variant="secondary"
                          onClick={() => handleRemoveWbs(wbs.id)}
                          style={{ padding: '0.4rem 0.55rem', color: '#ef4444', borderColor: 'rgba(239, 68, 68, 0.3)' }}
                          title="Remove Task"
                        >
                          <Trash2 size={14} />
                        </Button>
                      </div>
                    </div>

                    {isDateInvalid && (
                      <div style={{ fontSize: '0.75rem', color: '#ef4444', marginTop: '-0.3rem' }}>
                        * End Date must be greater than or equal to Start Date.
                      </div>
                    )}

                    {/* Planned Quantities & Costs Summary Row */}
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: (isDisciplineOnly || wbs.wbs_type === 'discipline')
                          ? 'repeat(auto-fit, minmax(130px, 1fr))'
                          : 'repeat(auto-fit, minmax(140px, 1fr))',
                        gap: '0.75rem',
                        background: 'rgba(0,0,0,0.15)',
                        padding: '0.75rem 1rem',
                        borderRadius: '6px',
                        alignItems: 'center',
                      }}
                    >
                      {(isDisciplineOnly || wbs.wbs_type === 'discipline') ? (
                        <>
                          <div>
                            <label style={{ fontSize: '0.73rem', color: 'var(--text-secondary)' }}>Quantity</label>
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={wbs.planned_quantity ?? 1}
                              onChange={(e) => {
                                const q = Math.max(0, parseFloat(e.target.value) || 0);
                                const r = Number(wbs.rate || 0);
                                handleUpdateWbs(wbs.id, {
                                  planned_quantity: q,
                                  budget_amount: r > 0 ? Math.round(q * r * 100) / 100 : wbs.budget_amount,
                                });
                              }}
                              style={{ width: '100%', padding: '0.35rem', borderRadius: '4px', border: '1px solid var(--border-color)', background: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.82rem' }}
                            />
                          </div>

                          <div>
                            <label style={{ fontSize: '0.73rem', color: 'var(--text-secondary)' }}>Unit</label>
                            <input
                              type="text"
                              value={wbs.unit || 'L.S'}
                              onChange={(e) => handleUpdateWbs(wbs.id, { unit: e.target.value })}
                              placeholder="L.S / Sq.Ft / Nos"
                              style={{ width: '100%', padding: '0.35rem', borderRadius: '4px', border: '1px solid var(--border-color)', background: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.82rem' }}
                            />
                          </div>

                          <div>
                            <label style={{ fontSize: '0.73rem', color: 'var(--text-secondary)' }}>Rate ({selectedCurrency.symbol})</label>
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={wbs.rate ?? ''}
                              onChange={(e) => {
                                const r = Math.max(0, parseFloat(e.target.value) || 0);
                                const q = Number(wbs.planned_quantity || 1);
                                handleUpdateWbs(wbs.id, {
                                  rate: r,
                                  budget_amount: Math.round(q * r * 100) / 100,
                                });
                              }}
                              style={{ width: '100%', padding: '0.35rem', borderRadius: '4px', border: '1px solid var(--border-color)', background: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.82rem' }}
                            />
                          </div>

                          <div>
                            <label style={{ fontSize: '0.73rem', color: 'var(--text-secondary)' }}>Discipline Planned Hours</label>
                            <input
                              type="number"
                              min="0"
                              step="0.5"
                              placeholder="e.g. 40"
                              value={wbs.total_hours ?? ''}
                              onChange={(e) => handleUpdateWbs(wbs.id, { total_hours: Math.max(0, parseFloat(e.target.value) || 0) })}
                              style={{ width: '100%', padding: '0.35rem', borderRadius: '4px', border: '1px solid var(--border-color)', background: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.82rem' }}
                            />
                          </div>

                          <div>
                            <label style={{ fontSize: '0.73rem', color: 'var(--text-secondary)' }}>Total Task Budget ({selectedCurrency.symbol})</label>
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={wbs.budget_amount ?? ''}
                              onChange={(e) => handleUpdateWbs(wbs.id, { budget_amount: Math.max(0, parseFloat(e.target.value) || 0) })}
                              style={{ width: '100%', padding: '0.35rem', borderRadius: '4px', border: '1px solid var(--border-color)', background: 'var(--bg-input)', color: '#10b981', fontWeight: 700, fontSize: '0.85rem' }}
                            />
                          </div>
                        </>
                      ) : (
                        <>
                          {hasLabour && (
                            <div>
                              <label style={{ fontSize: '0.73rem', color: 'var(--text-secondary)' }}>Planned Hours</label>
                              <input
                                type="number"
                                min="0"
                                step="0.5"
                                value={wbs.total_hours ?? ''}
                                onChange={(e) => handleUpdateWbs(wbs.id, { total_hours: Math.max(0, parseFloat(e.target.value) || 0) })}
                                style={{ width: '100%', padding: '0.35rem', borderRadius: '4px', border: '1px solid var(--border-color)', background: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.82rem' }}
                              />
                            </div>
                          )}

                          {hasLabour && wbs.wbs_type !== 'material' && (
                            <div>
                              <label style={{ fontSize: '0.73rem', color: 'var(--text-secondary)' }}>Planned Labour Cost ({selectedCurrency.symbol})</label>
                              <input
                                type="number"
                                min="0"
                                step="any"
                                value={wbs.planned_labour_cost ?? ''}
                                onChange={(e) => handleUpdateWbs(wbs.id, { planned_labour_cost: Math.max(0, parseFloat(e.target.value) || 0) })}
                                style={{ width: '100%', padding: '0.35rem', borderRadius: '4px', border: '1px solid var(--border-color)', background: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.82rem' }}
                              />
                            </div>
                          )}

                          {hasMaterials && wbs.wbs_type !== 'labour' && (
                            <div>
                              <label style={{ fontSize: '0.73rem', color: 'var(--text-secondary)' }}>Planned Material Cost ({selectedCurrency.symbol})</label>
                              <input
                                type="number"
                                min="0"
                                step="any"
                                value={wbs.planned_material_cost ?? ''}
                                onChange={(e) => handleUpdateWbs(wbs.id, { planned_material_cost: Math.max(0, parseFloat(e.target.value) || 0) })}
                                style={{ width: '100%', padding: '0.35rem', borderRadius: '4px', border: '1px solid var(--border-color)', background: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: '0.82rem' }}
                              />
                            </div>
                          )}

                          <div>
                            <label style={{ fontSize: '0.73rem', color: 'var(--text-secondary)' }}>Total Task Budget ({selectedCurrency.symbol})</label>
                            <div style={{ fontWeight: 700, fontSize: '0.95rem', color: '#10b981', paddingTop: '0.2rem' }}>
                              {selectedCurrency.symbol} {Number(wbs.budget_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </div>
                          </div>
                        </>
                      )}
                    </div>

                    {/* LABOUR DETAILS SECTION (Card Style matching Quotation) */}
                    {hasLabour && wbs.wbs_type !== 'material' && wbs.wbs_type !== 'discipline' && !isDisciplineOnly && (
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.6rem' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.9rem', fontWeight: 600, color: 'var(--warning, #f59e0b)' }}>
                            <HardHat size={16} /> LABOUR DETAILS
                          </div>
                          <button
                            type="button"
                            onClick={() => handleAddLabourToWbs(wbs.id)}
                            style={{
                              fontSize: '0.75rem',
                              color: 'var(--warning, #f59e0b)',
                              background: 'rgba(245, 158, 11, 0.08)',
                              border: '1px dashed rgba(245, 158, 11, 0.3)',
                              padding: '0.25rem 0.6rem',
                              borderRadius: 'var(--radius-sm, 4px)',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.2rem',
                              fontWeight: 600,
                            }}
                          >
                            <Plus size={12} /> Add Labour
                          </button>
                        </div>

                        {(wbs.labours || []).length > 0 ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                            {wbs.labours!.map((l) => (
                              <div
                                key={l.id}
                                style={{
                                  background: 'var(--bg-secondary, rgba(255,255,255,0.03))',
                                  border: '1px solid var(--border-color)',
                                  borderRadius: '8px',
                                  padding: '0.85rem',
                                  display: 'flex',
                                  flexDirection: 'column',
                                  gap: '0.85rem',
                                  position: 'relative',
                                }}
                              >
                                <button
                                  type="button"
                                  onClick={() => handleRemoveLabourFromWbs(wbs.id, l.id)}
                                  style={{
                                    position: 'absolute',
                                    top: '0.85rem',
                                    right: '0.85rem',
                                    color: 'var(--danger, #ef4444)',
                                    background: 'rgba(239, 68, 68, 0.1)',
                                    width: '28px',
                                    height: '28px',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    borderRadius: '4px',
                                    border: 'none',
                                    cursor: 'pointer',
                                  }}
                                  title="Remove Labour"
                                >
                                  <Trash2 size={14} />
                                </button>

                                <div
                                  style={{
                                    display: 'grid',
                                    gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                                    gap: '0.75rem',
                                    paddingRight: '2.5rem',
                                  }}
                                >
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', minWidth: 0 }}>
                                    <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Labour / Role</label>
                                    <SearchableSelect
                                      options={labourOptions}
                                      value={l.labour_id ? String(l.labour_id) : l.labour_name || ''}
                                      onChange={(val) => {
                                        const found = laboursList.find(x => String(x.labour_id) === val);
                                        if (found) {
                                          handleUpdateLabourItem(wbs.id, l.id, {
                                            labour_id: found.labour_id,
                                            labour_name: found.name,
                                            labour_type: found.labour_type || 'Skilled',
                                            rate: found.standard_hourly_rate ? Number(found.standard_hourly_rate) : l.rate,
                                          });
                                        } else {
                                          handleUpdateLabourItem(wbs.id, l.id, {
                                            labour_id: null,
                                            labour_name: String(val || ''),
                                          });
                                        }
                                      }}
                                      placeholder="Select or type role..."
                                    />
                                  </div>
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', minWidth: '90px' }}>
                                    <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Type</label>
                                    <input
                                      className="form-input"
                                      placeholder="e.g. Skilled"
                                      value={l.labour_type || ''}
                                      onChange={e => handleUpdateLabourItem(wbs.id, l.id, { labour_type: e.target.value })}
                                      style={{ width: '100%' }}
                                    />
                                  </div>
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', minWidth: 0 }}>
                                    <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Start Date</label>
                                    <input
                                      type="date"
                                      className="form-input"
                                      value={l.start_date || ''}
                                      min={wbs.start_date || startDate || getTodayStr()}
                                      onChange={e => {
                                        const newStart = e.target.value;
                                        handleUpdateLabourItem(wbs.id, l.id, {
                                          start_date: newStart,
                                          ...(l.end_date && l.end_date < newStart ? { end_date: newStart } : {})
                                        });
                                      }}
                                    />
                                  </div>
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', minWidth: 0 }}>
                                    <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>End Date</label>
                                    <input
                                      type="date"
                                      className="form-input"
                                      value={l.end_date || ''}
                                      min={l.start_date || wbs.start_date || startDate || getTodayStr()}
                                      onChange={e => handleUpdateLabourItem(wbs.id, l.id, { end_date: e.target.value })}
                                    />
                                  </div>
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                                    <label style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Hours</label>
                                    <input
                                      type="number"
                                      min="0"
                                      step="0.5"
                                      className="form-input"
                                      placeholder="0"
                                      value={l.hours || ''}
                                      onChange={e => handleUpdateLabourItem(wbs.id, l.id, { hours: Math.max(0, parseFloat(e.target.value) || 0) })}
                                    />
                                  </div>
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                                    <label style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Rate ({selectedCurrency.symbol})</label>
                                    <input
                                      type="number"
                                      min="0"
                                      step="0.01"
                                      className="form-input"
                                      placeholder="0.00"
                                      value={l.rate || ''}
                                      onChange={e => handleUpdateLabourItem(wbs.id, l.id, { rate: Math.max(0, parseFloat(e.target.value) || 0) })}
                                    />
                                  </div>
                                </div>

                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--text-muted)', paddingTop: '0.2rem' }}>
                                  <span>
                                    Calculation: {Number(l.hours || 0)} hrs × {selectedCurrency.symbol} {Number(l.rate || 0).toFixed(2)}
                                  </span>
                                  <span style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>
                                    Subtotal: {selectedCurrency.symbol} {Number(l.amount || 0).toFixed(2)}
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div style={{ padding: '0.85rem 1rem', background: 'var(--bg-secondary)', border: '1px dashed var(--border-color)', borderRadius: '8px', fontSize: '0.8rem', color: 'var(--text-muted)', textAlign: 'center' }}>
                            No labour roles added yet. Click <strong>+ Add Labour</strong> to allocate workforce.
                          </div>
                        )}
                      </div>
                    )}

                    {/* MATERIAL & EQUIPMENT DETAILS SECTION (Card Style matching Quotation) */}
                    {hasMaterials && wbs.wbs_type !== 'labour' && wbs.wbs_type !== 'discipline' && !isDisciplineOnly && (
                      <div style={{ paddingTop: '0.75rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.6rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.9rem', fontWeight: 600, color: 'var(--info, #06b6d4)' }}>
                            <Package size={16} /> MATERIAL & EQUIPMENT DETAILS
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            <button
                              type="button"
                              onClick={() => handleAddEquipmentToWbs(wbs.id)}
                              style={{
                                fontSize: '0.75rem',
                                color: '#b45309',
                                background: 'rgba(245, 158, 11, 0.1)',
                                border: '1px dashed rgba(245, 158, 11, 0.4)',
                                padding: '0.25rem 0.6rem',
                                borderRadius: 'var(--radius-sm, 4px)',
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.25rem',
                                fontWeight: 600,
                              }}
                            >
                              <Truck size={12} /> + Add Equipment on Rent
                            </button>
                            <button
                              type="button"
                              onClick={() => handleAddMaterialToWbs(wbs.id)}
                              style={{
                                fontSize: '0.75rem',
                                color: 'var(--info, #06b6d4)',
                                background: 'rgba(6, 182, 212, 0.08)',
                                border: '1px dashed rgba(6, 182, 212, 0.3)',
                                padding: '0.25rem 0.6rem',
                                borderRadius: 'var(--radius-sm, 4px)',
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.2rem',
                                fontWeight: 600,
                              }}
                            >
                              <Plus size={12} /> Add Material
                            </button>
                          </div>
                        </div>

                        {(wbs.materials || []).length > 0 ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                            {wbs.materials!.map((m, mIdx) => {
                              const isEq = m.is_equipment || m.material_name?.toLowerCase().includes('equipment');
                              return (
                                <div
                                  key={m.id}
                                  style={{
                                    background: 'var(--bg-card, var(--bg-secondary, rgba(255,255,255,0.03)))',
                                    border: '1px solid var(--border-color)',
                                    borderLeft: isEq ? '4px solid #f59e0b' : '4px solid #06b6d4',
                                    borderRadius: '10px',
                                    padding: '1rem',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: '0.85rem',
                                    boxShadow: '0 2px 8px rgba(0, 0, 0, 0.04)',
                                  }}
                                >
                                  {/* Card Header with Item #, Cost badge, and Remove button */}
                                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', paddingBottom: '0.65rem', borderBottom: '1px solid var(--border-color)' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                      {isEq ? (
                                        <span style={{ fontSize: '0.72rem', fontWeight: 700, padding: '0.2rem 0.5rem', borderRadius: '4px', background: 'rgba(245, 158, 11, 0.15)', color: '#b45309', letterSpacing: '0.3px', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                                          <Truck size={11} /> EQUIPMENT #{mIdx + 1}
                                        </span>
                                      ) : (
                                        <span style={{ fontSize: '0.72rem', fontWeight: 700, padding: '0.2rem 0.5rem', borderRadius: '4px', background: 'rgba(6, 182, 212, 0.15)', color: '#0891b2', letterSpacing: '0.3px' }}>
                                          MATERIAL #{mIdx + 1}
                                        </span>
                                      )}
                                      <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                                        {m.material_name || 'Select material or equipment'}
                                      </span>
                                    </div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', background: 'var(--bg-secondary)', padding: '0.25rem 0.65rem', borderRadius: '6px', border: '1px solid var(--border-color)' }}>
                                        <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Cost:</span>
                                        <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#16a34a' }}>
                                          {selectedCurrency.symbol} {Number(m.amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                        </span>
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() => handleRemoveMaterialFromWbs(wbs.id, m.id)}
                                        style={{
                                          color: 'var(--danger)',
                                          background: 'rgba(239, 68, 68, 0.08)',
                                          width: '28px',
                                          height: '28px',
                                          display: 'flex',
                                          alignItems: 'center',
                                          justifyContent: 'center',
                                          borderRadius: '6px',
                                          border: '1px solid rgba(239, 68, 68, 0.2)',
                                          cursor: 'pointer',
                                        }}
                                        title="Remove item"
                                      >
                                        <Trash2 size={14} />
                                      </button>
                                    </div>
                                  </div>

                                  {/* Grid */}
                                  <div
                                    style={{
                                      display: 'grid',
                                      gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                                      gap: '0.85rem',
                                    }}
                                  >
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                                      <label style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Material / Equipment</label>
                                      <SearchableSelect
                                        options={materialOptions}
                                        value={
                                          m.material_id
                                            ? `mat_${m.material_id}`
                                            : (equipmentList.find(eq => m.material_name?.includes(eq.equipment_name)) ? `eq_${equipmentList.find(eq => m.material_name?.includes(eq.equipment_name))?.equipment_id}` : m.material_name || '')
                                        }
                                        onChange={(val) => {
                                          const strVal = String(val || '');
                                          if (strVal.startsWith('eq_')) {
                                            const eqId = Number(strVal.replace('eq_', ''));
                                            const eq = equipmentList.find(x => x.equipment_id === eqId);
                                            if (eq) {
                                              const rentalUnit = eq.rental_rate_unit ? (eq.rental_rate_unit.charAt(0).toUpperCase() + eq.rental_rate_unit.slice(1)) : 'Hours';
                                              const rentalRate = Number(eq.rental_rate || eq.internal_hourly_rate || 0);
                                              handleUpdateMaterialItem(wbs.id, m.id, {
                                                material_id: null,
                                                material_name: `[Equipment Rent] ${eq.equipment_name} (${eq.equipment_code})`,
                                                unit: rentalUnit,
                                                rate: rentalRate,
                                                is_equipment: true,
                                              });
                                              return;
                                            }
                                          }

                                          const rawId = strVal.startsWith('mat_') ? strVal.replace('mat_', '') : strVal;
                                          const found = materialsList.find(x => String(x.material_id || x.id) === rawId);
                                          if (found) {
                                            const r = Number(found.billing_rate || found.rate || found.purchase_rate || 0);
                                            handleUpdateMaterialItem(wbs.id, m.id, {
                                              material_id: found.material_id || found.id,
                                              material_name: found.material_name,
                                              unit: found.unit || m.unit,
                                              rate: r > 0 ? r : m.rate,
                                              is_equipment: false,
                                            });
                                          } else {
                                            handleUpdateMaterialItem(wbs.id, m.id, {
                                              material_id: null,
                                              material_name: strVal,
                                              is_equipment: strVal.toLowerCase().includes('equipment'),
                                            });
                                          }
                                        }}
                                        placeholder="Select material or equipment on rent..."
                                      />
                                    </div>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', minWidth: '80px' }}>
                                      <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Unit</label>
                                      <input
                                        className="form-input"
                                        placeholder="e.g. Kg, Pcs, Hours"
                                        value={m.unit || ''}
                                        onChange={e => handleUpdateMaterialItem(wbs.id, m.id, { unit: e.target.value })}
                                      />
                                    </div>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                                      <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Start Date</label>
                                      <input
                                        type="date"
                                        className="form-input"
                                        value={m.start_date || ''}
                                        min={wbs.start_date || startDate || getTodayStr()}
                                        onChange={e => handleUpdateMaterialItem(wbs.id, m.id, { start_date: e.target.value })}
                                      />
                                    </div>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                                      <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>End Date</label>
                                      <input
                                        type="date"
                                        className="form-input"
                                        value={m.end_date || ''}
                                        min={m.start_date || wbs.start_date || startDate || getTodayStr()}
                                        onChange={e => handleUpdateMaterialItem(wbs.id, m.id, { end_date: e.target.value })}
                                      />
                                    </div>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                                      <label style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Quantity</label>
                                      <input
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        className="form-input"
                                        placeholder="0"
                                        value={m.quantity || ''}
                                        onChange={e => handleUpdateMaterialItem(wbs.id, m.id, { quantity: Math.max(0, parseFloat(e.target.value) || 0) })}
                                      />
                                    </div>
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                                      <label style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Rate ({selectedCurrency.symbol})</label>
                                      <input
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        className="form-input"
                                        placeholder="0.00"
                                        value={m.rate || ''}
                                        onChange={e => handleUpdateMaterialItem(wbs.id, m.id, { rate: Math.max(0, parseFloat(e.target.value) || 0) })}
                                      />
                                    </div>
                                  </div>

                                  {/* Calculation summary footer */}
                                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--text-muted)', paddingTop: '0.2rem' }}>
                                    <span>
                                      Calculation: {Number(m.quantity || 0)} {m.unit || 'units'} × {selectedCurrency.symbol} {Number(m.rate || 0).toFixed(2)}
                                    </span>
                                    <span style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>
                                      Subtotal: {selectedCurrency.symbol} {Number(m.amount || 0).toFixed(2)}
                                    </span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <div style={{ padding: '0.85rem 1rem', background: 'var(--bg-secondary)', border: '1px dashed var(--border-color)', borderRadius: '8px', fontSize: '0.8rem', color: 'var(--text-muted)', textAlign: 'center' }}>
                            No materials added yet. Click <strong>+ Add Material</strong> or <strong>🚜 + Add Equipment on Rent</strong> to specify items.
                          </div>
                        )}
                      </div>
                    )}

                    {/* CONTRACTOR DETAILS SECTION (Only when Labour module is active for this project) */}
                    {hasLabour && wbs.wbs_type !== 'material' && wbs.wbs_type !== 'discipline' && !isDisciplineOnly && (
                      <div style={{ paddingTop: '0.75rem', borderTop: '1px dashed var(--border-color)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.6rem' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.9rem', fontWeight: 600, color: '#8b5cf6' }}>
                            <span>🤝</span> CONTRACTOR DETAILS ({(wbs.contractors || []).length})
                          </div>
                          <button
                            type="button"
                            onClick={() => handleAddContractorToWbs(wbs.id)}
                            style={{
                              fontSize: '0.75rem',
                              color: '#8b5cf6',
                              background: 'rgba(139, 92, 246, 0.08)',
                              border: '1px dashed rgba(139, 92, 246, 0.3)',
                              padding: '0.25rem 0.6rem',
                              borderRadius: 'var(--radius-sm, 4px)',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.2rem',
                              fontWeight: 600,
                            }}
                          >
                            <Plus size={12} /> Add Contractor
                          </button>
                        </div>

                        {(wbs.contractors || []).length > 0 ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                            {wbs.contractors!.map((c) => (
                              <div
                                key={c.id}
                                style={{
                                  background: 'var(--bg-secondary, rgba(255,255,255,0.03))',
                                  border: '1px solid var(--border-color)',
                                  borderLeft: '4px solid #8b5cf6',
                                  borderRadius: '8px',
                                  padding: '0.85rem',
                                  display: 'flex',
                                  flexDirection: 'column',
                                  gap: '0.75rem',
                                  position: 'relative',
                                }}
                              >
                                <button
                                  type="button"
                                  onClick={() => handleRemoveContractorFromWbs(wbs.id, c.id)}
                                  style={{
                                    position: 'absolute',
                                    top: '0.75rem',
                                    right: '0.75rem',
                                    color: 'var(--danger, #ef4444)',
                                    background: 'rgba(239, 68, 68, 0.1)',
                                    width: '26px',
                                    height: '26px',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    borderRadius: '4px',
                                    border: 'none',
                                    cursor: 'pointer',
                                  }}
                                  title="Remove Contractor"
                                >
                                  <Trash2 size={13} />
                                </button>

                                <div
                                  style={{
                                    display: 'grid',
                                    gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                                    gap: '0.75rem',
                                    paddingRight: '2.5rem',
                                  }}
                                >
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                                    <label style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Contractor / Subcontractor</label>
                                    <input
                                      className="form-input"
                                      value={c.contractor_name}
                                      onChange={(e) => handleUpdateContractorItem(wbs.id, c.id, { contractor_name: e.target.value })}
                                      placeholder="Contractor Firm Name"
                                    />
                                  </div>
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                                    <label style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Work Description</label>
                                    <input
                                      className="form-input"
                                      value={c.work_description}
                                      onChange={(e) => handleUpdateContractorItem(wbs.id, c.id, { work_description: e.target.value })}
                                      placeholder="Scope / Work Execution Details"
                                    />
                                  </div>
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                                    <label style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Qty / Units</label>
                                    <input
                                      type="number"
                                      min="0"
                                      step="0.1"
                                      className="form-input"
                                      value={c.quantity || ''}
                                      onChange={(e) => handleUpdateContractorItem(wbs.id, c.id, { quantity: Number(e.target.value) })}
                                    />
                                  </div>
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                                    <label style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Rate ({selectedCurrency.symbol})</label>
                                    <input
                                      type="number"
                                      min="0"
                                      step="0.01"
                                      className="form-input"
                                      value={c.rate || ''}
                                      onChange={(e) => handleUpdateContractorItem(wbs.id, c.id, { rate: Number(e.target.value) })}
                                    />
                                  </div>
                                </div>

                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                  <span>Calculation: {Number(c.quantity || 0)} × {selectedCurrency.symbol} {Number(c.rate || 0).toFixed(2)}</span>
                                  <span style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>Subtotal: {selectedCurrency.symbol} {Number(c.amount || 0).toFixed(2)}</span>
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    )}
                  </div>
                );
              })}

              {wbsAllocations.length === 0 && (
                <div style={{ padding: '2.5rem', textAlign: 'center', color: 'var(--text-secondary)', background: 'var(--border-color)', borderRadius: '8px', border: '1px dashed var(--border-color)' }}>
                  No WBS tasks assigned. Import from WBS templates above or click "+ Add Extra Project WBS".
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 3: PROJECT DOCUMENTS ────────────────────────────────────────── */}
      {activeTab === 'documents' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <div className="glass-card" style={{ padding: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <div>
                <h3 style={{ fontSize: '1rem', fontWeight: 700, margin: 0, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Paperclip size={18} color="#10b981" /> Project Documents & Attachments
                </h3>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: '0.2rem 0 0 0' }}>
                  Upload drawings, BOQs, contracts, and handover documents specifically linked to this project.
                </p>
              </div>

              {projectId ? (
                <Button variant="primary" onClick={() => setIsDocUploadModalOpen(true)}>
                  <Upload size={14} /> Upload New Document
                </Button>
              ) : (
                <Badge variant="warning">Save project to enable document uploads</Badge>
              )}
            </div>

            {/* Document Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '1rem' }}>
              {documents.map((doc) => (
                <div
                  key={doc.document_id}
                  style={{
                    padding: '1rem',
                    borderRadius: '8px',
                    background: 'var(--border-color)',
                    border: '1px solid var(--border-color)',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '0.75rem',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.65rem' }}>
                    <FileText size={22} color="#6366f1" style={{ flexShrink: 0, marginTop: '2px' }} />
                    <div style={{ overflow: 'hidden' }}>
                      <div style={{ fontWeight: 600, fontSize: '0.9rem', color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {doc.document_name}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                        {doc.created_at ? doc.created_at.split('T')[0] : '—'}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.4rem', borderTop: '1px solid var(--border-color)', paddingTop: '0.5rem' }}>
                    <a
                      href={doc.file_path || '#'}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.25rem',
                        padding: '0.25rem 0.5rem',
                        borderRadius: '4px',
                        fontSize: '0.75rem',
                        color: '#6366f1',
                        textDecoration: 'none',
                        background: 'rgba(99,102,241,0.1)',
                      }}
                    >
                      <Eye size={12} /> View
                    </a>

                    <button
                      type="button"
                      onClick={() => handleDeleteDocument(doc.document_id)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        padding: '0.25rem 0.5rem',
                        borderRadius: '4px',
                        fontSize: '0.75rem',
                        color: '#ef4444',
                        background: 'none',
                        border: 'none',
                        cursor: 'pointer',
                      }}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              ))}

              {documents.length === 0 && (
                <div style={{ gridColumn: '1 / -1', padding: '2.5rem', textAlign: 'center', color: 'var(--text-secondary)', background: 'var(--border-color)', borderRadius: '8px', border: '1px dashed var(--border-color)' }}>
                  No documents uploaded for this project yet.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── QUICK CUSTOMER CREATION MODAL ────────────────────────────────────── */}
      <Modal isOpen={isCustomerModalOpen} onClose={() => setIsCustomerModalOpen(false)} title="Add New Customer">
        <form onSubmit={handleQuickCustomerSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <FormInput
            label="Customer Name"
            type="text"
            value={quickCustName}
            onChange={(e) => setQuickCustName(e.target.value)}
            placeholder="e.g. Emaar Properties"
            required
          />
          <FormInput
            label="Contact Person"
            type="text"
            value={quickCustContact}
            onChange={(e) => setQuickCustContact(e.target.value)}
            placeholder="e.g. John Smith"
          />
          <FormInput
            label="Contact Number"
            type="text"
            value={quickCustPhone}
            onChange={(e) => setQuickCustPhone(e.target.value)}
            placeholder="+971 50 123 4567"
          />
          <FormInput
            label="Email Address"
            type="email"
            value={quickCustEmail}
            onChange={(e) => setQuickCustEmail(e.target.value)}
            placeholder="client@example.com"
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
            <Button type="button" variant="secondary" onClick={() => setIsCustomerModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={isSavingCustomer}>
              {isSavingCustomer ? 'Saving...' : 'Save & Select'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* ── PROJECT DOCUMENT UPLOAD MODAL ────────────────────────────────────── */}
      <Modal isOpen={isDocUploadModalOpen} onClose={() => setIsDocUploadModalOpen(false)} title="Upload Project Document">
        <form onSubmit={handleUploadDocument} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <FormInput
            label="Document Name"
            type="text"
            value={uploadDocName}
            onChange={(e) => setUploadDocName(e.target.value)}
            placeholder="e.g. Architectural Blueprint, Approved BOQ"
            required
          />

          <div>
            <label style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem', display: 'block' }}>
              Select File (PDF, Excel, Word, Images) <span style={{ color: '#ef4444' }}>*</span>
            </label>
            <input
              type="file"
              onChange={(e) => {
                if (e.target.files && e.target.files[0]) {
                  setUploadFile(e.target.files[0]);
                  if (!uploadDocName) setUploadDocName(e.target.files[0].name.replace(/\.[^/.]+$/, ''));
                }
              }}
              style={{
                width: '100%',
                padding: '0.5rem',
                borderRadius: '6px',
                border: '1px solid var(--border-color)',
                background: 'var(--bg-input)',
                color: 'var(--text-primary)',
              }}
              accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg"
              required
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
            <Button type="button" variant="secondary" onClick={() => setIsDocUploadModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={isUploadingDoc}>
              {isUploadingDoc ? 'Uploading...' : 'Upload Document'}
            </Button>
          </div>
        </form>
      </Modal>
    </FormPageLayout>
  );
};

export default ProjectForm;

import { useWorkCategory } from '../context/WorkCategoryContext';
import { useModuleFilter } from '../context/ModuleFilterContext';
import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { Button } from '../components/common/Button';
import { Badge } from '../components/common/Badge';
import { FormInput } from '../components/forms/FormInput';
import { FormSelect } from '../components/forms/FormSelect';
import { SearchableSelect, SearchableOption } from '../components/common/SearchableSelect';
import { MultiSelectDropdown } from '../components/common/MultiSelectDropdown';
import { Modal } from '../components/common/Modal';
import { apiRequest, API_BASE_URL } from '../services/api';
import { Quotation, Customer, Project, TermsTemplate, ProjectType } from '../types';
import {
  ArrowLeft,
  Save,
  Send,
  Building2,
  FolderKanban,
  HardHat,
  Package,
  Layers,
  Paperclip,
  Plus,
  Trash2,
  Edit2,
  Check,
  X,
  Sparkles,
  Upload,
  FileCheck,
  FileText,
  Mail,
  DollarSign,
  Calendar,
  AlertCircle,
  Clock,
  Eye,
  Download,
  Info,
  ChevronDown,
  ChevronUp,
  Truck,
  ArrowRightLeft,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import { showSuccess, showError, showWarning } from '../utils/toast';
import { useConfirm } from '../context/ConfirmationContext';
import { useAuth } from '../context/AuthContext';

interface CurrencyMaster {
  currency_id: number;
  currency_code: string;
  currency_name: string;
  symbol: string;
  is_base_currency?: number;
  decimal_places?: number;
  exchange_rate?: number;
}

interface TaxMaster {
  tax_id: number;
  tax_name: string;
  tax_code: string;
  tax_type: string;
  tax_percentage: number;
  country_id?: number;
  country_name?: string;
  country_code?: string;
  is_split?: number;
  cgst_percentage?: number;
  sgst_percentage?: number;
}

interface TermsSnapshotItem {
  template_id?: number | null;
  template_name?: string | null;
  title: string;
  description: string;
  sort_order: number;
  is_mandatory: boolean;
}

export interface WbsLabourItem {
  id: string;
  labour_id?: number | null;
  labour_name: string;
  labour_type: string;
  hours: number;
  rate: number;
  amount: number;
  start_date?: string;
  end_date?: string;
}

export interface WbsMaterialItem {
  id: string;
  material_id?: number | null;
  material_name: string;
  quantity: number;
  unit: string;
  rate: number;
  amount: number;
  start_date?: string;
  end_date?: string;
}

export interface WbsContractorItem {
  id: string;
  contractor_id?: number | null;
  contractor_name: string;
  work_description: string;
  quantity: number;
  rate: number;
  amount: number;
  start_date?: string;
  end_date?: string;
}

export interface WbsEquipmentItem {
  id: string;
  equipment_id?: number | null;
  equipment_name: string;
  usage_duration: number;
  rate: number;
  amount: number;
  start_date?: string;
  end_date?: string;
  remarks?: string;
}

export interface WbsOtherExpenseItem {
  id: string;
  expense_category: string;
  description: string;
  quantity: number;
  rate: number;
  amount: number;
  start_date?: string;
  end_date?: string;
}

export interface QuotationWbsItem {
  id: string; // unique client id
  wbs_id?: number | null;
  wbs_template_id?: number | null;
  wbs_template_name?: string;
  discipline_name: string; // WBS Task Name
  item_name?: string;
  description?: string;
  unit?: string;
  quantity?: number;
  rate?: number;
  amount?: number;
  start_date: string;
  end_date: string;
  labours: WbsLabourItem[];
  materials: WbsMaterialItem[];
  contractors?: WbsContractorItem[];
  equipment?: WbsEquipmentItem[];
  other_expenses?: WbsOtherExpenseItem[];
}

interface UploadedDocItem {
  id: string;
  file_name: string;
  file_size?: number;
  mime_type?: string;
  file_base64?: string;
  file_path?: string;
  uploaded_at?: string;
}

interface QuotationFormProps {
  quotationId?: number;
  onBack: () => void;
  onNavigate?: (page: string) => void;
}

export const QuotationForm: React.FC<QuotationFormProps> = ({ quotationId, onBack, onNavigate }) => {
  const { user } = useAuth();
  const isEditMode = Boolean(quotationId);

  // Masters
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [vendorsList, setVendorsList] = useState<any[]>([]);
  const [partyFilter, setPartyFilter] = useState<'all' | 'vendors' | 'customers'>('vendors');
  const [projectDisciplines, setProjectDisciplines] = useState<any[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectTypesList, setProjectTypesList] = useState<ProjectType[]>([]);
  const [termsTemplates, setTermsTemplates] = useState<TermsTemplate[]>([]);
  const [wbsTemplates, setWbsTemplates] = useState<any[]>([]);
  const [currenciesList, setCurrenciesList] = useState<CurrencyMaster[]>([]);
  const [laboursList, setLaboursList] = useState<any[]>([]);
  const [materialsList, setMaterialsList] = useState<any[]>([]);
  const [equipmentList, setEquipmentList] = useState<any[]>([]);
  const { isMaterialEnabled, isLabourEnabled, isDisciplineEnabled } = useWorkCategory();
  const [taxesList, setTaxesList] = useState<TaxMaster[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Configurable Units for Discipline Quotations
  const configurableUnits = [
    'Sq. Ft.',
    'Sq. Mtr.',
    'Running Ft.',
    'Nos.',
    'Bags',
    'Dozen',
    'Kg',
    'Ton',
    'Litre',
    'Hours',
    'Days',
    'Lot',
    'Set',
    'Box',
    'Mtr'
  ];

  // Quotation Types and Masters
  const { moduleFilter } = useModuleFilter();
  const [quotationType, setQuotationType] = useState<'labour' | 'materials' | 'discipline' | 'combined'>(() => {
    if (moduleFilter === 'labour' && isLabourEnabled) return 'labour';
    if (moduleFilter === 'materials' && isMaterialEnabled) return 'materials';
    if (moduleFilter === 'discipline' && isDisciplineEnabled) return 'discipline';
    return isDisciplineEnabled ? 'discipline' : (isLabourEnabled ? 'labour' : 'materials');
  });

  // Sync quotationType with active moduleFilter / client module configuration
  useEffect(() => {
    if (isEditMode) return;
    if (moduleFilter && moduleFilter !== 'all') {
      if (quotationType !== moduleFilter) {
        setQuotationType(moduleFilter as any);
        setWbsItems([]);
        setSelectedWbsTemplateIds([]);
        setFormatTemplateId('');
      }
    } else if (!isDisciplineEnabled && quotationType === 'discipline') {
      setQuotationType(isLabourEnabled ? 'labour' : 'materials');
    } else if (!isLabourEnabled && quotationType === 'labour') {
      setQuotationType(isMaterialEnabled ? 'materials' : 'discipline');
    } else if (!isMaterialEnabled && quotationType === 'materials') {
      setQuotationType(isLabourEnabled ? 'labour' : 'discipline');
    }
  }, [moduleFilter, isEditMode, isLabourEnabled, isMaterialEnabled, isDisciplineEnabled]);

  // Isolate format templates per selected quotationType (Labour/Materials masters are managed in Task Management)
  useEffect(() => {
    const modCtx = quotationType === 'labour' ? 'labour' : quotationType === 'materials' ? 'materials' : 'discipline';
    apiRequest<any[]>(`/quotation-format-templates?module_context=${modCtx}`)
      .then((res) => { if (res?.success && Array.isArray(res.data)) setFormatTemplates(res.data); })
      .catch(() => {});
  }, [quotationType]);

  const handleSelectQuotationType = (newType: 'labour' | 'materials' | 'discipline' | 'combined') => {
    if (newType === quotationType) return;
    if (wbsItems.length > 0) {
      const confirmSwitch = window.confirm(`Switching quotation type to "${newType.toUpperCase()}" will reset the currently added items. Are you sure you want to proceed?`);
      if (!confirmSwitch) return;
    }
    setQuotationType(newType);
    setWbsItems([]);
    setSelectedWbsTemplateIds([]);
    setFormatTemplateId('');
  };
  const [formatTemplates, setFormatTemplates] = useState<any[]>([]);
  const [formatTemplateId, setFormatTemplateId] = useState<string>('');
  const [activeQuotationId, setActiveQuotationId] = useState<number | null>(quotationId || null);
  const [isPdfModalOpen, setIsPdfModalOpen] = useState(false);
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string | null>(null);
  const [pdfLoading, setPdfLoading] = useState(false);

  // Labour Discipline Templates State
  const [labourDisciplineTemplates, setLabourDisciplineTemplates] = useState<any[]>([]);
  const [selectedLabourDisciplineTemplateId, setSelectedLabourDisciplineTemplateId] = useState<string>('');
  const [isApplyingLabourTemplate, setIsApplyingLabourTemplate] = useState<boolean>(false);

  // Discount & Payment Slabs State (Discipline Only)
  const [discountMode, setDiscountMode] = useState<'fixed' | 'percentage'>('fixed');
  const [discountPercent, setDiscountPercent] = useState<string>('0');
  const [paymentSlabs, setPaymentSlabs] = useState<{
    id: string;
    slab_name: string;
    description: string;
    type: 'percentage' | 'fixed';
    percentage: number;
    fixed_amount: number;
    calculated_amount: number;
  }[]>([
    { id: 'slab_1', slab_name: 'Advance', description: 'Advance payment upon signing', type: 'percentage', percentage: 20, fixed_amount: 0, calculated_amount: 0 },
    { id: 'slab_2', slab_name: 'Booking', description: 'Booking & mobilization payment', type: 'percentage', percentage: 20, fixed_amount: 0, calculated_amount: 0 },
    { id: 'slab_3', slab_name: 'Work Progress', description: 'During execution milestones', type: 'percentage', percentage: 30, fixed_amount: 0, calculated_amount: 0 },
    { id: 'slab_4', slab_name: 'Completion', description: 'Completion payment', type: 'percentage', percentage: 20, fixed_amount: 0, calculated_amount: 0 },
    { id: 'slab_5', slab_name: 'Final', description: 'Final handover payment', type: 'percentage', percentage: 10, fixed_amount: 0, calculated_amount: 0 },
  ]);

  // Description Expand State (Discipline BOQ & Milestone Slabs)
  const [expandedDescIds, setExpandedDescIds] = useState<Record<string | number, boolean>>({});
  const [activeDescFocusId, setActiveDescFocusId] = useState<string | number | null>(null);
  const [expandedSlabDescIds, setExpandedSlabDescIds] = useState<Record<string | number, boolean>>({});
  const [activeSlabFocusId, setActiveSlabFocusId] = useState<string | number | null>(null);

  // Wizard Stepper State for Redesigned Discipline Quotation Workflow
  const [activeStep, setActiveStep] = useState<number>(1);
  const [showAllSteps, setShowAllSteps] = useState<boolean>(false);

  // Project Selection Mode: 'existing' or 'new'
  const [projectMode, setProjectMode] = useState<'existing' | 'new'>('existing');

  // Form State
  const [formData, setFormData] = useState({
    quotation_code: '',
    customer_id: '',
    project_id: '',
    project_customer_id: '',
    allocation_id: '',
    new_project_name: '',
    project_type_id: '',
    currency_id: '',
    exchange_rate: '1',
    quotation_date: new Date().toISOString().split('T')[0],
    validity_date: '',
    description: '',
    discount_amount: '0',
    status: 'draft' as 'draft' | 'pending_approval' | 'approved' | 'rejected',
    planning_required: true,
  });
  const [projectAllocations, setProjectAllocations] = useState<any[]>([]);
  const [loadingAllocations, setLoadingAllocations] = useState(false);

  // Current today date string (YYYY-MM-DD) for past-date disabling
  const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);

  // Validation Errors
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Multi-WBS Templates selection
  const [selectedWbsTemplateIds, setSelectedWbsTemplateIds] = useState<number[]>([]);
  const [availableWbsNodes, setAvailableWbsNodes] = useState<any[]>([]);

  // Combined WBS Line Items
  const [wbsItems, setWbsItems] = useState<QuotationWbsItem[]>([]);

  // Taxes
  const [selectedTaxIds, setSelectedTaxIds] = useState<number[]>([]);
  const [customTaxRates, setCustomTaxRates] = useState<Record<number, number>>({});
  const [showAllTaxes, setShowAllTaxes] = useState(false);

  // Terms & Conditions (Multi-template)
  const [selectedTermsTemplateIds, setSelectedTermsTemplateIds] = useState<number[]>([]);
  const [termsSnapshots, setTermsSnapshots] = useState<TermsSnapshotItem[]>([]);

  // Documents
  const [documentsList, setDocumentsList] = useState<UploadedDocItem[]>([]);

  // Dynamic Project Costing Source State (Project → WBS → Task → Costing Type → Costing Details)
  const [projectCostingSource, setProjectCostingSource] = useState<any | null>(null);
  const [isLoadingCostingSource, setIsLoadingCostingSource] = useState(false);
  const [selectedSourceWbsId, setSelectedSourceWbsId] = useState<number | null>(null);
  const [selectedSourceTaskId, setSelectedSourceTaskId] = useState<number | null>(null);
  const [selectedCostingTypeTab, setSelectedCostingTypeTab] = useState<string>('');
  const [selectedSourceRecordIds, setSelectedSourceRecordIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (projectMode === 'existing' && formData.project_id) {
      setIsLoadingCostingSource(true);
      apiRequest<any>(`/quotations/project-costing-source/${formData.project_id}`)
        .then((res) => {
          if (res.success && res.data) {
            setProjectCostingSource(res.data);
            const wbsList = res.data.wbs_list || [];
            if (wbsList.length > 0) {
              const firstWbs = wbsList[0];
              setSelectedSourceWbsId(firstWbs.project_wbs_id);
              if (firstWbs.tasks && firstWbs.tasks.length > 0) {
                const firstTask = firstWbs.tasks[0];
                setSelectedSourceTaskId(firstTask.task_id);
                if (firstTask.available_costing_types && firstTask.available_costing_types.length > 0) {
                  setSelectedCostingTypeTab(firstTask.available_costing_types[0]);
                } else {
                  setSelectedCostingTypeTab('');
                }
              }
            }
          } else {
            setProjectCostingSource(null);
          }
        })
        .catch(() => {
          setProjectCostingSource(null);
        })
        .finally(() => {
          setIsLoadingCostingSource(false);
        });
    } else {
      setProjectCostingSource(null);
      setSelectedSourceWbsId(null);
      setSelectedSourceTaskId(null);
      setSelectedCostingTypeTab('');
      setSelectedSourceRecordIds({});
    }
  }, [projectMode, formData.project_id]);

  // Quick Customer Creation Inline Modal
  const [isQuickCustomerOpen, setIsQuickCustomerOpen] = useState(false);
  const [isCreatingCustomer, setIsCreatingCustomer] = useState(false);
  const [quickCustomerData, setQuickCustomerData] = useState({
    customer_name: '',
    customer_code: '',
    contact_person: '',
    email: '',
    contact_number: '',
    address: '',
    currency_id: '',
  });

  // Load Masters & Quotation Data
  useEffect(() => {
    const fetchData = async () => {
      setIsLoading(true);
      try {
        const shouldFetchFormatTemplates = quotationType === 'discipline' || quotationType === 'combined' || quotationType === 'labour' || quotationType === 'materials';

        const [
          custRes,
          projRes,
          ptRes,
          termsRes,
          wbsRes,
          currRes,
          taxRes,
          labRes,
          matRes,
          eqRes,
          formatRes,
          ldtRes,
        ] = await Promise.all([
          apiRequest<Customer[]>('/customers'),
          apiRequest<Project[]>('/projects'),
          apiRequest<ProjectType[]>('/masters/project-types'),
          apiRequest<TermsTemplate[]>('/terms-templates'),
          apiRequest<any[]>('/wbs-templates'),
          apiRequest<CurrencyMaster[]>('/masters/currencies'),
          apiRequest<TaxMaster[]>('/masters/taxes'),
          Promise.resolve({ success: true, data: [] } as any),
          Promise.resolve({ success: true, data: [] } as any),
          Promise.resolve({ success: true, data: [] } as any),
          shouldFetchFormatTemplates
            ? apiRequest<any[]>(`/quotation-format-templates?module_context=${quotationType === 'labour' ? 'labour' : quotationType === 'materials' ? 'materials' : 'discipline'}`)
            : Promise.resolve({ success: true, data: [] } as any),
          Promise.resolve({ success: true, data: [] } as any),
        ]);

        if (custRes.success && custRes.data) setCustomers(custRes.data);
        apiRequest<any[]>('/vendors').then((vRes) => {
          if (vRes.success && Array.isArray(vRes.data)) setVendorsList(vRes.data);
        }).catch(() => {});
        if (projRes.success && projRes.data) setProjects(projRes.data);
        if (ptRes.success && ptRes.data) setProjectTypesList(ptRes.data);
        if (termsRes.success && termsRes.data) setTermsTemplates(termsRes.data);
        if (wbsRes.success && wbsRes.data) setWbsTemplates(wbsRes.data);
        if (formatRes?.success && formatRes.data) setFormatTemplates(formatRes.data);
        if (ldtRes?.success && ldtRes.data) setLabourDisciplineTemplates(ldtRes.data);
        if (currRes.success && currRes.data) {
          setCurrenciesList(currRes.data);
          if (!formData.currency_id && currRes.data.length > 0) {
            const baseCurr = currRes.data.find((c) => c.is_base_currency === 1) || currRes.data[0];
            setFormData((prev) => ({ ...prev, currency_id: String(baseCurr.currency_id) }));
          }
        }
        if (taxRes.success && taxRes.data) {
          setTaxesList(taxRes.data);
          if (!quotationId) {
            const baseCurr = currRes.success && currRes.data ? (currRes.data.find((c: any) => c.is_base_currency === 1) || currRes.data[0]) : null;
            const code = baseCurr?.currency_code?.toUpperCase() || 'INR';
            const defaultTax = taxRes.data.find((t: any) =>
              code === 'AED' ? (t.tax_percentage === 5 && (t.tax_type === 'VAT' || t.tax_name?.includes('5%'))) :
                code === 'INR' ? (t.tax_percentage === 18 && (t.tax_type === 'GST' || t.tax_name?.includes('18'))) :
                  t.status === 1
            );
            if (defaultTax) {
              setSelectedTaxIds([defaultTax.tax_id]);
            }
          }
        }
        if (labRes.success && labRes.data) setLaboursList(labRes.data);
        if (matRes.success && matRes.data) setMaterialsList(matRes.data);
        if (eqRes?.success && eqRes.data) setEquipmentList(eqRes.data);

        // If Edit Mode, fetch quotation details
        if (quotationId) {
          const qRes = await apiRequest<any>(`/quotations/${quotationId}`);
          if (qRes.success && qRes.data) {
            const q = qRes.data;
            setFormData({
              quotation_code: q.quotation_code || '',
              customer_id: q.customer_id ? String(q.customer_id) : '',
              project_id: q.project_id ? String(q.project_id) : '',
              project_customer_id: (q as any).project_customer_id ? String((q as any).project_customer_id) : '',
              allocation_id: (q as any).allocation_id ? String((q as any).allocation_id) : '',
              new_project_name: q.new_project_name || '',
              project_type_id: q.project_type_id ? String(q.project_type_id) : '',
              currency_id: q.currency_id ? String(q.currency_id) : '',
              exchange_rate: String(q.exchange_rate || '1'),
              quotation_date: q.quotation_date ? q.quotation_date.split('T')[0] : new Date().toISOString().split('T')[0],
              validity_date: q.validity_date ? q.validity_date.split('T')[0] : '',
              description: q.description || '',
              discount_amount: String(q.discount_amount || '0'),
              status: q.status || 'draft',
              planning_required: q.planning_required !== undefined ? Boolean(q.planning_required) : true,
            });

            if (q.quotation_type) setQuotationType(q.quotation_type);
            if (q.format_template_id) {
              setFormatTemplateId(String(q.format_template_id));
            } else if (q.discipline_item_template_id) {
              setFormatTemplateId(String(q.discipline_item_template_id));
            }

            if (q.project_id) {
              setProjectMode('existing');
            } else if (q.new_project_name) {
              setProjectMode('new');
            }

            // Restore Selected WBS Templates
            const tmplIds: number[] = [];
            if (q.selected_wbs_templates && Array.isArray(q.selected_wbs_templates)) {
              q.selected_wbs_templates.forEach((t: any) => {
                const val = Number(t.template_id || t);
                if (val && !isNaN(val)) tmplIds.push(val);
              });
            }
            if (q.disciplines && Array.isArray(q.disciplines)) {
              q.disciplines.forEach((d: any) => {
                if (d.wbs_template_id) tmplIds.push(Number(d.wbs_template_id));
              });
            }
            setSelectedWbsTemplateIds(Array.from(new Set(tmplIds)));

            // Restore WBS Items
            if (q.disciplines && Array.isArray(q.disciplines)) {
              const mappedItems: QuotationWbsItem[] = q.disciplines.map((d: any, idx: number) => {
                let parsedLabours = d.labours || [];
                let parsedMaterials = d.materials || [];
                let parsedContractors = d.contractors || [];
                let parsedEquipment = d.equipment || [];
                let parsedOther = d.other_expenses || [];

                if (d.description && d.description.includes('{"labours"')) {
                  try {
                    const parsed = JSON.parse(d.description);
                    if (!d.labours || d.labours.length === 0) parsedLabours = parsed.labours || [];
                    if (!d.materials || d.materials.length === 0) parsedMaterials = parsed.materials || [];
                    if (!d.contractors || d.contractors.length === 0) parsedContractors = parsed.contractors || [];
                    if (!d.equipment || d.equipment.length === 0) parsedEquipment = parsed.equipment || [];
                    if (!d.other_expenses || d.other_expenses.length === 0) parsedOther = parsed.other_expenses || [];
                  } catch (e) { }
                }

                return {
                  id: `edit_${d.id || idx}_${Date.now()}`,
                  wbs_id: d.wbs_id || null,
                  wbs_template_id: d.wbs_template_id || null,
                  wbs_template_name: d.wbs_template_name || undefined,
                  discipline_name: d.discipline_name || `WBS Item ${idx + 1}`,
                  item_name: d.item_name || '',
                  description: typeof d.description === 'string' && !d.description.startsWith('{') ? d.description : '',
                  unit: d.unit || 'Nos',
                  quantity: Number(d.quantity || 1),
                  rate: Number(d.rate || d.amount || 0),
                  amount: Number(d.amount || 0),
                  start_date: d.start_date ? d.start_date.split('T')[0] : '',
                  end_date: d.end_date ? d.end_date.split('T')[0] : '',
                  labours: parsedLabours,
                  materials: parsedMaterials,
                  contractors: parsedContractors,
                  equipment: parsedEquipment,
                  other_expenses: parsedOther,
                };
              });
              setWbsItems(mappedItems);
            }

            // Restore Taxes
            if (q.taxes && Array.isArray(q.taxes)) {
              setSelectedTaxIds(q.taxes.map((t: any) => t.tax_id));
            } else if (q.tax_id) {
              setSelectedTaxIds([q.tax_id]);
            }

            // Restore Terms
            if (q.terms_snapshots && Array.isArray(q.terms_snapshots)) {
              setTermsSnapshots(q.terms_snapshots);
              const tplIds = Array.from(new Set(q.terms_snapshots.map((t: any) => t.template_id).filter(Boolean)));
              setSelectedTermsTemplateIds(tplIds as number[]);
            }

            // Restore Documents
            if (q.documents && Array.isArray(q.documents)) {
              setDocumentsList(
                q.documents.map((doc: any) => ({
                  id: String(doc.document_id || Date.now()),
                  file_name: doc.file_name || 'Document',
                  file_size: doc.file_size,
                  mime_type: doc.mime_type,
                  file_path: doc.file_path,
                  uploaded_at: doc.created_at,
                }))
              );
            }

            // Restore Payment Slabs
            if (q.payment_slabs && Array.isArray(q.payment_slabs) && q.payment_slabs.length > 0) {
              setPaymentSlabs(
                q.payment_slabs.map((s: any, idx: number) => ({
                  id: `slab_${s.id || idx}`,
                  slab_name: s.slab_name || `Stage ${idx + 1}`,
                  description: s.description || s.milestone_name || '',
                  type: s.percentage != null ? 'percentage' : 'fixed',
                  percentage: Number(s.percentage || 0),
                  fixed_amount: Number(s.fixed_amount || 0),
                  calculated_amount: Number(s.calculated_amount || 0),
                }))
              );
            }
          }
        }
      } catch (err: any) {
        showError('Failed to load quotation data: ' + (err.message || 'Unknown error'));
      } finally {
        setIsLoading(false);
      }
    };

    fetchData();
  }, [quotationId]);

  // Apply prefill when coming from Multi-Customer Allocation Workspace ("New Quotation for Allocation")
  useEffect(() => {
    if (quotationId) return;
    const raw = sessionStorage.getItem('quotation_prefill');
    if (!raw) return;
    try {
      const prefill = JSON.parse(raw);
      sessionStorage.removeItem('quotation_prefill');
      if (prefill?.project_id) {
        setProjectMode('existing');
        setFormData((prev) => ({
          ...prev,
          project_id: String(prefill.project_id),
          project_customer_id: prefill.project_customer_id ? String(prefill.project_customer_id) : prev.project_customer_id,
          allocation_id: prefill.allocation_id ? String(prefill.allocation_id) : prev.allocation_id,
          customer_id: prefill.customer_id ? String(prefill.customer_id) : prev.customer_id,
        }));
      }
    } catch (_e) {
      sessionStorage.removeItem('quotation_prefill');
    }
  }, [quotationId]);

  // Load allocations whenever a multi-customer project is selected
  useEffect(() => {
    if (projectMode !== 'existing' || !formData.project_id) {
      setProjectAllocations([]);
      return;
    }
    const sp = projects.find((p: any) => String(p.project_id) === formData.project_id);
    if (!sp || sp.customer_management_type !== 'multiple_customers') {
      setProjectAllocations([]);
      return;
    }
    let cancelled = false;
    setLoadingAllocations(true);
    apiRequest<any[]>(`/projects/${formData.project_id}/allocations`)
      .then((res) => {
        if (!cancelled && res.success && Array.isArray(res.data)) {
          setProjectAllocations(res.data);
          // Sync currency & taxes if came from prefill and currency is still default/empty
          if (!quotationId && sp.currency_id && !formData.currency_id) {
            setFormData((prev) => ({ ...prev, currency_id: String(sp.currency_id) }));
          }
        }
      })
      .catch(() => {
        if (!cancelled) setProjectAllocations([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingAllocations(false);
      });
    return () => {
      cancelled = true;
    };
  }, [projectMode, formData.project_id, projects, quotationId]);

  // Selected Currency Details
  const selectedCurrency = useMemo(() => {
    return (
      currenciesList.find((c) => String(c.currency_id) === formData.currency_id) ||
      currenciesList.find((c) => c.is_base_currency === 1) || {
        currency_id: 1,
        currency_code: 'INR',
        symbol: '₹',
        currency_name: 'Indian Rupee',
        decimal_places: 2,
      }
    );
  }, [currenciesList, formData.currency_id]);

  // Selected Taxes Objects
  const selectedTaxes = useMemo(() => {
    return taxesList
      .filter((t) => selectedTaxIds.includes(t.tax_id))
      .map((t) => ({
        ...t,
        tax_percentage: customTaxRates[t.tax_id] !== undefined ? customTaxRates[t.tax_id] : t.tax_percentage,
      }));
  }, [taxesList, selectedTaxIds, customTaxRates]);

  // Filter available WBS templates for selected Project Type
  const availableWbsTemplates = useMemo(() => {
    return wbsTemplates.filter((t) => {
      // 1. Always show if it's currently selected
      if (selectedWbsTemplateIds.includes(t.template_id || t.id)) return true;
      // 2. If no project type is selected, show all
      if (!formData.project_type_id) return true;
      // 3. If template has no project types restriction, show it
      if (!t.project_types || t.project_types.length === 0) return true;
      // 4. Otherwise, check if it matches the selected project type
      const ptId = Number(formData.project_type_id);
      return t.project_types.some((pt: any) => Number(pt.project_type_id) === ptId);
    });
  }, [wbsTemplates, formData.project_type_id, selectedWbsTemplateIds]);

  // Calculations Result
  const calculations = useMemo(() => {
    let labourSubtotal = 0;
    let contractorSubtotal = 0;
    let materialSubtotal = 0;
    let equipmentSubtotal = 0;
    let otherExpensesSubtotal = 0;
    let disciplineSubtotal = 0;

    wbsItems.forEach((item) => {
      let itemSub = 0;
      if (isLabourEnabled && item.labours) {
        item.labours.forEach(l => {
          const amt = Number(l.amount || (Number(l.hours || 0) * Number(l.rate || 0)));
          labourSubtotal += amt;
          itemSub += amt;
        });
      }
      if (item.contractors) {
        item.contractors.forEach(c => {
          const amt = Number(c.amount || (Number(c.quantity || 1) * Number(c.rate || 0)));
          contractorSubtotal += amt;
          itemSub += amt;
        });
      }
      if (isMaterialEnabled && item.materials) {
        item.materials.forEach(m => {
          const amt = Number(m.amount || (Number(m.quantity || 0) * Number(m.rate || 0)));
          materialSubtotal += amt;
          itemSub += amt;
        });
      }
      if (item.equipment) {
        item.equipment.forEach(eq => {
          const amt = Number(eq.amount || (Number(eq.usage_duration || 1) * Number(eq.rate || 0)));
          equipmentSubtotal += amt;
          itemSub += amt;
        });
      }
      if (item.other_expenses) {
        item.other_expenses.forEach(oth => {
          const amt = Number(oth.amount || (Number(oth.quantity || 1) * Number(oth.rate || 0)));
          otherExpensesSubtotal += amt;
          itemSub += amt;
        });
      }

      // If item has direct rate/quantity and no sub-costs (discipline line):
      if (itemSub === 0 && (Number(item.rate || 0) > 0 || Number(item.amount || 0) > 0 || item.unit)) {
        const dAmt = Number(item.amount || (Number(item.quantity || 1) * Number(item.rate || 0)));
        disciplineSubtotal += dAmt;
      }
    });

    const netSubtotal = quotationType !== 'combined'
      ? disciplineSubtotal
      : (labourSubtotal + contractorSubtotal + materialSubtotal + equipmentSubtotal + otherExpensesSubtotal + disciplineSubtotal);

    const discount = discountMode === 'percentage'
      ? Math.round(((netSubtotal * Math.min(100, Math.max(0, Number(discountPercent || 0)))) / 100) * 100) / 100
      : Math.min(netSubtotal, Math.max(0, Number(formData.discount_amount || 0)));

    const taxableAmount = Math.max(0, netSubtotal - discount);

    let totalTaxAmount = 0;
    const taxDetails = selectedTaxes.map((tax) => {
      const taxAmt = (taxableAmount * Number(tax.tax_percentage || 0)) / 100;
      totalTaxAmount += taxAmt;
      return {
        ...tax,
        calculated_amount: taxAmt,
      };
    });

    const grandTotal = taxableAmount + totalTaxAmount;

    return {
      labourSubtotal,
      contractorSubtotal,
      materialSubtotal,
      equipmentSubtotal,
      otherExpensesSubtotal,
      disciplineSubtotal,
      netSubtotal,
      discountAmount: discount,
      taxableAmount,
      totalTaxAmount,
      taxDetails,
      grandTotal,
    };
  }, [wbsItems, formData.discount_amount, discountMode, discountPercent, quotationType, selectedTaxes, isLabourEnabled, isMaterialEnabled]);

  // Helper to sync/align taxes when currency or country changes
  const syncTaxesForCurrency = useCallback((currCode: string, countryCodeHint?: string) => {
    const code = (currCode || '').toUpperCase();
    const hint = (countryCodeHint || '').toUpperCase();

    const matchingTaxes = taxesList.filter((t) => {
      const tCountry = (t.country_code || '').toUpperCase();
      const tName = (t.tax_name || '').toUpperCase();
      const tType = (t.tax_type || '').toUpperCase();

      if (code === 'AED' || hint === 'AE') {
        if (tCountry && tCountry !== 'AE') return false;
        if (tType.includes('GST') || tName.includes('GST')) return false;
        return tCountry === 'AE' || tType === 'VAT' || tName.includes('VAT');
      }

      if (code === 'INR' || hint === 'IN') {
        if (tCountry && tCountry !== 'IN') return false;
        if (tType === 'VAT' && !tName.includes('GST')) return false;
        return tCountry === 'IN' || ['GST', 'CGST_SGST', 'IGST'].includes(tType) || tName.includes('GST');
      }

      if (code === 'GBP' || hint === 'GB') {
        if (tCountry && tCountry !== 'GB') return false;
        if (tType.includes('GST')) return false;
        return tCountry === 'GB' || (tType === 'VAT' && (t.tax_percentage === 20 || t.tax_percentage === 5));
      }

      if (code === 'USD' || hint === 'US') {
        if (tCountry && tCountry !== 'US') return false;
        if (tType.includes('GST')) return false;
        return tCountry === 'US' || tType === 'SALES_TAX' || tName.includes('SALES');
      }

      return true;
    });

    // Clean previous selected tax IDs that conflict with the new currency
    setSelectedTaxIds((prevSelected) => {
      const matchingIds = matchingTaxes.map((t) => t.tax_id);
      const validSelected = prevSelected.filter((id) => matchingIds.includes(id));

      if (validSelected.length > 0) return validSelected;

      // Auto-select standard default tax if none selected
      if (code === 'AED' || hint === 'AE') {
        const uaeVat = matchingTaxes.find((t) => Number(t.tax_percentage) === 5) || matchingTaxes[0];
        return uaeVat ? [uaeVat.tax_id] : [];
      }
      if (code === 'INR' || hint === 'IN') {
      const indGst = matchingTaxes.find((t) => Number(t.tax_percentage) === 18 && (t.tax_type === 'GST' || t.tax_name?.includes('18'))) || matchingTaxes[0];
        return indGst ? [indGst.tax_id] : [];
      }
      if (matchingTaxes.length > 0) {
        return [matchingTaxes[0].tax_id];
      }
      return [];
    });
  }, [taxesList]);

  // Handler for customer change: auto-select customer's currency & sync taxes
  const handleCustomerChange = useCallback(async (val: string | number) => {
    let custId = String(val || '');
    if (custId.startsWith('vendor_')) {
      const vId = Number(custId.replace('vendor_', ''));
      try {
        const vRes = await apiRequest<Customer>(`/vendors/${vId}/ensure-customer`, { method: 'POST' });
        if (vRes.success && vRes.data?.customer_id) {
          const resolvedCust = vRes.data;
          custId = String(resolvedCust.customer_id);
          setCustomers((prev) => (prev.some((c) => c.customer_id === resolvedCust.customer_id) ? prev : [...prev, resolvedCust]));
        }
      } catch (_err) {
        return;
      }
    }
    setFormData((prev) => ({ ...prev, customer_id: custId, project_id: '' }));
    if (errors.customer_id) setErrors((prev) => ({ ...prev, customer_id: '' }));
    if (!custId) return;

    const cust = customers.find((c) => String(c.customer_id) === custId);
    if (!cust) return;

    let targetCurrency: CurrencyMaster | undefined;

    // Direct currency_id on customer
    if (cust.currency_id) {
      targetCurrency = currenciesList.find((c) => Number(c.currency_id) === Number(cust.currency_id));
    }

    const cCountryCode = (cust.country_code || '').toUpperCase();
    const cCountryName = (cust.country_name || '').toLowerCase();
    const cAddress = (cust.address || '').toLowerCase();

    const isUAE = cCountryCode === 'AE' ||
      cust.country_id === 2 ||
      cust.country_id === 4 ||
      cCountryName.includes('emirates') ||
      cCountryName.includes('uae') ||
      cAddress.includes('dubai') ||
      cAddress.includes('uae') ||
      cAddress.includes('abu dhabi') ||
      cAddress.includes('sharjah');

    const isIndia = cCountryCode === 'IN' ||
      cust.country_id === 1 ||
      cCountryName.includes('india') ||
      cCountryName.includes('bharat');

    const isUK = cCountryCode === 'GB' ||
      cust.country_id === 3 ||
      cust.country_id === 8 ||
      cCountryName.includes('kingdom') ||
      cCountryName.includes('uk');

    const isUS = cCountryCode === 'US' ||
      cust.country_id === 2 ||
      cust.country_id === 9 ||
      cCountryName.includes('united states') ||
      cCountryName.includes('usa');

    if (!targetCurrency) {
      if (isUAE) {
        targetCurrency = currenciesList.find((c) => c.currency_code?.toUpperCase() === 'AED');
      } else if (isIndia) {
        targetCurrency = currenciesList.find((c) => c.currency_code?.toUpperCase() === 'INR');
      } else if (isUK) {
        targetCurrency = currenciesList.find((c) => c.currency_code?.toUpperCase() === 'GBP');
      } else if (isUS) {
        targetCurrency = currenciesList.find((c) => c.currency_code?.toUpperCase() === 'USD');
      } else if (cCountryCode) {
        targetCurrency = currenciesList.find((c) => c.currency_code?.toUpperCase() === cCountryCode);
      }
    }

    if (targetCurrency) {
      setFormData((prev) => ({
        ...prev,
        currency_id: String(targetCurrency.currency_id),
        exchange_rate: String(targetCurrency.exchange_rate || '1'),
      }));
      syncTaxesForCurrency(targetCurrency.currency_code, isUAE ? 'AE' : isIndia ? 'IN' : isUK ? 'GB' : isUS ? 'US' : cCountryCode);
      showSuccess(`Auto-selected currency ${targetCurrency.currency_code} (${targetCurrency.symbol}) for customer ${cust.customer_name}`);
    }
  }, [customers, currenciesList, errors.customer_id, syncTaxesForCurrency]);

  // Handler for manual currency change: updates currency & exchange rate & syncs taxes
  const handleCurrencyChange = useCallback((newCurrencyId: string) => {
    setFormData((prev) => ({ ...prev, currency_id: newCurrencyId }));
    const curr = currenciesList.find((c) => String(c.currency_id) === newCurrencyId);
    if (curr) {
      setFormData((prev) => ({
        ...prev,
        exchange_rate: curr.exchange_rate ? String(curr.exchange_rate) : prev.exchange_rate,
      }));
      syncTaxesForCurrency(curr.currency_code);
    }
  }, [currenciesList, syncTaxesForCurrency]);

  // Displayed taxes: filtered by active currency unless showAllTaxes is true
  const displayedTaxes = useMemo(() => {
    if (showAllTaxes) return taxesList;
    const code = (selectedCurrency?.currency_code || 'INR').toUpperCase();
    const filtered = taxesList.filter((t) => {
      const tCountry = (t.country_code || '').toUpperCase();
      const tName = (t.tax_name || '').toUpperCase();
      const tType = (t.tax_type || '').toUpperCase();

      if (code === 'AED') {
        if (tCountry && tCountry !== 'AE') return false;
        if (tType.includes('GST') || tName.includes('GST')) return false;
        return tCountry === 'AE' || tType === 'VAT' || tName.includes('VAT');
      }
      if (code === 'INR') {
        if (tCountry && tCountry !== 'IN') return false;
        if (tType === 'VAT' && !tName.includes('GST')) return false;
        return tCountry === 'IN' || ['GST', 'CGST_SGST', 'IGST'].includes(tType) || tName.includes('GST');
      }
      if (code === 'GBP') {
        if (tCountry && tCountry !== 'GB') return false;
        if (tType.includes('GST')) return false;
        return tCountry === 'GB' || (tType === 'VAT' && (t.tax_percentage === 20 || t.tax_percentage === 5));
      }
      if (code === 'USD') {
        if (tCountry && tCountry !== 'US') return false;
        if (tType.includes('GST')) return false;
        return tCountry === 'US' || tType === 'SALES_TAX' || tName.includes('SALES');
      }
      return true;
    });

    return filtered.length > 0 ? filtered : taxesList;
  }, [taxesList, showAllTaxes, selectedCurrency]);

  useEffect(() => {
    if (!formData.project_id) {
      setProjectDisciplines([]);
      return;
    }
    apiRequest<any[]>(`/projects/${formData.project_id}/wbs`)
      .then((res) => {
        if (res.success && Array.isArray(res.data)) {
          setProjectDisciplines(res.data);
        } else {
          setProjectDisciplines([]);
        }
      })
      .catch(() => setProjectDisciplines([]));
  }, [formData.project_id]);

  // Customer & Vendor Select Options
  const customerOptions: SearchableOption[] = useMemo(() => {
    const cOpts = customers.map((c) => ({
      value: String(c.customer_id),
      label: `${c.customer_name} (${c.customer_code})`,
      subLabel: [
        c.country_name || (c.country_code ? `Country: ${c.country_code}` : null),
        c.contact_person ? `Contact: ${c.contact_person}` : null,
        c.email || null,
      ].filter(Boolean).join(' | '),
    }));
    const vOpts = vendorsList
      .filter((v) => {
        const cats: string[] = Array.isArray(v.categories) ? v.categories : [];
        if (cats.length === 0) return true;
        if (quotationType === 'labour') return cats.includes('labour') || cats.includes('all');
        if (quotationType === 'materials') return cats.includes('materials') || cats.includes('all');
        if (quotationType === 'discipline') return cats.includes('discipline') || cats.includes('all');
        return true;
      })
      .map((v) => {
        const linkedCust = customers.find((c: any) => Number(c.linked_vendor_id) === Number(v.vendor_id));
        const cats = Array.isArray(v.categories) && v.categories.length > 0 ? v.categories.join(', ') : v.vendor_type;
        return {
          value: linkedCust ? String(linkedCust.customer_id) : `vendor_${v.vendor_id}`,
          label: `[Vendor] ${v.vendor_name} (${v.vendor_code || v.vendor_id})`,
          subLabel: [cats ? `Categories: ${cats}` : null, v.contact_person ? `Contact: ${v.contact_person}` : null, v.email || null].filter(Boolean).join(' | '),
        };
      });
    return vOpts;
  }, [vendorsList, customers, quotationType]);


  const labourOptions: SearchableOption[] = useMemo(() => laboursList.map(l => ({ value: String(l.labour_id), label: l.name, subLabel: l.labour_type })), [laboursList]);
  const materialOptions: SearchableOption[] = useMemo(() => {
    const matOpts = materialsList.map(m => ({
      value: `mat_${m.material_id || m.id}`,
      label: m.material_name,
      subLabel: `Material (${m.material_code || m.category || 'General'}) - Rate: ₹${m.billing_rate || m.rate || 0}`
    }));

    const eqOpts = equipmentList.map(eq => ({
      value: `eq_${eq.equipment_id}`,
      label: `🚜 [Equipment Rent] ${eq.equipment_name} (${eq.equipment_code})`,
      subLabel: `${eq.ownership_type === 'rented' ? 'Rented' : 'Owned'} Equipment | Rate: ₹${Number(eq.rental_rate || eq.internal_hourly_rate || 0)} / ${eq.rental_rate_unit || 'hr'}`
    }));

    return [...matOpts, ...eqOpts];
  }, [materialsList, equipmentList]);

  // Project Select Options (always show ALL projects; prioritize customer & module matches at the top)
  const projectOptions: SearchableOption[] = useMemo(() => {
    const list = [...projects].sort((a: any, b: any) => {
      if (formData.customer_id) {
        const aCust = String(a.customer_id) === formData.customer_id || a.customer_management_type === 'multiple_customers' ? 0 : 1;
        const bCust = String(b.customer_id) === formData.customer_id || b.customer_management_type === 'multiple_customers' ? 0 : 1;
        if (aCust !== bCust) return aCust - bCust;
      }
      if (moduleFilter && moduleFilter !== 'all') {
        const aMods = a.modules || (a.module_types ? a.module_types.split(',') : []);
        const bMods = b.modules || (b.module_types ? b.module_types.split(',') : []);
        const aMod = aMods.includes(moduleFilter) ? 0 : 1;
        const bMod = bMods.includes(moduleFilter) ? 0 : 1;
        if (aMod !== bMod) return aMod - bMod;
      }
      return 0;
    });
    return list.map((p: any) => ({
      value: String(p.project_id),
      label: `${p.project_name} (${p.project_code || 'PROJ'})`,
      subLabel: p.project_type_name ? `Type: ${p.project_type_name} • Modules: ${(p.modules || (p.module_types ? p.module_types.split(',') : [])).join(', ') || 'All'}` : undefined,
    }));
  }, [projects, formData.customer_id, moduleFilter]);

  // Quick Customer Submit
  const handleQuickCustomerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = quickCustomerData.customer_name.trim();
    if (!name || name.length < 2) {
      showError('Customer name is required (min 2 characters)');
      return;
    }

    if (quickCustomerData.email?.trim()) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(quickCustomerData.email.trim())) {
        showError('Please enter a valid email address');
        return;
      }
    }

    setIsCreatingCustomer(true);
    const chosenCurrencyId = quickCustomerData.currency_id
      ? Number(quickCustomerData.currency_id)
      : formData.currency_id
      ? Number(formData.currency_id)
      : undefined;

    const res = await apiRequest<Customer>('/customers', {
      method: 'POST',
      body: JSON.stringify({
        ...quickCustomerData,
        customer_name: name,
        email: quickCustomerData.email?.trim() || null,
        contact_number: quickCustomerData.contact_number?.trim() || null,
        contact_person: quickCustomerData.contact_person?.trim() || null,
        address: quickCustomerData.address?.trim() || null,
        currency_id: chosenCurrencyId,
        customer_code: quickCustomerData.customer_code?.trim() || `CUST-${Date.now().toString().slice(-4)}`,
      }),
    });

    setIsCreatingCustomer(false);
    if (res.success && res.data) {
      const newCustomer = res.data;
      showSuccess(`Customer "${newCustomer.customer_name}" created & selected`);
      setCustomers((prev) => [newCustomer, ...prev]);
      handleCustomerChange(newCustomer.customer_id);
      setIsQuickCustomerOpen(false);
      setQuickCustomerData({
        customer_name: '',
        customer_code: '',
        contact_person: '',
        email: '',
        contact_number: '',
        address: '',
        currency_id: '',
      });
    } else {
      showError(res.message || 'Failed to create customer');
    }
  };

  // Selected Format Template Object
  const selectedFormatTemplate = useMemo(() => {
    if (!formatTemplateId) return null;
    return formatTemplates.find((ft) => String(ft.id) === String(formatTemplateId)) || null;
  }, [formatTemplates, formatTemplateId]);

  // Apply selected Quotation Design Template for PDF layout/format only (does not overwrite discipline costing or vendor payment slabs)
  const applyFormatTemplate = useCallback((tplId: string, templateList: any[] = formatTemplates, force: boolean = false) => {
    if (!tplId) return;
    const matched = templateList.find((ft) => String(ft.id) === String(tplId));
    if (!matched) return;

    if (matched.project_type_id && (!formData.project_type_id || force)) {
      setFormData((prev) => ({ ...prev, project_type_id: String(matched.project_type_id) }));
      if (errors.project_type_id) setErrors((prev) => ({ ...prev, project_type_id: '' }));
    }
  }, [formatTemplates, formData.project_type_id, errors.project_type_id]);

  // Determine if Terms & Conditions are available in the selected template
  const isTermsSectionVisible = useMemo(() => {
    // If no format template is selected, standard terms section is available
    if (!formatTemplateId) return true;
    if (!selectedFormatTemplate) return false;

    // Check show_terms_conditions flag
    if (selectedFormatTemplate.show_terms_conditions === 0 || selectedFormatTemplate.show_terms_conditions === false) {
      return false;
    }

    // Check sections_config if present
    let secConfig = selectedFormatTemplate.sections_config;
    if (typeof secConfig === 'string') {
      try { secConfig = JSON.parse(secConfig); } catch (e) { secConfig = null; }
    }
    if (Array.isArray(secConfig)) {
      const termsSec = secConfig.find((s: any) => s.type === 'terms_conditions');
      if (termsSec && termsSec.visible === false) {
        return false;
      }
    }

    // Check default_terms (still allow adding custom/master terms if enabled)
    return true;
  }, [formatTemplateId, selectedFormatTemplate]);

  // Determine if Payment Slabs are visible in the selected template
  const isPaymentSlabsSectionVisible = useMemo(() => {
    if (quotationType !== 'discipline' && quotationType !== 'combined' && quotationType !== 'labour' && quotationType !== 'materials') return false;
    if (!formatTemplateId) return true;
    if (!selectedFormatTemplate) return true;
    if (selectedFormatTemplate.show_payment_slabs === 0 || selectedFormatTemplate.show_payment_slabs === false) {
      return false;
    }
    let secConfig = selectedFormatTemplate.sections_config;
    if (typeof secConfig === 'string') {
      try { secConfig = JSON.parse(secConfig); } catch (e) { secConfig = null; }
    }
    if (Array.isArray(secConfig)) {
      const slabsSec = secConfig.find((s: any) => s.type === 'payment_milestones');
      if (slabsSec && slabsSec.visible === false) {
        return false;
      }
    }
    return true;
  }, [quotationType, formatTemplateId, selectedFormatTemplate]);

  // When customer changes, load mapped quotation format template (Discipline only)
  useEffect(() => {
    if (formData.customer_id && (quotationType === 'discipline' || quotationType === 'combined' || quotationType === 'labour' || quotationType === 'materials')) {
      const formatModuleContext = quotationType === 'labour' ? 'labour' : quotationType === 'materials' ? 'materials' : 'discipline';
      apiRequest<any>(`/quotation-format-templates/customer/${formData.customer_id}?module_context=${formatModuleContext}`)
        .then((res) => {
          if (res.success && res.data && res.data.length > 0) {
            const mappedTpl = res.data[0];
            const tplId = String(mappedTpl.id);
            setFormatTemplateId(tplId);
            applyFormatTemplate(tplId, res.data, false);
          }
        })
        .catch(() => { });
    }
  }, [formData.customer_id, quotationType, applyFormatTemplate]);

  const handleAddDisciplineItem = () => {
    const newItem: QuotationWbsItem = {
      id: `disc_item_${Date.now()}_${Math.random()}`,
      discipline_name: 'Flooring',
      item_name: '',
      description: '',
      unit: 'Sq. Ft.',
      quantity: 1,
      rate: 0,
      amount: 0,
      start_date: formData.quotation_date || todayStr,
      end_date: '',
      labours: [],
      materials: [],
      contractors: [],
      equipment: [],
      other_expenses: [],
    };
    setWbsItems((prev) => [...prev, newItem]);
  };

  const handleAddSlab = () => {
    setPaymentSlabs((prev) => [
      ...prev,
      {
        id: `slab_${Date.now()}`,
        slab_name: `Milestone ${prev.length + 1}`,
        description: 'Progress milestone payment',
        type: 'percentage',
        percentage: 0,
        fixed_amount: 0,
        calculated_amount: 0,
      },
    ]);
  };

  const handleRemoveSlab = (id: string) => {
    setPaymentSlabs((prev) => prev.filter((s) => s.id !== id));
  };

  const handleUpdateSlab = (id: string, updates: Partial<{ slab_name: string; description: string; type: 'percentage' | 'fixed'; percentage: number; fixed_amount: number; calculated_amount: number }>) => {
    if (updates.percentage !== undefined) {
      const nextPct = Number(updates.percentage || 0);
      if (nextPct < 0) {
        showError('Slab percentage cannot be negative.');
        return;
      }
      const otherPct = paymentSlabs.reduce((sum, s) => sum + (s.id === id ? 0 : (s.type === 'percentage' ? Number(s.percentage || 0) : 0)), 0);
      if (otherPct + nextPct > 100.01) {
        showError(`Total payment slab percentage cannot exceed 100%. Maximum allowed for this slab is ${Math.max(0, Number((100 - otherPct).toFixed(2)))}%.`);
        return;
      }
    }
    setPaymentSlabs((prev) =>
      prev.map((s) => {
        if (s.id !== id) return s;
        const next = { ...s, ...updates };
        if (next.type === 'percentage') {
          next.calculated_amount = Math.round(((calculations.grandTotal * Number(next.percentage || 0)) / 100) * 100) / 100;
        } else {
          next.calculated_amount = Number(next.fixed_amount || 0);
        }
        return next;
      })
    );
  };

  const handleLoadStandardSlabs = () => {
    setPaymentSlabs([
      { id: `slab_${Date.now()}_1`, slab_name: 'Advance', description: 'Advance payment upon signing', type: 'percentage', percentage: 20, fixed_amount: 0, calculated_amount: Math.round(((calculations.grandTotal * 20) / 100) * 100) / 100 },
      { id: `slab_${Date.now()}_2`, slab_name: 'Booking', description: 'Booking & mobilization payment', type: 'percentage', percentage: 20, fixed_amount: 0, calculated_amount: Math.round(((calculations.grandTotal * 20) / 100) * 100) / 100 },
      { id: `slab_${Date.now()}_3`, slab_name: 'Work Progress', description: 'During execution milestones', type: 'percentage', percentage: 30, fixed_amount: 0, calculated_amount: Math.round(((calculations.grandTotal * 30) / 100) * 100) / 100 },
      { id: `slab_${Date.now()}_4`, slab_name: 'Completion', description: 'Completion payment', type: 'percentage', percentage: 20, fixed_amount: 0, calculated_amount: Math.round(((calculations.grandTotal * 20) / 100) * 100) / 100 },
      { id: `slab_${Date.now()}_5`, slab_name: 'Final', description: 'Final handover payment', type: 'percentage', percentage: 10, fixed_amount: 0, calculated_amount: Math.round(((calculations.grandTotal * 10) / 100) * 100) / 100 },
    ]);
  };

  const { confirm } = useConfirm();

  const handleProjectTypeChange = async (newTypeId: string) => {
    // 1. In Discipline mode, discipline scope items DO NOT depend on project type WBS trees.
    // They are independent scope line items and payment slabs. Never wipe them out!
    if (quotationType === 'discipline') {
      setFormData((prev) => ({ ...prev, project_type_id: newTypeId }));
      if (errors.project_type_id) setErrors((prev) => ({ ...prev, project_type_id: '' }));
      return;
    }

    // 2. If project_type_id was not previously selected (initial selection):
    // Never show warning or reset items!
    if (!formData.project_type_id) {
      setFormData((prev) => ({ ...prev, project_type_id: newTypeId }));
      if (errors.project_type_id) setErrors((prev) => ({ ...prev, project_type_id: '' }));
      return;
    }

    // 3. If actually changing an already selected project type and WBS templates were selected:
    if (formData.project_type_id !== newTypeId && selectedWbsTemplateIds.length > 0) {
      const isConfirmed = await confirm({
        title: 'Change Project Type',
        message: 'Changing the Project Type will reset your selected WBS Templates and tasks. Are you sure?',
        confirmText: 'Reset & Change',
        type: 'warning',
      });
      if (!isConfirmed) {
        return;
      }
      setSelectedWbsTemplateIds([]);
      setAvailableWbsNodes([]);
      setWbsItems([]);
    }
    setFormData((prev) => ({ ...prev, project_type_id: newTypeId }));
    if (errors.project_type_id) setErrors((prev) => ({ ...prev, project_type_id: '' }));
  };

  // Toggle WBS Template Selection
  const handleWbsTemplatesChange = async (newIds: (string | number)[]) => {
    const nextIds = newIds.map(Number);
    const removedIds = selectedWbsTemplateIds.filter((id) => !nextIds.includes(id));

    if (removedIds.length > 0) {
      const itemsToRemove = wbsItems.filter((item) => removedIds.includes(item.wbs_template_id as number));
      if (itemsToRemove.length > 0) {
        const isConfirmed = await confirm({
          title: 'Remove WBS Template',
          message: `You are about to remove a WBS Template that has ${itemsToRemove.length} WBS task(s) currently added to this quotation. Removing it will delete these tasks from the quotation. Are you sure?`,
          confirmText: 'Remove & Delete Tasks',
          type: 'danger',
        });
        if (!isConfirmed) {
          return; // Abort the change
        }
      }
      setAvailableWbsNodes((prev) => prev.filter((node) => !removedIds.includes(node.template_id)));
      setWbsItems((prev) => prev.filter((item) => !removedIds.includes(item.wbs_template_id as number)));
    }

    const addedIds = nextIds.filter((id) => !selectedWbsTemplateIds.includes(id));
    setSelectedWbsTemplateIds(nextIds);

    if (!formData.project_type_id) return;

    for (const templateId of addedIds) {
      const tplMeta = availableWbsTemplates.find((t) => (t.template_id || t.id) === templateId);
      const templateName = tplMeta ? tplMeta.template_name : 'WBS Template';

      const tRes = await apiRequest<any[]>(`/wbs-templates/${templateId}/project-types/${formData.project_type_id}/wbs`);
      if (tRes.success && tRes.data) {
        const nodes = tRes.data.map((n: any) => ({
          ...n,
          template_id: templateId,
          template_name: templateName
        }));
        setAvailableWbsNodes(prev => [...prev, ...nodes]);

        // Automatically add them to the quotation
        const newWbsItems = nodes.map((node: any, idx: number) => ({
          id: `wbs_${node.template_id}_${node.id}_${idx}`,
          wbs_id: node.id,
          wbs_template_id: node.template_id,
          wbs_template_name: node.template_name,
          discipline_name: node.wbs_name || 'WBS Task',
          start_date: (formData.quotation_date && formData.quotation_date >= todayStr) ? formData.quotation_date : todayStr,
          end_date: (formData.validity_date && formData.validity_date >= todayStr) ? formData.validity_date : '',
          labours: [{ id: `l_${Date.now()}_${idx}`, labour_name: '', labour_type: '', hours: 0, rate: 0, amount: 0 }],
          materials: [{ id: `m_${Date.now()}_${idx}`, material_name: '', quantity: 0, unit: 'Nos', rate: 0, amount: 0 }],
        }));
        setWbsItems(prev => [...prev, ...newWbsItems]);
      }
    }
  };

  const handleToggleWbsNode = (node: any) => {
    const existingIndex = wbsItems.findIndex(i => i.wbs_id === node.id && i.wbs_template_id === node.template_id);
    if (existingIndex >= 0) {
      // Remove
      setWbsItems(prev => prev.filter((_, idx) => idx !== existingIndex));
    } else {
      // Add
      const newItem: QuotationWbsItem = {
        id: `wbs_${node.template_id}_${node.id}`,
        wbs_id: node.id,
        wbs_template_id: node.template_id,
        wbs_template_name: node.template_name,
        discipline_name: node.wbs_name || 'WBS Task',
        start_date: (formData.quotation_date && formData.quotation_date >= todayStr) ? formData.quotation_date : todayStr,
        end_date: (formData.validity_date && formData.validity_date >= todayStr) ? formData.validity_date : '',
        labours: [{ id: `l_${Date.now()}_1`, labour_name: '', labour_type: '', hours: 0, rate: 0, amount: 0 }],
        materials: [{ id: `m_${Date.now()}_1`, material_name: '', quantity: 0, unit: 'Nos', rate: 0, amount: 0 }],
      };
      setWbsItems(prev => [...prev, newItem]);
    }
  };

  // Add Custom WBS Node
  const handleAddCustomWbs = () => {
    const newItem: QuotationWbsItem = {
      id: `custom_${Date.now()}`,
      wbs_id: null,
      wbs_template_id: null,
      wbs_template_name: 'Custom WBS',
      discipline_name: 'New Custom Task',
      start_date: (formData.quotation_date && formData.quotation_date >= todayStr) ? formData.quotation_date : todayStr,
      end_date: (formData.validity_date && formData.validity_date >= todayStr) ? formData.validity_date : '',
      labours: [{ id: `l_${Date.now()}_1`, labour_name: '', labour_type: '', hours: 0, rate: 0, amount: 0 }],
      materials: [{ id: `m_${Date.now()}_1`, material_name: '', quantity: 0, unit: 'Nos', rate: 0, amount: 0 }],
    };
    setWbsItems((prev) => [...prev, newItem]);
  };

  // Apply Labour Discipline Template
  const handleApplyLabourDisciplineTemplate = async (templateId: string | number, appendMode = false) => {
    if (!templateId) return;

    if (!appendMode && wbsItems.length > 0) {
      const isConfirmed = await confirm({
        title: 'Apply Labour Discipline Template',
        message: `Applying this template will populate standard disciplines and labour roles. Do you want to replace existing ${wbsItems.length} item(s)? (Use "+ Append Template" to add multiple templates.)`,
        confirmText: 'Replace & Apply',
        type: 'warning',
      });
      if (!isConfirmed) return;
    }

    setIsApplyingLabourTemplate(true);
    try {
      const res = await apiRequest<any>(`/labour-discipline-templates/${templateId}`);
      if (res.success && res.data && Array.isArray(res.data.items)) {
        const template = res.data;
        const items = template.items;

        // Group items by discipline_name
        const grouped: Record<string, any[]> = {};
        for (const it of items) {
          const dName = it.discipline_name || 'General Labour';
          if (!grouped[dName]) grouped[dName] = [];
          grouped[dName].push(it);
        }

        const qStartDate = (formData.quotation_date && formData.quotation_date >= todayStr) ? formData.quotation_date : todayStr;
        const qEndDate = (formData.validity_date && formData.validity_date >= todayStr) ? formData.validity_date : '';

        const newWbsItems: QuotationWbsItem[] = Object.entries(grouped).map(([discName, discItems], dIdx) => {
          const labours: WbsLabourItem[] = discItems.map((it: any, lIdx: number) => {
            const hours = Number(it.default_hours || 8) * (Number(it.crew_size) || 1);
            const rate = Number(it.default_rate || 0);
            const amount = Number(it.default_amount) || (hours * rate);
            return {
              id: `l_${Date.now()}_${dIdx}_${lIdx}`,
              labour_id: it.labour_id || null,
              labour_name: it.labour_role,
              labour_type: it.labour_type || 'direct_labour',
              hours: hours,
              rate: rate,
              amount: amount,
              start_date: qStartDate,
              end_date: qEndDate,
            };
          });

          const totalLabourAmount = labours.reduce((acc, l) => acc + (Number(l.amount) || 0), 0);

          return {
            id: `lab_disc_${templateId}_${dIdx}_${Date.now()}`,
            discipline_name: discName,
            item_name: `${discName} Workforce Gang`,
            description: `Workforce allocation from ${template.template_name}`,
            unit: 'Hours',
            quantity: 1,
            rate: totalLabourAmount,
            amount: totalLabourAmount,
            start_date: qStartDate,
            end_date: qEndDate,
            labours: labours,
            materials: [],
          };
        });

        setWbsItems((prev) => (appendMode ? [...prev, ...newWbsItems] : newWbsItems));
        if (!appendMode && (template.currency_id || template.tax_id || template.payment_terms || template.terms_conditions)) {
          setFormData((prev: any) => ({
            ...prev,
            ...(template.currency_id ? { currency_id: String(template.currency_id) } : {}),
            ...(template.tax_id ? { tax_id: String(template.tax_id) } : {}),
            ...(template.payment_terms ? { payment_terms: template.payment_terms } : {}),
            ...(template.terms_conditions ? { terms_conditions: template.terms_conditions } : {}),
          }));
        }
        showSuccess(`${appendMode ? 'Appended' : 'Applied'} ${items.length} labour crew roles across ${Object.keys(grouped).length} disciplines from "${template.template_name}"`);
      } else {
        showError(res.message || 'Failed to fetch template items');
      }
    } catch (err: any) {
      showError(err.message || 'Failed to apply template');
    } finally {
      setIsApplyingLabourTemplate(false);
    }
  };

  const handleUpdateWbsItem = (id: string, updates: Partial<QuotationWbsItem>) => {
    setWbsItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        return { ...item, ...updates };
      })
    );
  };

  const handleAddLabour = (wbsId: string) => {
    setWbsItems((prev) => prev.map((item) => {
      if (item.id !== wbsId) return item;
      return { ...item, labours: [...item.labours, { id: `l_${Date.now()}`, labour_name: '', labour_type: '', hours: 0, rate: 0, amount: 0 }] };
    }));
  };

  const handleUpdateLabour = (wbsId: string, labourId: string, field: string, val: any) => {
    setWbsItems((prev) => prev.map((item) => {
      if (item.id !== wbsId) return item;
      const updatedLabours = item.labours.map((l) => {
        if (l.id !== labourId) return l;
        const updated = { ...l, [field]: val };
        updated.amount = Number(updated.hours || 0) * Number(updated.rate || 0);
        return updated;
      });
      return { ...item, labours: updatedLabours };
    }));
  };

  const handleRemoveLabour = (wbsId: string, labourId: string) => {
    setWbsItems((prev) => prev.map((item) => {
      if (item.id !== wbsId) return item;
      return { ...item, labours: item.labours.filter((l) => l.id !== labourId) };
    }));
  };

  const handleAddMaterial = (wbsId: string) => {
    setWbsItems((prev) => prev.map((item) => {
      if (item.id !== wbsId) return item;
      return { ...item, materials: [...item.materials, { id: `m_${Date.now()}`, material_name: '', quantity: 0, unit: 'Nos', rate: 0, amount: 0 }] };
    }));
  };

  const handleAddEquipment = (wbsId: string, eqItem?: any) => {
    const defaultEq = eqItem || equipmentList.find(e => e.ownership_type === 'rented') || equipmentList[0];
    const unit = defaultEq?.rental_rate_unit ? (defaultEq.rental_rate_unit.charAt(0).toUpperCase() + defaultEq.rental_rate_unit.slice(1)) : 'Hours';
    const rate = defaultEq ? (Number(defaultEq.rental_rate) || Number(defaultEq.internal_hourly_rate) || 0) : 0;
    const name = defaultEq ? `[Equipment Rent] ${defaultEq.equipment_name} (${defaultEq.equipment_code})` : '[Equipment Rent]';

    setWbsItems((prev) => prev.map((item) => {
      if (item.id !== wbsId) return item;
      return {
        ...item,
        materials: [
          ...item.materials,
          {
            id: `m_${Date.now()}`,
            material_id: null,
            material_name: name,
            quantity: 1,
            unit: unit,
            rate: rate,
            amount: rate * 1,
            start_date: item.start_date || undefined,
            end_date: item.end_date || undefined,
          }
        ]
      };
    }));
  };

  const handleUpdateMaterial = (wbsId: string, materialId: string, field: string, val: any) => {
    setWbsItems((prev) => prev.map((item) => {
      if (item.id !== wbsId) return item;
      const updatedMaterials = item.materials.map((m) => {
        if (m.id !== materialId) return m;
        const updated = { ...m, [field]: val };
        updated.amount = Number(updated.quantity || 0) * Number(updated.rate || 0);
        return updated;
      });
      return { ...item, materials: updatedMaterials };
    }));
  };

  const handleRemoveMaterial = (wbsId: string, materialId: string) => {
    setWbsItems((prev) => prev.map((item) => {
      if (item.id !== wbsId) return item;
      return { ...item, materials: item.materials.filter((m) => m.id !== materialId) };
    }));
  };

  const handleRemoveWbsItem = (id: string) => {
    setWbsItems((prev) => prev.filter((item) => item.id !== id));
  };

  // --- Dynamic Project Costing Handlers ---
  const handleSelectSourceWbs = (wbsId: number) => {
    setSelectedSourceWbsId(wbsId);
    setSelectedSourceRecordIds({});
    const foundWbs = projectCostingSource?.wbs_list?.find((w: any) => w.project_wbs_id === wbsId);
    if (foundWbs && foundWbs.tasks && foundWbs.tasks.length > 0) {
      const firstTask = foundWbs.tasks[0];
      setSelectedSourceTaskId(firstTask.task_id);
      if (firstTask.available_costing_types && firstTask.available_costing_types.length > 0) {
        setSelectedCostingTypeTab(firstTask.available_costing_types[0]);
      } else {
        setSelectedCostingTypeTab('');
      }
    } else {
      setSelectedSourceTaskId(null);
      setSelectedCostingTypeTab('');
    }
  };

  const handleSelectSourceTask = (taskId: number) => {
    setSelectedSourceTaskId(taskId);
    setSelectedSourceRecordIds({});
    const currentWbs = projectCostingSource?.wbs_list?.find((w: any) => w.project_wbs_id === selectedSourceWbsId);
    const foundTask = currentWbs?.tasks?.find((t: any) => t.task_id === taskId);
    if (foundTask && foundTask.available_costing_types && foundTask.available_costing_types.length > 0) {
      setSelectedCostingTypeTab(foundTask.available_costing_types[0]);
    } else {
      setSelectedCostingTypeTab('');
    }
  };

  const handleToggleSourceRecord = (recId: string | number) => {
    const key = String(recId);
    setSelectedSourceRecordIds(prev => ({
      ...prev,
      [key]: !prev[key]
    }));
  };

  const handleToggleAllSourceRecords = (items: any[]) => {
    const allSelected = items.length > 0 && items.every(item => selectedSourceRecordIds[String(item.id || item.source_record_id)]);
    const nextState: Record<string, boolean> = { ...selectedSourceRecordIds };
    items.forEach(item => {
      const key = String(item.id || item.source_record_id);
      nextState[key] = !allSelected;
    });
    setSelectedSourceRecordIds(nextState);
  };

  const handleImportSelectedCostingToQuotation = () => {
    const currentWbs = projectCostingSource?.wbs_list?.find((w: any) => w.project_wbs_id === selectedSourceWbsId);
    const currentTask = currentWbs?.tasks?.find((t: any) => t.task_id === selectedSourceTaskId);
    if (!currentWbs || !currentTask || !selectedCostingTypeTab) return;

    const sourceItems: any[] = currentTask[selectedCostingTypeTab] || [];
    const chosenItems = sourceItems.filter(item => selectedSourceRecordIds[String(item.id || item.source_record_id)]);

    if (chosenItems.length === 0) {
      showWarning('Please select at least one record to add into Quotation.');
      return;
    }

    setWbsItems((prev) => {
      let targetIdx = prev.findIndex(item =>
        (item.wbs_id && item.wbs_id === currentWbs.project_wbs_id && item.discipline_name === currentTask.task_name) ||
        item.discipline_name === currentTask.task_name
      );

      let updatedList = [...prev];
      let targetItem: QuotationWbsItem;

      if (targetIdx >= 0) {
        targetItem = { ...updatedList[targetIdx] };
      } else {
        targetItem = {
          id: `wbs_auto_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
          wbs_id: currentWbs.project_wbs_id,
          wbs_template_id: null,
          wbs_template_name: currentWbs.wbs_name,
          discipline_name: currentTask.task_name,
          start_date: currentTask.start_date || '',
          end_date: currentTask.end_date || '',
          labours: [],
          materials: [],
          contractors: [],
          equipment: [],
          other_expenses: []
        };
        targetIdx = updatedList.length;
        updatedList.push(targetItem);
      }

      targetItem.labours = targetItem.labours ? [...targetItem.labours] : [];
      targetItem.materials = targetItem.materials ? [...targetItem.materials] : [];
      targetItem.contractors = targetItem.contractors ? [...targetItem.contractors] : [];
      targetItem.equipment = targetItem.equipment ? [...targetItem.equipment] : [];
      targetItem.other_expenses = targetItem.other_expenses ? [...targetItem.other_expenses] : [];

      if (selectedCostingTypeTab === 'labour') {
        chosenItems.forEach(item => {
          const newLabour: WbsLabourItem = {
            id: `lab_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
            labour_id: item.labour_type === 'employee' ? null : (item.labour_id || null),
            labour_name: item.name || 'Labour Worker',
            labour_type: item.labour_type || 'Skilled',
            hours: Number(item.hours || 8),
            rate: Number(item.rate || 0),
            amount: Number(item.amount || (Number(item.hours || 8) * Number(item.rate || 0))),
            start_date: item.start_date || undefined,
            end_date: item.end_date || undefined,
          };
          targetItem.labours.push(newLabour);
        });
      } else if (selectedCostingTypeTab === 'contractor') {
        chosenItems.forEach(item => {
          const newContractor: WbsContractorItem = {
            id: `ctr_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
            contractor_id: item.labour_id || null,
            contractor_name: item.contractor_name || 'Subcontractor',
            work_description: item.work_description || 'Contractor Work Execution',
            quantity: Number(item.quantity || 1),
            rate: Number(item.rate || 0),
            amount: Number(item.amount || (Number(item.quantity || 1) * Number(item.rate || 0))),
            start_date: item.start_date || undefined,
            end_date: item.end_date || undefined,
          };
          targetItem.contractors!.push(newContractor);
        });
      } else if (selectedCostingTypeTab === 'material') {
        chosenItems.forEach(item => {
          const newMat: WbsMaterialItem = {
            id: `mat_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
            material_id: item.material_id || null,
            material_name: item.material_name || 'Material Item',
            unit: item.unit || 'Nos',
            quantity: Number(item.quantity || 1),
            rate: Number(item.rate || 0),
            amount: Number(item.amount || (Number(item.quantity || 1) * Number(item.rate || 0))),
            start_date: item.start_date || undefined,
            end_date: item.end_date || undefined,
          };
          targetItem.materials.push(newMat);
        });
      } else if (selectedCostingTypeTab === 'equipment') {
        chosenItems.forEach(item => {
          const newEq: WbsEquipmentItem = {
            id: `eq_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
            equipment_id: item.equipment_id || null,
            equipment_name: item.equipment_name || 'Equipment',
            usage_duration: Number(item.usage_duration || 1),
            rate: Number(item.rate || 0),
            amount: Number(item.amount || (Number(item.usage_duration || 1) * Number(item.rate || 0))),
            start_date: item.start_date || undefined,
            end_date: item.end_date || undefined,
            remarks: item.remarks || '',
          };
          targetItem.equipment!.push(newEq);
        });
      } else if (selectedCostingTypeTab === 'other_expenses') {
        chosenItems.forEach(item => {
          const newOth: WbsOtherExpenseItem = {
            id: `oth_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
            expense_category: item.expense_category || 'Other Expense',
            description: item.description || '',
            quantity: Number(item.quantity || 1),
            rate: Number(item.rate || 0),
            amount: Number(item.amount || (Number(item.quantity || 1) * Number(item.rate || 0))),
            start_date: item.start_date || undefined,
            end_date: item.end_date || undefined,
          };
          targetItem.other_expenses!.push(newOth);
        });
      }

      updatedList[targetIdx] = targetItem;
      return updatedList;
    });

    showSuccess(`Added ${chosenItems.length} ${selectedCostingTypeTab} item(s) to "${currentTask.task_name}" in Quotation.`);
    setSelectedSourceRecordIds({});
  };

  const handleRemoveContractor = (wbsItemId: string, contractorId: string) => {
    setWbsItems(prev => prev.map(item => {
      if (item.id !== wbsItemId) return item;
      return {
        ...item,
        contractors: (item.contractors || []).filter(c => c.id !== contractorId)
      };
    }));
  };

  const handleUpdateContractor = (wbsItemId: string, contractorId: string, field: keyof WbsContractorItem, value: any) => {
    setWbsItems(prev => prev.map(item => {
      if (item.id !== wbsItemId) return item;
      return {
        ...item,
        contractors: (item.contractors || []).map(c => {
          if (c.id !== contractorId) return c;
          const updated = { ...c, [field]: value };
          if (field === 'quantity' || field === 'rate') {
            updated.amount = Number(updated.quantity || 0) * Number(updated.rate || 0);
          }
          return updated;
        })
      };
    }));
  };

  const handleRemoveEquipment = (wbsItemId: string, eqId: string) => {
    setWbsItems(prev => prev.map(item => {
      if (item.id !== wbsItemId) return item;
      return {
        ...item,
        equipment: (item.equipment || []).filter(eq => eq.id !== eqId)
      };
    }));
  };

  const handleUpdateEquipment = (wbsItemId: string, eqId: string, field: keyof WbsEquipmentItem, value: any) => {
    setWbsItems(prev => prev.map(item => {
      if (item.id !== wbsItemId) return item;
      return {
        ...item,
        equipment: (item.equipment || []).map(eq => {
          if (eq.id !== eqId) return eq;
          const updated = { ...eq, [field]: value };
          if (field === 'usage_duration' || field === 'rate') {
            updated.amount = Number(updated.usage_duration || 0) * Number(updated.rate || 0);
          }
          return updated;
        })
      };
    }));
  };

  const handleRemoveOtherExpense = (wbsItemId: string, othId: string) => {
    setWbsItems(prev => prev.map(item => {
      if (item.id !== wbsItemId) return item;
      return {
        ...item,
        other_expenses: (item.other_expenses || []).filter(oth => oth.id !== othId)
      };
    }));
  };

  const handleUpdateOtherExpense = (wbsItemId: string, othId: string, field: keyof WbsOtherExpenseItem, value: any) => {
    setWbsItems(prev => prev.map(item => {
      if (item.id !== wbsItemId) return item;
      return {
        ...item,
        other_expenses: (item.other_expenses || []).map(oth => {
          if (oth.id !== othId) return oth;
          const updated = { ...oth, [field]: value };
          if (field === 'quantity' || field === 'rate') {
            updated.amount = Number(updated.quantity || 0) * Number(updated.rate || 0);
          }
          return updated;
        })
      };
    }));
  };

  // Toggle Terms Template
  const handleTermsTemplatesChange = (newIds: (string | number)[]) => {
    const nextIds = newIds.map(Number);
    const removedIds = selectedTermsTemplateIds.filter((id) => !nextIds.includes(id));

    if (removedIds.length > 0) {
      setTermsSnapshots((prev) => prev.filter((t) => !removedIds.includes(t.template_id as number)));
    }

    const addedIds = nextIds.filter((id) => !selectedTermsTemplateIds.includes(id));
    setSelectedTermsTemplateIds(nextIds);

    for (const templateId of addedIds) {
      const template = termsTemplates.find(t => t.template_id === templateId);
      if (!template) continue;

      let clauses: TermsSnapshotItem[] = [];
      if (template.items && template.items.length > 0) {
        clauses = template.items.map((item: any, i: number) => ({
          template_id: template.template_id,
          template_name: template.template_name,
          title: item.title || `Clause ${i + 1}`,
          description: item.description || '',
          sort_order: item.sort_order || i + 1,
          is_mandatory: false,
        }));
      } else {
        clauses = [
          {
            template_id: template.template_id,
            template_name: template.template_name,
            title: template.template_name,
            description: template.terms_content || (template as any).description || '',
            sort_order: 1,
            is_mandatory: false,
          },
        ];
      }
      setTermsSnapshots((prev) => [...prev, ...clauses]);
    }
  };

  // Add Custom Term
  const handleAddCustomTerm = () => {
    setTermsSnapshots((prev) => [
      ...prev,
      {
        template_id: null,
        template_name: 'Custom',
        title: 'New Condition',
        description: 'Specify contractual condition or terms...',
        sort_order: prev.length + 1,
        is_mandatory: false,
      },
    ]);
  };

  const handleUpdateTerm = (idx: number, field: string, val: any) => {
    setTermsSnapshots((prev) => {
      const next = [...prev];
      next[idx] = { ...next[idx], [field]: val };
      return next;
    });
  };

  const handleRemoveTerm = (idx: number) => {
    setTermsSnapshots((prev) => prev.filter((_, i) => i !== idx));
  };

  // Document Upload Handling
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    Array.from(files).forEach((file) => {
      const reader = new FileReader();
      reader.onload = (loadEvt) => {
        const base64 = loadEvt.target?.result as string;
        setDocumentsList((prev) => [
          ...prev,
          {
            id: `doc_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
            file_name: file.name,
            file_size: file.size,
            mime_type: file.type,
            file_base64: base64,
            uploaded_at: new Date().toISOString(),
          },
        ]);
      };
      reader.readAsDataURL(file);
    });

    e.target.value = '';
  };

  const handleRemoveDocument = (id: string) => {
    setDocumentsList((prev) => prev.filter((doc) => doc.id !== id));
  };

  // Validate Form
  const validate = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (!formData.customer_id) {
      newErrors.customer_id = 'Please select or add a Customer';
    }

    if (projectMode === 'existing' && !formData.project_id) {
      newErrors.project_id = 'Please select a Project or switch to "+ New Project"';
    } else if (projectMode === 'new' && !formData.new_project_name.trim()) {
      newErrors.new_project_name = 'Please enter a name for the new project';
    } else if (projectMode === 'existing' && formData.project_id) {
      const selectedProj: any = projects.find((p: any) => String(p.project_id) === formData.project_id);
      if (selectedProj?.customer_management_type === 'multiple_customers' && projectAllocations.length > 0 && !formData.allocation_id && !formData.project_customer_id) {
        newErrors.allocation_id = 'Please select an Allocation / Unit for this Multi-Customer project';
      }
    }

    if (!formData.project_type_id && quotationType !== 'discipline') {
      newErrors.project_type_id = 'Please select a Project Type';
    }

    if (!formData.quotation_date) {
      newErrors.quotation_date = 'Quotation Date is compulsory';
    } else if (formData.quotation_date < todayStr) {
      newErrors.quotation_date = 'Quotation Date cannot be a past date';
    }

    if (formatTemplates.length > 0 && !formatTemplateId) {
      newErrors.format_template_id = 'Please select a Quotation Design Template (compulsory for PDF preview & download)';
    }

    if (wbsItems.length === 0) {
      newErrors.wbs = 'Please select at least one Discipline Template or add a Custom Discipline item';
    } else {
      for (const item of wbsItems) {
        if (item.start_date && item.start_date < todayStr) {
          newErrors.wbs = `WBS "${item.discipline_name}": Start Date cannot be a past date`;
          break;
        }
        if (item.end_date && item.start_date && item.end_date < item.start_date) {
          newErrors.wbs = `WBS "${item.discipline_name}": End Date cannot be earlier than Start Date`;
          break;
        }
        let labourDateError = false;
        for (const l of item.labours) {
          if (l.start_date && l.start_date < todayStr) {
            newErrors.wbs = `WBS "${item.discipline_name}": Labour Start Date cannot be a past date`;
            labourDateError = true;
            break;
          }
          if (l.end_date && l.start_date && l.end_date < l.start_date) {
            newErrors.wbs = `WBS "${item.discipline_name}": Labour End Date cannot be earlier than Start Date`;
            labourDateError = true;
            break;
          }
        }
        if (labourDateError) break;

        let matDateError = false;
        for (const m of item.materials) {
          if (m.start_date && m.start_date < todayStr) {
            newErrors.wbs = `WBS "${item.discipline_name}": Material Start Date cannot be a past date`;
            matDateError = true;
            break;
          }
          if (m.end_date && m.start_date && m.end_date < m.start_date) {
            newErrors.wbs = `WBS "${item.discipline_name}": Material End Date cannot be earlier than Start Date`;
            matDateError = true;
            break;
          }
        }
        if (matDateError) break;
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // Handle Submit (Draft, Submit, or Save & Send Email)
  const handleSubmit = async (targetStatus: 'draft' | 'pending_approval' | 'approved', sendEmail: boolean = false) => {
    if (!validate()) {
      showError('Please resolve the highlighted compulsory fields.');
      return;
    }

    setIsSubmitting(true);

    try {
      // Build disciplines list
      const disciplinesPayload: any[] = [];

      wbsItems.forEach((item) => {
        const totalLabourHours = (item.labours || []).reduce((sum, l) => sum + Number(l.hours || 0), 0);
        const totalLabourAmount = (item.labours || []).reduce((sum, l) => sum + Number(l.amount || (Number(l.hours || 0) * Number(l.rate || 0))), 0);
        const avgLabourRate = totalLabourHours > 0 ? totalLabourAmount / totalLabourHours : 0;

        const totalMaterialQty = (item.materials || []).reduce((sum, m) => sum + Number(m.quantity || 0), 0);
        const totalMaterialAmount = (item.materials || []).reduce((sum, m) => sum + Number(m.amount || (Number(m.quantity || 0) * Number(m.rate || 0))), 0);
        const avgMaterialRate = totalMaterialQty > 0 ? totalMaterialAmount / totalMaterialQty : 0;

        const totalContractorAmount = (item.contractors || []).reduce((sum, c) => sum + Number(c.amount || (Number(c.quantity || 1) * Number(c.rate || 0))), 0);
        const totalEquipmentAmount = (item.equipment || []).reduce((sum, eq) => sum + Number(eq.amount || (Number(eq.usage_duration || 1) * Number(eq.rate || 0))), 0);
        const totalOtherAmount = (item.other_expenses || []).reduce((sum, oth) => sum + Number(oth.amount || (Number(oth.quantity || 1) * Number(oth.rate || 0))), 0);

        const isSingleOrDiscipline = quotationType !== 'combined';
        const subcosts = isSingleOrDiscipline ? 0 : (totalLabourAmount + totalMaterialAmount + totalContractorAmount + totalEquipmentAmount + totalOtherAmount);
        const totalWbsAmount = subcosts > 0
          ? subcosts
          : Number(item.amount || (Number(item.quantity || 1) * Number(item.rate || 0)));

        const wbsType = isSingleOrDiscipline
          ? 'discipline'
          : ((item.labours && item.labours.length > 0 && item.materials && item.materials.length > 0)
            ? 'both'
            : (item.materials && item.materials.length > 0
              ? 'material'
              : (item.labours && item.labours.length > 0 ? 'labour' : 'discipline')));

        disciplinesPayload.push({
          wbs_id: item.wbs_id || null,
          wbs_template_id: item.wbs_template_id || null,
          wbs_template_name: item.wbs_template_name || null,
          discipline_name: item.discipline_name || 'WBS Task',
          start_date: item.start_date || null,
          end_date: item.end_date || null,
          wbs_type: wbsType,
          quantity: item.quantity !== undefined ? Number(item.quantity) : 1,
          rate: Number(item.rate || totalWbsAmount),
          amount: totalWbsAmount,
          unit: item.unit || 'Nos',
          module_type: quotationType === 'materials' ? 'materials' : (quotationType === 'labour' ? 'labour' : 'discipline'),
          labour_hours: isSingleOrDiscipline ? 0 : totalLabourHours,
          labour_rate: isSingleOrDiscipline ? 0 : avgLabourRate,
          labour_cost: isSingleOrDiscipline ? 0 : totalLabourAmount,
          material_quantity: isSingleOrDiscipline ? 0 : totalMaterialQty,
          material_rate: isSingleOrDiscipline ? 0 : avgMaterialRate,
          material_cost: isSingleOrDiscipline ? 0 : totalMaterialAmount,
          description: item.item_name ? (item.description ? `${item.item_name} - ${item.description}` : item.item_name) : (item.description || null),
          labours: isSingleOrDiscipline ? [] : (item.labours || []),
          materials: isSingleOrDiscipline ? [] : (item.materials || []),
          contractors: isSingleOrDiscipline ? [] : (item.contractors || []),
          equipment: isSingleOrDiscipline ? [] : (item.equipment || []),
          other_expenses: isSingleOrDiscipline ? [] : (item.other_expenses || [])
        });
      });

      if ((quotationType === 'discipline' || quotationType === 'combined' || quotationType === 'labour' || quotationType === 'materials') && paymentSlabs.length > 0) {
        const hasPctSlabs = paymentSlabs.some(s => s.type === 'percentage');
        const totalPct = paymentSlabs.reduce((sum, s) => sum + (s.type === 'percentage' ? Number(s.percentage || 0) : 0), 0);
        if (hasPctSlabs && (totalPct > 100.05 || Math.abs(totalPct - 100) > 0.05)) {
          showError(`Payment slab percentages must sum to 100% and cannot exceed 100%. Current sum: ${Number(totalPct.toFixed(2))}%`);
          setIsSubmitting(false);
          return;
        }
      }

      const payload = {
        quotation_code: formData.quotation_code.trim() || undefined,
        customer_id: Number(formData.customer_id),
        project_id: projectMode === 'existing' && formData.project_id ? Number(formData.project_id) : null,
        project_customer_id: projectMode === 'existing' && formData.project_customer_id ? Number(formData.project_customer_id) : null,
        allocation_id: projectMode === 'existing' && formData.allocation_id ? Number(formData.allocation_id) : null,
        new_project_name: projectMode === 'new' ? formData.new_project_name.trim() : null,
        project_type_id: Number(formData.project_type_id),
        quotation_type: quotationType,
        format_template_id: formatTemplateId ? Number(formatTemplateId) : null,
        discipline_item_template_id: null,
        payment_slabs: (quotationType === 'discipline' || quotationType === 'combined' || quotationType === 'labour' || quotationType === 'materials')
          ? paymentSlabs.map((s, idx) => {
            const pct = s.type === 'percentage' ? Number(s.percentage || 0) : null;
            const calcAmt = pct != null
              ? Math.round(((calculations.grandTotal * pct) / 100) * 100) / 100
              : Number(s.fixed_amount || s.calculated_amount || 0);
            const baseAmt = pct != null
              ? Math.round(((calculations.netSubtotal * pct) / 100) * 100) / 100
              : calcAmt;
            const discAmt = pct != null
              ? Math.round(((calculations.discountAmount * pct) / 100) * 100) / 100
              : 0;
            const taxAmt = pct != null
              ? Math.round(((calculations.totalTaxAmount * pct) / 100) * 100) / 100
              : 0;
            return {
              slab_name: s.slab_name,
              description: s.description,
              percentage: pct,
              fixed_amount: s.type === 'fixed' ? Number(s.fixed_amount) : null,
              calculated_amount: calcAmt,
              base_amount: baseAmt,
              discount_amount: discAmt,
              tax_amount: taxAmt,
              sort_order: idx + 1,
              module_type: 'discipline',
            };
          })
          : [],
        currency_id: Number(formData.currency_id || selectedCurrency.currency_id),
        exchange_rate: Number(formData.exchange_rate || 1),
        quotation_date: formData.quotation_date,
        validity_date: formData.validity_date || null,
        description: formData.description.trim() || null,
        discount_amount: calculations.discountAmount,
        subtotal_amount: calculations.netSubtotal,
        tax_amount: calculations.totalTaxAmount,
        total_amount: calculations.grandTotal,
        status: targetStatus,
        planning_required: formData.planning_required,
        selected_wbs_templates: selectedWbsTemplateIds.map((id) => {
          const t = wbsTemplates.find((wt) => (wt.template_id || wt.id) === id);
          return { template_id: id, template_name: t?.template_name || '' };
        }),
        taxes: selectedTaxes.map((tax) => ({
          tax_id: tax.tax_id,
          tax_name: tax.tax_name,
          tax_code: tax.tax_code,
          tax_type: tax.tax_type,
          tax_percentage: Number(tax.tax_percentage),
        })),
        terms_snapshots: termsSnapshots,
        documents: documentsList,
        disciplines: disciplinesPayload,
      };

      const currentId = activeQuotationId || quotationId;
      const endpoint = currentId ? `/quotations/${currentId}` : '/quotations';
      const method = currentId ? 'PUT' : 'POST';

      const res = await apiRequest<any>(endpoint, {
        method,
        body: JSON.stringify(payload),
      });

      if (res.success && res.data) {
        const qId = res.data.quotation_id || currentId;
        if (qId) setActiveQuotationId(qId);
        if (sendEmail && qId) {
          try {
            await apiRequest(`/quotations/${qId}/send-email`, { method: 'POST' });
            showSuccess(currentId ? 'Quotation updated and sent via email!' : 'Quotation created and sent via email!');
          } catch (e: any) {
            showSuccess(currentId ? 'Quotation updated successfully!' : 'Quotation saved successfully!');
          }
        } else {
          showSuccess(
            currentId
              ? 'Quotation updated successfully!'
              : targetStatus === 'approved'
                ? 'Quotation created & approved successfully!'
                : 'Quotation saved successfully!'
          );
        }
        onBack();
      } else {
        showError(res.message || 'Failed to save quotation');
      }
    } catch (err: any) {
      showError(err.message || 'An error occurred while saving the quotation');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePreviewOrDownloadPdf = async (mode: 'preview' | 'download') => {
    if (!formatTemplateId) {
      setErrors((prev) => ({
        ...prev,
        format_template_id: 'Please select a Quotation Design Template first.',
      }));
      showError('Quotation Design Template is compulsory for Preview & Download.');
      return;
    }

    let targetId = activeQuotationId || quotationId;
    if (!targetId) {
      if (!validate()) {
        showError('Please fill all compulsory fields before previewing/downloading PDF.');
        return;
      }
      setPdfLoading(true);
      try {
        const disciplinesPayload = wbsItems.map((item) => {
          const totalWbsAmount = Number(item.amount || (Number(item.quantity || 1) * Number(item.rate || 0)));
          return {
            wbs_id: item.wbs_id || null,
            wbs_template_id: item.wbs_template_id || null,
            wbs_template_name: item.wbs_template_name || null,
            discipline_name: item.discipline_name || 'WBS Task',
            start_date: item.start_date || null,
            end_date: item.end_date || null,
            wbs_type: 'discipline',
            quantity: item.quantity !== undefined ? Number(item.quantity) : 1,
            rate: Number(item.rate || totalWbsAmount),
            amount: totalWbsAmount,
            unit: item.unit || 'Nos',
            module_type: quotationType === 'materials' ? 'materials' : (quotationType === 'labour' ? 'labour' : 'discipline'),
            labour_hours: 0,
            labour_rate: 0,
            labour_cost: 0,
            material_quantity: 0,
            material_rate: 0,
            material_cost: 0,
            description: item.item_name ? (item.description ? `${item.item_name} - ${item.description}` : item.item_name) : (item.description || null),
            labours: [],
            materials: [],
            contractors: [],
            equipment: [],
            other_expenses: [],
          };
        });

        const draftPayload: any = {
          quotation_code: formData.quotation_code.trim() || undefined,
          customer_id: Number(formData.customer_id),
          project_id: projectMode === 'existing' ? Number(formData.project_id) : undefined,
          new_project_name: projectMode === 'new' ? formData.new_project_name.trim() : undefined,
          project_type_id: formData.project_type_id ? Number(formData.project_type_id) : null,
          quotation_type: quotationType,
          format_template_id: Number(formatTemplateId),
          currency_id: Number(formData.currency_id || selectedCurrency.currency_id),
          exchange_rate: Number(formData.exchange_rate || 1),
          quotation_date: formData.quotation_date,
          validity_date: formData.validity_date || null,
          description: formData.description.trim() || null,
          discount_amount: calculations.discountAmount,
          subtotal_amount: calculations.netSubtotal,
          tax_amount: calculations.totalTaxAmount,
          total_amount: calculations.grandTotal,
          status: 'draft',
          planning_required: formData.planning_required,
          taxes: selectedTaxes.map((tax) => ({
            tax_id: tax.tax_id,
            tax_name: tax.tax_name,
            tax_code: tax.tax_code,
            tax_type: tax.tax_type,
            tax_percentage: Number(tax.tax_percentage),
          })),
          terms_snapshots: termsSnapshots,
          documents: documentsList,
          disciplines: disciplinesPayload,
        };

        const saveRes = await apiRequest<any>('/quotations', {
          method: 'POST',
          body: JSON.stringify(draftPayload),
        });
        if (!saveRes.success || !saveRes.data?.quotation_id) {
          showError(saveRes.message || 'Could not save draft for PDF generation');
          setPdfLoading(false);
          return;
        }
        targetId = Number(saveRes.data.quotation_id);
        setActiveQuotationId(targetId);
      } catch (err: any) {
        showError(err.message || 'Failed to save draft for PDF');
        setPdfLoading(false);
        return;
      }
    }

    setPdfLoading(true);
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('auth_token');
      const response = await fetch(
        `${API_BASE_URL}/quotations/${targetId}/pdf?template_id=${encodeURIComponent(formatTemplateId)}`,
        { headers: token ? { Authorization: `Bearer ${token}` } : {} }
      );
      if (!response.ok) throw new Error('Failed to generate PDF');
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);

      if (mode === 'download') {
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = `Quotation_${formData.quotation_code || targetId}.pdf`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
        showSuccess('Quotation PDF downloaded using selected template format.');
      } else {
        if (pdfPreviewUrl) URL.revokeObjectURL(pdfPreviewUrl);
        setPdfPreviewUrl(blobUrl);
        setIsPdfModalOpen(true);
      }
    } catch (err: any) {
      showError(err.message || 'Error generating Quotation PDF');
    } finally {
      setPdfLoading(false);
    }
  };

  if (isLoading) {
    return (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: '60vh',
          gap: '1rem',
          color: 'var(--text-secondary)',
        }}
      >
        <div className="spinner" />
        <p>Loading quotation workspace...</p>
      </div>
    );
  }

  return (
    <div style={{ paddingBottom: '5rem' }}>
      {/* ── TOP HEADER / ACTION BAR ────────────────────────────────────── */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '1rem',
          marginBottom: '1.5rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <Button
            variant="secondary"
            onClick={onBack}
            style={{
              padding: '0.45rem 0.8rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
            }}
          >
            <ArrowLeft size={16} /> Back to Quotations
          </Button>
          <div>
            <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <FileText size={24} color="var(--accent-primary)" />
              {isEditMode ? `Edit Quotation (${formData.quotation_code || `#${quotationId}`})` : 'Create New Quotation'}
            </h1>
            <p className="page-subtitle" style={{ color: 'var(--text-muted)' }}>
              Configure client, combined WBS items, terms, documents, and real-time financial estimates
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
          <Button variant="secondary" onClick={onBack} disabled={isSubmitting || pdfLoading}>
            Cancel
          </Button>
          <Button
            variant="secondary"
            type="button"
            onClick={() => handlePreviewOrDownloadPdf('preview')}
            disabled={isSubmitting || pdfLoading}
            style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}
          >
            <Eye size={16} /> {pdfLoading ? 'Loading...' : 'Preview PDF'}
          </Button>
          <Button
            variant="secondary"
            type="button"
            onClick={() => handlePreviewOrDownloadPdf('download')}
            disabled={isSubmitting || pdfLoading}
            style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}
          >
            <Download size={16} /> Download PDF
          </Button>
          <Button
            variant="secondary"
            onClick={() => handleSubmit('draft')}
            disabled={isSubmitting}
            style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}
          >
            <Save size={16} /> Save Draft
          </Button>
          <Button
            variant="secondary"
            onClick={() => handleSubmit('pending_approval', true)}
            disabled={isSubmitting}
            style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', borderColor: '#3b82f6', color: '#3b82f6' }}
          >
            <Mail size={16} /> {isEditMode ? 'Update & Send Email' : 'Save & Send Email'}
          </Button>
          <Button
            variant="primary"
            onClick={() => handleSubmit('pending_approval')}
            disabled={isSubmitting}
            style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}
          >
            <Send size={16} /> {isEditMode ? 'Update & Submit' : 'Save & Submit'}
          </Button>
        </div>
      </div>

      {/* ── 4-STEP WIZARD PROGRESS TRACK ──────────────────────────────── */}
      <div
        className="glass-card"
        style={{
          padding: '0.75rem 1.25rem',
          marginBottom: '1.5rem',
          borderRadius: '12px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.75rem',
          background: 'var(--bg-card)',
          border: '1px solid var(--border-color)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          {[
            { step: 1, label: '1. Client & Project', icon: Building2 },
            { step: 2, label: `2. Discipline (${wbsItems.length})`, icon: Layers },
            ...((quotationType === 'discipline' || quotationType === 'labour' || quotationType === 'combined' || quotationType === 'materials') ? [{ step: 3, label: `3. Milestones (${paymentSlabs.length})`, icon: Calendar }] : []),
            { step: 4, label: '4. Terms & Review', icon: FileCheck },
          ].map(({ step, label, icon: Icon }) => {
            const isActive = activeStep === step;
            const isCompleted = activeStep > step;
            return (
              <button
                key={step}
                type="button"
                onClick={() => {
                  setActiveStep(step);
                  setShowAllSteps(false);
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  padding: '0.5rem 0.85rem',
                  borderRadius: '8px',
                  border: isActive ? '1.5px solid #4f46e5' : '1px solid var(--border-color)',
                  background: isActive
                    ? 'rgba(79, 70, 229, 0.12)'
                    : isCompleted
                      ? 'rgba(16, 185, 129, 0.08)'
                      : 'transparent',
                  color: isActive ? '#4f46e5' : isCompleted ? '#10b981' : 'var(--text-secondary)',
                  fontWeight: isActive ? 700 : 500,
                  fontSize: '0.84rem',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                <div
                  style={{
                    width: '22px',
                    height: '22px',
                    borderRadius: '50%',
                    background: isActive ? '#4f46e5' : isCompleted ? '#10b981' : 'var(--border-color)',
                    color: '#ffffff',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {isCompleted ? <Check size={12} /> : step}
                </div>
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* View All Sections Toggle */}
        <button
          type="button"
          onClick={() => setShowAllSteps(!showAllSteps)}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.35rem',
            padding: '0.45rem 0.75rem',
            borderRadius: '6px',
            border: '1px solid var(--border-color)',
            background: showAllSteps ? 'rgba(79, 70, 229, 0.08)' : 'transparent',
            color: showAllSteps ? '#4f46e5' : 'var(--text-secondary)',
            fontSize: '0.78rem',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          <span>{showAllSteps ? 'Switch to Step-by-Step' : 'Show All Sections'}</span>
        </button>
      </div>

      {/* ── RESPONSIVE MAIN CONTENT GRID ──────────────────────────────── */}
      <div className="quotation-form-layout">
        {/* ── LEFT COLUMN: MAIN FORM SECTIONS ────────────────────────── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>

          {/* ═══════════════════════════════════════════════════════════════ */}
          {/* STEP 1: CLIENT & PROJECT SETUP (SECTIONS 1 & 2)                */}
          {/* ═══════════════════════════════════════════════════════════════ */}
          {(showAllSteps || activeStep === 1) && (
            <>
              {/* 1. CUSTOMER & PROJECT SECTION */}
              <div className="glass-card" style={{ padding: '1.25rem' }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    fontSize: '1rem',
                    fontWeight: 600,
                    color: 'var(--text-primary)',
                    marginBottom: '1rem',
                    paddingBottom: '0.5rem',
                    borderBottom: '1px solid var(--border-color)',
                  }}
                >
                  <Building2 size={18} color="var(--accent-primary)" />
                  <span>1. Customer & Project Details</span>
                </div>

                {/* Quotation Type & Scope Selector */}
                <div style={{ marginBottom: '1.25rem', padding: '0.85rem', borderRadius: '8px', background: 'var(--bg-card)', border: '1px solid var(--border-color)' }}>
                  <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span>Quotation Work Scope & Type:</span>
                    <span style={{ fontSize: '0.75rem', fontWeight: 500, color: 'var(--text-secondary)' }}>Selected: <strong style={{ color: 'var(--accent-primary)', textTransform: 'uppercase' }}>{quotationType}</strong></span>
                  </div>
                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                    {(() => {
                      const selectedProj = formData.project_id ? projects.find(p => String(p.project_id) === formData.project_id) : null;
                      const projAllowedModules: string[] = selectedProj?.modules || (selectedProj?.module_types ? selectedProj.module_types.split(',') : []);

                      const allTypes = [
                        ...(isLabourEnabled ? [{ id: 'labour', label: '1. Labour Quotation' }] : []),
                        ...(isMaterialEnabled ? [{ id: 'materials', label: '2. Materials Quotation' }] : []),
                        ...(isDisciplineEnabled ? [{ id: 'discipline', label: '3. Discipline Quotation' }] : []),
                        ...(isEditMode && quotationType === 'combined' ? [{ id: 'combined', label: 'Combined (Legacy)' }] : []),
                      ];

                      return allTypes.filter((t) => {
                        if (projAllowedModules.length > 0 && t.id !== 'discipline') {
                          if (t.id === 'combined') {
                            return projAllowedModules.includes('labour') && projAllowedModules.includes('materials');
                          }
                          return projAllowedModules.includes(t.id);
                        }
                        return true;
                      }).map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            handleSelectQuotationType(t.id as any);
                          }}
                          style={{
                            padding: '0.45rem 0.9rem',
                            fontSize: '0.82rem',
                            fontWeight: 700,
                            borderRadius: '6px',
                            cursor: 'pointer',
                            border: quotationType === t.id ? '2px solid var(--accent-primary)' : '1px solid var(--border-color)',
                            background: quotationType === t.id ? 'var(--accent-primary)' : 'transparent',
                            color: quotationType === t.id ? '#ffffff' : 'var(--text-secondary)',
                            transition: 'all 0.15s ease',
                          }}
                        >
                          {t.label}
                        </button>
                      ));
                    })()}
                  </div>

                  {/* Unified Discipline Quotation Template (Design & Commercial Layout) */}
                  {(quotationType === 'discipline' || quotationType === 'combined' || quotationType === 'labour' || quotationType === 'materials') && (
                    <div style={{ marginTop: '0.85rem', paddingTop: '0.85rem', borderTop: '1px dashed var(--border-color)' }}>
                      <div>
                        <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.3rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                          <span>
                            Quotation Design Template (PDF Format &amp; Layout Only) <span style={{ color: 'var(--danger)' }}>*</span>
                          </span>
                          {formatTemplateId && (
                            <span style={{ fontSize: '0.72rem', color: '#4f46e5', fontWeight: 500 }}>
                              ✓ PDF Design Active
                            </span>
                          )}
                        </label>
                        <select
                          className="form-input"
                          value={formatTemplateId}
                          onChange={(e) => {
                            const val = e.target.value;
                            setFormatTemplateId(val);
                            if (errors.format_template_id) setErrors((prev) => ({ ...prev, format_template_id: '' }));
                            if (val) {
                              applyFormatTemplate(val, formatTemplates, true);
                              const matched = formatTemplates.find((ft) => String(ft.id) === val);
                              if (matched) {
                                showSuccess(`Selected PDF format template "${matched.template_name}"`);
                              }
                            }
                          }}
                          style={{
                            fontSize: '0.82rem',
                            width: '100%',
                            borderColor: errors.format_template_id ? 'var(--danger)' : undefined,
                          }}
                        >
                          <option value="">-- Select Quotation Design Template (Compulsory) --</option>
                          {formatTemplates.map((ft) => (
                            <option key={ft.id} value={String(ft.id)}>
                              {ft.template_name} {ft.project_type_name ? `[${ft.project_type_name}]` : ''} ({ft.layout_type?.toUpperCase()})
                            </option>
                          ))}
                        </select>
                        {errors.format_template_id && (
                          <span style={{ color: 'var(--danger)', fontSize: '0.75rem', marginTop: '0.25rem', display: 'block' }}>
                            {errors.format_template_id}
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                    gap: '1rem',
                  }}
                >
                  {/* Vendor Search */}
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.4rem', flexWrap: 'wrap', gap: '0.35rem' }}>
                      <label className="form-label" style={{ marginBottom: 0 }}>
                        Vendor <span style={{ color: 'var(--danger)' }}>*</span>
                      </label>
                    </div>
                    <SearchableSelect
                      options={customerOptions}
                      value={formData.customer_id}
                      onChange={(val) => handleCustomerChange(val)}
                      placeholder="Search vendor by name or code..."
                    />
                    {errors.customer_id && (
                      <span style={{ color: 'var(--danger)', fontSize: '0.75rem', marginTop: '0.25rem', display: 'block' }}>
                        {errors.customer_id}
                      </span>
                    )}
                  </div>

                  {/* Project Selection / New Project Toggle */}
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.4rem' }}>
                      <label className="form-label" style={{ marginBottom: 0 }}>
                        Project <span style={{ color: 'var(--danger)' }}>*</span>
                      </label>
                      <div style={{ display: 'flex', gap: '0.4rem' }}>
                        <button
                          type="button"
                          onClick={() => setProjectMode('existing')}
                          style={{
                            fontSize: '0.72rem',
                            padding: '0.15rem 0.45rem',
                            borderRadius: 'var(--radius-sm)',
                            border: '1px solid var(--border-color)',
                            background: projectMode === 'existing' ? 'var(--accent-primary)' : 'transparent',
                            color: projectMode === 'existing' ? '#ffffff' : 'var(--text-muted)',
                            cursor: 'pointer',
                          }}
                        >
                          Existing
                        </button>
                        <button
                          type="button"
                          onClick={() => setProjectMode('new')}
                          style={{
                            fontSize: '0.72rem',
                            padding: '0.15rem 0.45rem',
                            borderRadius: 'var(--radius-sm)',
                            border: '1px solid var(--border-color)',
                            background: projectMode === 'new' ? 'var(--accent-primary)' : 'transparent',
                            color: projectMode === 'new' ? '#ffffff' : 'var(--text-muted)',
                            cursor: 'pointer',
                          }}
                        >
                          + New
                        </button>
                      </div>
                    </div>

                    {projectMode === 'existing' ? (
                      <>
                        <SearchableSelect
                          options={projectOptions}
                          value={formData.project_id}
                          onChange={async (val) => {
                            const projVal = String(val || '');
                            setFormData((prev) => ({
                              ...prev,
                              project_id: projVal,
                              allocation_id: '',
                              project_customer_id: '',
                            }));
                            if (errors.project_id || errors.allocation_id) {
                              setErrors((prev) => ({ ...prev, project_id: '', allocation_id: '' }));
                            }
                            if (projVal) {
                              const sp: any = projects.find(p => String(p.project_id) === projVal);
                              if (sp) {
                                if (sp.currency_id) {
                                  setFormData(prev => ({ ...prev, currency_id: String(sp.currency_id) }));
                                }
                                if (sp.project_type_id && !formData.project_type_id) {
                                  setFormData(prev => ({ ...prev, project_type_id: String(sp.project_type_id) }));
                                }
                                if (sp.customer_management_type !== 'multiple_customers' && sp.customer_id && !formData.customer_id) {
                                  setFormData(prev => ({ ...prev, customer_id: String(sp.customer_id) }));
                                }
                                try {
                                  const pDetails = await apiRequest<any>(`/projects/${projVal}`);
                                  if (pDetails.success && pDetails.data) {
                                    if (pDetails.data.currency_id) {
                                      setFormData(prev => ({ ...prev, currency_id: String(pDetails.data.currency_id) }));
                                    }
                                    if (pDetails.data.taxes && pDetails.data.taxes.length > 0) {
                                      setSelectedTaxIds(pDetails.data.taxes.map((t: any) => t.tax_id));
                                    }
                                    const pMods = pDetails.data.modules || sp.modules || (sp.module_types ? sp.module_types.split(',') : []);
                                    if (moduleFilter && moduleFilter !== 'all') {
                                      if (quotationType !== moduleFilter) {
                                        setQuotationType(moduleFilter as any);
                                      }
                                    } else if (pMods.length > 0 && !pMods.includes(quotationType)) {
                                      setQuotationType(pMods[0] as any);
                                    }
                                  }
                                } catch (_e) { }
                              }
                            }
                          }}
                          placeholder="Search existing project..."
                        />
                        {errors.project_id && (
                          <span style={{ color: 'var(--danger)', fontSize: '0.75rem', marginTop: '0.25rem', display: 'block' }}>
                            {errors.project_id}
                          </span>
                        )}
                        {(() => {
                          const sp: any = projects.find(p => String(p.project_id) === formData.project_id);
                          if (!sp || sp.customer_management_type !== 'multiple_customers') return null;
                          const allocOptions: SearchableOption[] = projectAllocations.map((a: any) => ({
                            value: String(a.id),
                            label: `${a.allocation_code} — ${a.allocation_name}${a.customer_name ? ` (${a.customer_name})` : ' (Unassigned)'}`,
                            subLabel: [
                              a.category_label || a.category_name,
                              a.quantity_or_size ? `${a.quantity_or_size} ${a.unit_symbol || ''}` : null,
                              `Status: ${String(a.status || 'available').toUpperCase()}`,
                            ].filter(Boolean).join(' • '),
                          }));
                          if (projectAllocations.length === 0) return null;
                          const chosenAlloc = projectAllocations.find((a: any) => String(a.id) === formData.allocation_id);
                          return (
                            <div style={{ marginTop: '0.75rem', padding: '0.75rem', background: 'rgba(99, 102, 241, 0.06)', border: '1px solid rgba(99, 102, 241, 0.25)', borderRadius: 'var(--radius-sm)' }}>
                              <label className="form-label" style={{ marginBottom: '0.35rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <span>
                                  Project Allocation / Deliverable (Optional)
                                </span>
                                {loadingAllocations && <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Loading allocations...</span>}
                              </label>
                              <SearchableSelect
                                options={allocOptions}
                                value={formData.allocation_id}
                                onChange={(val) => {
                                  const aId = String(val || '');
                                  const found = projectAllocations.find((a: any) => String(a.id) === aId);
                                  setFormData((prev) => ({
                                    ...prev,
                                    allocation_id: aId,
                                    project_customer_id: found?.project_customer_id ? String(found.project_customer_id) : '',
                                    customer_id: found?.customer_id ? String(found.customer_id) : prev.customer_id,
                                  }));
                                  if (errors.allocation_id) setErrors((prev) => ({ ...prev, allocation_id: '' }));
                                }}
                                placeholder={allocOptions.length === 0 ? 'No allocations configured in Project Workspace yet' : 'Select customer allocation...'}
                              />
                              {errors.allocation_id && (
                                <span style={{ color: 'var(--danger)', fontSize: '0.75rem', marginTop: '0.25rem', display: 'block' }}>
                                  {errors.allocation_id}
                                </span>
                              )}
                              {chosenAlloc && (
                                <div style={{ marginTop: '0.45rem', fontSize: '0.75rem', color: 'var(--text-secondary)', display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                                  <span>Status: <strong style={{ textTransform: 'uppercase' }}>{chosenAlloc.status}</strong></span>
                                  {chosenAlloc.customer_name && <span>Assigned Customer: <strong>{chosenAlloc.customer_name}</strong></span>}
                                  {Number(chosenAlloc.agreed_amount || 0) > 0 && (
                                    <span>Agreement Value: <strong>{selectedCurrency.symbol} {Number(chosenAlloc.agreed_amount).toLocaleString()}</strong></span>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })()}
                        {formData.project_id && (
                          (() => {
                            const sp = projects.find(p => String(p.project_id) === formData.project_id);
                            if (!sp) return null;
                            return (
                              <div style={{ marginTop: '0.75rem', padding: '0.75rem', background: 'var(--bg-secondary)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                                  {(sp as any).customer_management_type === 'multiple_customers' && (
                                    <div style={{ gridColumn: '1 / -1', color: 'var(--accent-primary)', fontWeight: 600 }}>
                                      Multi-Customer Project — Quotation scoped to selected Allocation & Customer
                                    </div>
                                  )}
                                  {sp.project_address && <div style={{ gridColumn: '1 / -1' }}><strong>Location:</strong> {sp.project_address}</div>}
                                  {sp.country_name && <div><strong>Country:</strong> {sp.country_name}</div>}
                                  {sp.radius_meters !== undefined && sp.radius_meters !== null && <div><strong>Radius:</strong> {sp.radius_meters} m</div>}
                                  {sp.latitude !== undefined && sp.latitude !== null && <div><strong>Latitude:</strong> {sp.latitude}</div>}
                                  {sp.longitude !== undefined && sp.longitude !== null && <div><strong>Longitude:</strong> {sp.longitude}</div>}
                                  {sp.budget_amount !== undefined && sp.budget_amount !== null && <div><strong>Budget:</strong> {Number(sp.budget_amount).toLocaleString()}</div>}
                                </div>
                              </div>
                            );
                          })()
                        )}
                      </>
                    ) : (
                      <div>
                        <input
                          className={`form-input ${errors.new_project_name ? 'invalid-input' : ''}`}
                          placeholder="Enter new project name (auto-created on approval)..."
                          value={formData.new_project_name}
                          onChange={(e) => {
                            setFormData((prev) => ({ ...prev, new_project_name: e.target.value }));
                            if (errors.new_project_name) setErrors((prev) => ({ ...prev, new_project_name: '' }));
                          }}
                        />
                        {errors.new_project_name && (
                          <span style={{ color: 'var(--danger)', fontSize: '0.75rem', marginTop: '0.25rem', display: 'block' }}>
                            {errors.new_project_name}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Currency Master Selector */}
                  <div>
                    <FormSelect
                      label="Currency"
                      required
                      value={formData.currency_id}
                      onChange={(e) => handleCurrencyChange(e.target.value)}
                      options={[
                        { value: '', label: '-- Select Currency --' },
                        ...currenciesList.map((c) => ({
                          value: String(c.currency_id),
                          label: `${c.currency_name} (${c.symbol} - ${c.currency_code})`,
                        }))
                      ]}
                    />
                  </div>

                  {/* Project Type */}
                  <div>
                    <FormSelect
                      label="Project Type"
                      required
                      value={formData.project_type_id}
                      error={errors.project_type_id}
                      onChange={(e) => handleProjectTypeChange(e.target.value)}
                      options={[
                        { value: '', label: '-- Select Project Type --' },
                        ...projectTypesList.map((pt) => ({
                          value: String(pt.type_id || (pt as any).project_type_id),
                          label: pt.type_name || (pt as any).project_type_name || `Type ${pt.type_id}`,
                        })),
                      ]}
                    />
                  </div>

                  {/* Planning Required Toggle */}
                  <div style={{ display: 'flex', alignItems: 'center', marginTop: '1.5rem', gridColumn: '1 / -1' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={formData.planning_required}
                        onChange={(e) => setFormData(prev => ({ ...prev, planning_required: e.target.checked }))}
                        style={{ width: '18px', height: '18px', accentColor: 'var(--accent-primary)' }}
                      />
                      <span style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                        Planning Required before Execution (send approved quotation to Planning Workspace)
                      </span>
                    </label>
                  </div>
                </div>
              </div>

              {/* 2. QUOTATION INFORMATION */}
              <div className="glass-card" style={{ padding: '1.25rem' }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    fontSize: '1rem',
                    fontWeight: 600,
                    color: 'var(--text-primary)',
                    marginBottom: '1rem',
                    paddingBottom: '0.5rem',
                    borderBottom: '1px solid var(--border-color)',
                  }}
                >
                  <FileCheck size={18} color="var(--info)" />
                  <span>2. Quotation Information</span>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                    gap: '1rem',
                    marginBottom: '1rem',
                  }}
                >
                  <div>
                    <FormInput
                      label="Quotation Date"
                      type="date"
                      required
                      value={formData.quotation_date}
                      error={errors.quotation_date}
                      min={todayStr}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val && val < todayStr) {
                          showWarning('Quotation Date cannot be a past date');
                          return;
                        }
                        setFormData({ ...formData, quotation_date: val });
                      }}
                    />
                  </div>
                </div>

                <div>
                  <label className="form-label">Scope Description / Reference</label>
                  <textarea
                    className="form-input"
                    rows={2}
                    placeholder="High-level project scope or reference notes..."
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    style={{ resize: 'vertical' }}
                  />
                </div>
              </div>

              {/* Step 1 Next Navigation */}
              {!showAllSteps && (
                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '0.25rem' }}>
                  <Button
                    variant="primary"
                    type="button"
                    onClick={() => setActiveStep(2)}
                    style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 700 }}
                  >
                    <span>Next: Scope & Bill of Quantities →</span>
                  </Button>
                </div>
              )}
            </>
          )}

          {/* ═══════════════════════════════════════════════════════════════ */}
          {/* STEP 2: DISCIPLINE SCOPE & BOQ                                 */}
          {/* ═══════════════════════════════════════════════════════════════ */}
          {(showAllSteps || activeStep === 2) && (
            <>
              {/* Dynamic Project Costing Source Selector (Project → WBS → WBS Task → Costing Type → Costing Details → Quotation) */}
              {projectMode === 'existing' && formData.project_id && (
                <div
                  className="glass-card"
                  style={{
                    padding: '1.25rem',
                    border: '1.5px solid var(--accent-primary)',
                    background: 'rgba(99, 102, 241, 0.03)',
                    boxShadow: '0 4px 14px rgba(99, 102, 241, 0.08)',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '0.5rem',
                      marginBottom: '1rem',
                      paddingBottom: '0.65rem',
                      borderBottom: '1px solid var(--border-color)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '1.02rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                      <Sparkles size={18} color="var(--accent-primary)" />
                      <span>Dynamic Costing Source from Selected Project</span>
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                      Dependency: <strong style={{ color: 'var(--accent-primary)' }}>Project → WBS → Task → Costing Type → Details</strong>
                    </div>
                  </div>

                  {isLoadingCostingSource ? (
                    <div style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                      <div className="spinner" style={{ margin: '0 auto 0.5rem auto' }} />
                      Fetching configured WBS tasks and costing records...
                    </div>
                  ) : !projectCostingSource || !projectCostingSource.wbs_list || projectCostingSource.wbs_list.length === 0 ? (
                    <div style={{ padding: '1rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem', background: 'var(--bg-secondary)', borderRadius: '8px' }}>
                      No WBS or task costing configured under this project yet. You can still define quotation line items manually below.
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                      {/* Step 1: Select WBS from Project */}
                      <div>
                        <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', marginBottom: '0.4rem', letterSpacing: '0.04em' }}>
                          Step 1: Select Project WBS / Discipline
                        </label>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                          {projectCostingSource.wbs_list.map((w: any, wIdx: number) => {
                            const isWbsActive = selectedSourceWbsId === w.project_wbs_id;
                            const taskCount = w.tasks?.length || 0;
                            return (
                              <button
                                key={w.project_wbs_id ?? w.id ?? `wbs-${wIdx}`}
                                type="button"
                                onClick={() => handleSelectSourceWbs(w.project_wbs_id)}
                                style={{
                                  padding: '0.45rem 0.85rem',
                                  borderRadius: '6px',
                                  fontSize: '0.82rem',
                                  fontWeight: 600,
                                  cursor: 'pointer',
                                  border: isWbsActive ? '1.5px solid var(--accent-primary)' : '1px solid var(--border-color)',
                                  background: isWbsActive ? 'var(--accent-primary)' : 'var(--bg-secondary)',
                                  color: isWbsActive ? '#ffffff' : 'var(--text-primary)',
                                  transition: 'all 0.15s ease',
                                }}
                              >
                                {w.wbs_name} ({taskCount} {taskCount === 1 ? 'task' : 'tasks'})
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Step 2: Select Task under Selected WBS */}
                      {(() => {
                        const activeWbs = projectCostingSource.wbs_list.find((w: any) => w.project_wbs_id === selectedSourceWbsId);
                        const tasks = activeWbs?.tasks || [];
                        if (tasks.length === 0) {
                          return (
                            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                              No tasks configured under "{activeWbs?.wbs_name}".
                            </div>
                          );
                        }

                        const activeTask = tasks.find((t: any) => t.task_id === selectedSourceTaskId) || tasks[0];
                        const availableTypes: string[] = activeTask?.available_costing_types || [];

                        return (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', paddingTop: '0.5rem', borderTop: '1px dashed var(--border-color)' }}>
                            <div>
                              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', marginBottom: '0.4rem', letterSpacing: '0.04em' }}>
                                Step 2: Select WBS Task
                              </label>
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                                {tasks.map((t: any) => {
                                  const isTaskActive = activeTask?.task_id === t.task_id;
                                  return (
                                    <button
                                      key={t.task_id}
                                      type="button"
                                      onClick={() => handleSelectSourceTask(t.task_id)}
                                      style={{
                                        padding: '0.4rem 0.75rem',
                                        borderRadius: '6px',
                                        fontSize: '0.8rem',
                                        fontWeight: 500,
                                        cursor: 'pointer',
                                        border: isTaskActive ? '1.5px solid var(--info)' : '1px solid var(--border-color)',
                                        background: isTaskActive ? 'rgba(6, 182, 212, 0.12)' : 'var(--bg-secondary)',
                                        color: isTaskActive ? 'var(--info)' : 'var(--text-primary)',
                                        transition: 'all 0.15s ease',
                                      }}
                                    >
                                      {t.task_name}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            {/* Step 3: Available Costing Types (Strictly dynamically determined - hide empty types!) */}
                            <div>
                              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', marginBottom: '0.4rem', letterSpacing: '0.04em' }}>
                                Step 3: Available Costing Types for "{activeTask.task_name}"
                              </label>

                              {availableTypes.length === 0 ? (
                                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontStyle: 'italic', padding: '0.5rem 0' }}>
                                  No costing records configured under this task.
                                </div>
                              ) : (
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                                  {availableTypes.map((typeKey) => {
                                    const isTypeActive = selectedCostingTypeTab === typeKey;
                                    const count = (activeTask[typeKey] || []).length;
                                    const labelMap: Record<string, { label: string; icon: string; color: string }> = {
                                      labour: { label: 'Labour', icon: '👷', color: 'var(--warning)' },
                                      contractor: { label: 'Contractor', icon: '🤝', color: '#8b5cf6' },
                                      material: { label: 'Material', icon: '📦', color: 'var(--info)' },
                                      equipment: { label: 'Equipment', icon: '🚜', color: '#f59e0b' },
                                      other_expenses: { label: 'Other Expenses', icon: '💼', color: '#10b981' },
                                    };
                                    const meta = labelMap[typeKey] || { label: typeKey, icon: '•', color: 'var(--text-primary)' };

                                    return (
                                      <button
                                        key={typeKey}
                                        type="button"
                                        onClick={() => {
                                          setSelectedCostingTypeTab(typeKey);
                                          setSelectedSourceRecordIds({});
                                        }}
                                        style={{
                                          padding: '0.45rem 0.85rem',
                                          borderRadius: '6px',
                                          fontSize: '0.82rem',
                                          fontWeight: 600,
                                          cursor: 'pointer',
                                          border: isTypeActive ? `2px solid ${meta.color}` : '1px solid var(--border-color)',
                                          background: isTypeActive ? 'var(--bg-primary)' : 'var(--bg-secondary)',
                                          color: isTypeActive ? meta.color : 'var(--text-primary)',
                                          boxShadow: isTypeActive ? '0 2px 6px rgba(0,0,0,0.06)' : 'none',
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          gap: '0.35rem',
                                          transition: 'all 0.15s ease',
                                        }}
                                      >
                                        <span>{meta.icon}</span>
                                        <span>{meta.label}</span>
                                        <span style={{ fontSize: '0.72rem', opacity: 0.85 }}>({count})</span>
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </div>

                            {/* Step 4: Costing Details Records Table with Checkboxes */}
                            {selectedCostingTypeTab && (
                              <div style={{ background: 'var(--bg-primary)', border: '1px solid var(--border-color)', borderRadius: '8px', padding: '0.85rem' }}>
                                {(() => {
                                  const records: any[] = activeTask[selectedCostingTypeTab] || [];
                                  const selectedCount = records.filter(r => selectedSourceRecordIds[String(r.id || r.source_record_id)]).length;
                                  const allChecked = records.length > 0 && selectedCount === records.length;

                                  if (records.length === 0) {
                                    return (
                                      <div style={{ textAlign: 'center', padding: '1rem', color: 'var(--text-muted)', fontSize: '0.82rem' }}>
                                        No records found for this costing type.
                                      </div>
                                    );
                                  }

                                  return (
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.5rem' }}>
                                        <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary)', cursor: 'pointer' }}>
                                          <input
                                            type="checkbox"
                                            checked={allChecked}
                                            onChange={() => handleToggleAllSourceRecords(records)}
                                            style={{ width: '16px', height: '16px', cursor: 'pointer', accentColor: 'var(--accent-primary)' }}
                                          />
                                          <span>Select All {selectedCostingTypeTab.replace('_', ' ')} records ({records.length})</span>
                                        </label>

                                        <Button
                                          size="sm"
                                          variant="primary"
                                          disabled={selectedCount === 0}
                                          onClick={handleImportSelectedCostingToQuotation}
                                          style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.78rem' }}
                                        >
                                          <Plus size={13} />
                                          Add Selected ({selectedCount}) into Quotation Task
                                        </Button>
                                      </div>

                                      <div style={{ overflowX: 'auto' }}>
                                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                                          <thead>
                                            <tr style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-color)', textAlign: 'left' }}>
                                              <th style={{ padding: '0.45rem', width: '36px' }}></th>
                                              <th style={{ padding: '0.45rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Item / Description</th>
                                              <th style={{ padding: '0.45rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Category / Type</th>
                                              <th style={{ padding: '0.45rem', fontWeight: 600, color: 'var(--text-secondary)', textAlign: 'right' }}>Hours / Qty</th>
                                              <th style={{ padding: '0.45rem', fontWeight: 600, color: 'var(--text-secondary)', textAlign: 'right' }}>Rate ({selectedCurrency.symbol})</th>
                                              <th style={{ padding: '0.45rem', fontWeight: 600, color: 'var(--text-secondary)', textAlign: 'right' }}>Amount ({selectedCurrency.symbol})</th>
                                            </tr>
                                          </thead>
                                          <tbody>
                                            {records.map((r: any) => {
                                              const recId = String(r.id || r.source_record_id);
                                              const isChecked = Boolean(selectedSourceRecordIds[recId]);
                                              const name = r.name || r.contractor_name || r.material_name || r.equipment_name || r.expense_category || 'Item';
                                              const sub = r.role || r.work_description || r.unit || r.equipment_code || r.description || '-';
                                              const qty = r.hours !== undefined ? r.hours : (r.quantity !== undefined ? r.quantity : (r.usage_duration !== undefined ? r.usage_duration : 1));
                                              const rate = Number(r.rate || 0);
                                              const amt = Number(r.amount || (qty * rate));

                                              return (
                                                <tr
                                                  key={recId}
                                                  onClick={() => handleToggleSourceRecord(recId)}
                                                  style={{
                                                    borderBottom: '1px solid var(--border-color)',
                                                    background: isChecked ? 'rgba(99, 102, 241, 0.08)' : 'transparent',
                                                    cursor: 'pointer',
                                                  }}
                                                >
                                                  <td style={{ padding: '0.45rem' }}>
                                                    <input
                                                      type="checkbox"
                                                      checked={isChecked}
                                                      onChange={() => handleToggleSourceRecord(recId)}
                                                      onClick={e => e.stopPropagation()}
                                                      style={{ width: '15px', height: '15px', cursor: 'pointer', accentColor: 'var(--accent-primary)' }}
                                                    />
                                                  </td>
                                                  <td style={{ padding: '0.45rem', fontWeight: 600, color: 'var(--text-primary)' }}>{name}</td>
                                                  <td style={{ padding: '0.45rem', color: 'var(--text-secondary)' }}>{sub}</td>
                                                  <td style={{ padding: '0.45rem', textAlign: 'right', fontWeight: 500 }}>{qty}</td>
                                                  <td style={{ padding: '0.45rem', textAlign: 'right' }}>{rate.toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                                                  <td style={{ padding: '0.45rem', textAlign: 'right', fontWeight: 700, color: 'var(--accent-primary)' }}>
                                                    {amt.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                                                  </td>
                                                </tr>
                                              );
                                            })}
                                          </tbody>
                                        </table>
                                      </div>
                                    </div>
                                  );
                                })()}
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                  )}
                </div>
              )}

              {/* 3. WBS TEMPLATE SELECTION (Labour, Materials & Combined only) */}
              {quotationType !== 'discipline' && (
                <>
                  <div className="glass-card" style={{ padding: '1.25rem' }}>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: '0.5rem',
                        marginBottom: '1rem',
                        paddingBottom: '0.5rem',
                        borderBottom: '1px solid var(--border-color)',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '1rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                        <Layers size={18} color="var(--purple)" />
                        <span>3. WBS Template Selection</span>
                      </div>
                      <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                        {formData.project_type_id ? 'Templates matching selected Project Type' : 'Select Project Type to filter'}
                      </span>
                    </div>

                    {availableWbsTemplates.length === 0 ? (
                      <div style={{ padding: '1rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                        No WBS Templates found for the selected Project Type. You can still add Custom WBS tasks below.
                      </div>
                    ) : (
                      <MultiSelectDropdown
                        options={availableWbsTemplates.map(tpl => ({ value: tpl.template_id || tpl.id, label: tpl.template_name }))}
                        selectedValues={selectedWbsTemplateIds}
                        onChange={handleWbsTemplatesChange}
                        placeholder="Select WBS Templates..."
                      />
                    )}
                  </div>

                  {/* Available WBS Selection (from templates) */}
                  {availableWbsNodes.length > 0 && (
                    <div className="glass-card" style={{ padding: '1.25rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '1rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '1rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.5rem' }}>
                        <Layers size={18} color="var(--info)" />
                        <span>Select Required WBS</span>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                        {availableWbsNodes.map(node => {
                          const isSelected = wbsItems.some(i => i.wbs_id === node.id && i.wbs_template_id === node.template_id);
                          return (
                            <label key={`node_${node.template_id}_${node.id}`} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.6rem 0.8rem', background: isSelected ? 'rgba(99, 102, 241, 0.1)' : 'var(--bg-secondary)', border: isSelected ? '1px solid var(--accent-primary)' : '1px solid var(--border-color)', borderRadius: '6px', cursor: 'pointer' }}>
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => handleToggleWbsNode(node)}
                                style={{ cursor: 'pointer', width: '16px', height: '16px' }}
                              />
                              <div>
                                <div style={{ fontWeight: 600, fontSize: '0.9rem', color: 'var(--text-primary)' }}>{node.wbs_name}</div>
                                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{node.template_name}</div>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </>
              )}

              {/* 3. WORK SCOPE & CONFIGURATION */}
              {quotationType !== 'combined' ? (
                <div className="glass-card" style={{ padding: '1.25rem' }}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '0.5rem',
                      marginBottom: '1rem',
                      paddingBottom: '0.5rem',
                      borderBottom: '1px solid var(--border-color)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '1rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                      <Layers size={18} color="var(--accent-primary)" />
                      <span>3. Discipline Scope & Bill of Quantities (BOQ) ({wbsItems.length} items)</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                      <Button
                        variant="secondary"
                        onClick={handleAddDisciplineItem}
                        style={{ padding: '0.35rem 0.65rem', fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}
                      >
                        <Plus size={14} /> Add Discipline Item
                      </Button>
                    </div>
                  </div>

                  {errors.wbs && (
                    <div
                      style={{
                        padding: '0.6rem 0.85rem',
                        borderRadius: 'var(--radius-sm)',
                        background: 'rgba(239, 68, 68, 0.12)',
                        border: '1px solid rgba(239, 68, 68, 0.25)',
                        color: 'var(--danger)',
                        fontSize: '0.82rem',
                        marginBottom: '1rem',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.4rem',
                      }}
                    >
                      <AlertCircle size={15} /> {errors.wbs}
                    </div>
                  )}

                  {wbsItems.length === 0 ? (
                    <div
                      style={{
                        padding: '2rem',
                        textAlign: 'center',
                        color: 'var(--text-muted)',
                        border: '1px dashed var(--border-color)',
                        borderRadius: 'var(--radius-md)',
                      }}
                    >
                      <p>No discipline work items added yet.</p>
                      <p style={{ fontSize: '0.8rem', marginTop: '0.3rem' }}>
                        Click <strong>+ Add Discipline Item</strong> to add turnkey scope items. <em>(Note: If 0 items are added, the discipline section will be cleanly omitted from the printed quotation).</em>
                      </p>
                    </div>
                  ) : (
                    <>
                      {formData.project_id && projectDisciplines.length > 0 && (() => {
                        const overBudgetDiscs = wbsItems.filter((it) => {
                          const matched = projectDisciplines.find((pd: any) => (pd.discipline_name || pd.wbs_name) === it.discipline_name);
                          if (!matched || !Number(matched.budget_amount)) return false;
                          const itemAmt = Number(it.quantity || 0) * Number(it.rate || 0);
                          const alreadyAllocated = Array.isArray(matched.allocations)
                            ? matched.allocations.reduce((s: number, a: any) => s + Number(a.budget_amount || 0), 0)
                            : 0;
                          const remainingBudget = Math.max(Number(matched.budget_amount) - alreadyAllocated, 0);
                          return itemAmt > remainingBudget || itemAmt > Number(matched.budget_amount);
                        });
                        if (overBudgetDiscs.length === 0) return null;
                        return (
                          <div style={{
                            marginBottom: '0.85rem',
                            padding: '0.7rem 1rem',
                            borderRadius: '8px',
                            background: 'rgba(239, 68, 68, 0.1)',
                            border: '1px solid rgba(239, 68, 68, 0.35)',
                            color: '#ef4444',
                            fontSize: '0.82rem',
                            fontWeight: 600,
                          }}>
                            ⚠ Costing Alert: Quoted amount for {overBudgetDiscs.map((d) => `"${d.discipline_name}"`).join(', ')} exceeds the available/remaining Project Discipline budget!
                          </div>
                        );
                      })()}

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                        {wbsItems.map((item, idx) => {
                          const lineAmount = Number(item.quantity || 0) * Number(item.rate || 0);
                          return (
                            <div
                              key={item.id}
                              style={{
                                border: '1px solid var(--border-color)',
                                borderRadius: '10px',
                                padding: '1rem',
                                background: 'var(--bg-secondary)',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '0.85rem',
                              }}
                            >
                              {/* Row 1: # Badge + Discipline + Scope / Item Name + Remove */}
                              <div style={{ display: 'grid', gridTemplateColumns: 'auto minmax(220px, 1.2fr) minmax(200px, 1fr) auto', gap: '0.75rem', alignItems: 'end' }}>
                                <div
                                  style={{
                                    width: '28px',
                                    height: '34px',
                                    borderRadius: '6px',
                                    background: 'rgba(99, 102, 241, 0.12)',
                                    color: '#6366f1',
                                    fontWeight: 700,
                                    fontSize: '0.8rem',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                  }}
                                >
                                  #{idx + 1}
                                </div>

                                <div>
                                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                                    Discipline <span style={{ color: 'var(--danger)' }}>*</span>
                                  </label>
                                  {formData.project_id ? (
                                    <SearchableSelect
                                      placeholder={projectDisciplines.length > 0 ? 'Select Project Discipline...' : 'No disciplines under selected project'}
                                      value={item.discipline_name || ''}
                                      options={projectDisciplines.map((pd: any) => ({
                                        value: pd.discipline_name || pd.wbs_name,
                                        label: pd.discipline_name || pd.wbs_name,
                                        code: pd.discipline_code || pd.wbs_code,
                                        subLabel: `Budget: ${selectedCurrency.symbol}${Number(pd.budget_amount || 0).toLocaleString()} | Qty: ${pd.planned_quantity || 1} ${pd.unit || ''}`,
                                      }))}
                                      onChange={(val) => {
                                        const matched = projectDisciplines.find((pd: any) => (pd.discipline_name || pd.wbs_name) === String(val));
                                        handleUpdateWbsItem(item.id, {
                                          discipline_name: String(val),
                                          wbs_id: matched?.wbs_id || matched?.id || item.wbs_id,
                                          item_name: item.item_name || matched?.scope || '',
                                          description: item.description || matched?.description || '',
                                          unit: matched?.unit || item.unit,
                                          quantity: matched?.planned_quantity ? Number(matched.planned_quantity) : item.quantity,
                                          rate: matched?.rate ? Number(matched.rate) : item.rate,
                                        });
                                      }}
                                    />
                                  ) : (
                                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', padding: '0.45rem 0.6rem', border: '1px dashed var(--border-color)', borderRadius: '6px' }}>
                                      Select a Project first
                                    </div>
                                  )}
                                </div>

                                <div>
                                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                                    Scope / Item Name
                                  </label>
                                  <input
                                    className="form-input"
                                    style={{ fontSize: '0.84rem', width: '100%' }}
                                    value={item.item_name || ''}
                                    onChange={(e) => handleUpdateWbsItem(item.id, { item_name: e.target.value })}
                                    placeholder="e.g. Main Panel & Cabling Works"
                                  />
                                </div>

                                <button
                                  type="button"
                                  onClick={() => handleRemoveWbsItem(item.id)}
                                  style={{
                                    height: '36px',
                                    width: '36px',
                                    borderRadius: '8px',
                                    background: 'rgba(239, 68, 68, 0.08)',
                                    border: '1px solid rgba(239, 68, 68, 0.25)',
                                    color: 'var(--danger)',
                                    cursor: 'pointer',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                  }}
                                  title="Remove Item"
                                >
                                  <Trash2 size={15} />
                                </button>
                              </div>

                              {/* Row 2: Specifications / Description */}
                              <div>
                                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                                  Specifications / Description
                                </label>
                                <textarea
                                  className="form-input"
                                  rows={2}
                                  style={{ fontSize: '0.83rem', width: '100%', resize: 'vertical' }}
                                  value={item.description || ''}
                                  onChange={(e) => handleUpdateWbsItem(item.id, { description: e.target.value })}
                                  placeholder="Technical specifications, scope details, or work description..."
                                />
                              </div>

                              {/* Row 3: Unit + Qty + Rate + Amount */}
                              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '0.75rem', alignItems: 'end', padding: '0.7rem', borderRadius: '8px', background: 'var(--bg-card)', border: '1px solid var(--border-color)' }}>
                                <div>
                                  <label style={{ display: 'block', fontSize: '0.73rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                                    Unit
                                  </label>
                                  <select
                                    className="form-input"
                                    style={{ fontSize: '0.84rem', width: '100%' }}
                                    value={item.unit || 'Sq. Ft.'}
                                    onChange={(e) => handleUpdateWbsItem(item.id, { unit: e.target.value })}
                                  >
                                    {configurableUnits.map((u) => (
                                      <option key={u} value={u}>{u}</option>
                                    ))}
                                    {item.unit && !configurableUnits.includes(item.unit) && (
                                      <option value={item.unit}>{item.unit}</option>
                                    )}
                                  </select>
                                </div>

                                <div>
                                  <label style={{ display: 'block', fontSize: '0.73rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                                    Qty
                                  </label>
                                  <input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    className="form-input"
                                    style={{ fontSize: '0.84rem', textAlign: 'right', width: '100%' }}
                                    value={item.quantity !== undefined ? item.quantity : 1}
                                    onChange={(e) => {
                                      const q = parseFloat(e.target.value) || 0;
                                      const r = Number(item.rate || 0);
                                      handleUpdateWbsItem(item.id, { quantity: q, amount: q * r });
                                    }}
                                  />
                                </div>

                                <div>
                                  <label style={{ display: 'block', fontSize: '0.73rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                                    Rate ({selectedCurrency.symbol})
                                  </label>
                                  <input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    className="form-input"
                                    style={{ fontSize: '0.84rem', textAlign: 'right', width: '100%' }}
                                    value={item.rate !== undefined ? item.rate : 0}
                                    onChange={(e) => {
                                      const r = parseFloat(e.target.value) || 0;
                                      const q = Number(item.quantity !== undefined ? item.quantity : 1);
                                      handleUpdateWbsItem(item.id, { rate: r, amount: q * r });
                                    }}
                                  />
                                </div>

                                <div>
                                  <label style={{ display: 'block', fontSize: '0.73rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                                    Amount ({selectedCurrency.symbol})
                                  </label>
                                  <div
                                    style={{
                                      padding: '0.5rem 0.75rem',
                                      borderRadius: '6px',
                                      background: 'rgba(16, 185, 129, 0.1)',
                                      border: '1px solid rgba(16, 185, 129, 0.25)',
                                      color: '#10b981',
                                      fontWeight: 700,
                                      fontSize: '0.92rem',
                                      textAlign: 'right',
                                    }}
                                  >
                                    {selectedCurrency.symbol} {lineAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                  </div>
                                </div>
                              </div>
                            </div>
                          );
                        })}

                        {/* Discipline Net Subtotal Footer */}
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            padding: '0.85rem 1rem',
                            borderRadius: '10px',
                            background: 'var(--bg-secondary)',
                            border: '1px solid var(--border-color)',
                            fontWeight: 700,
                          }}
                        >
                          <span style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                            Discipline Net Subtotal ({wbsItems.length} item{wbsItems.length === 1 ? '' : 's'})
                          </span>
                          <span style={{ color: 'var(--accent-primary)', fontSize: '1.05rem' }}>
                            {selectedCurrency.symbol} {calculations.disciplineSubtotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </span>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <div className="glass-card" style={{ padding: '1.25rem' }}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '0.5rem',
                      marginBottom: '1rem',
                      paddingBottom: '0.5rem',
                      borderBottom: '1px solid var(--border-color)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '1rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                      <HardHat size={18} color="var(--warning)" />
                      <span>4. WBS Task Configuration ({wbsItems.length} items)</span>
                    </div>
                    <Button
                      variant="secondary"
                      onClick={handleAddCustomWbs}
                      style={{ padding: '0.35rem 0.65rem', fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}
                    >
                      <Plus size={14} /> Add Custom WBS Task
                    </Button>
                  </div>

                  {quotationType === 'combined' && (
                    <div
                      style={{
                        background: 'rgba(245, 158, 11, 0.06)',
                        border: '1px solid rgba(245, 158, 11, 0.25)',
                        borderRadius: '8px',
                        padding: '0.85rem 1rem',
                        marginBottom: '1rem',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: '0.75rem',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                        <HardHat size={22} color="var(--warning, #f59e0b)" />
                        <div>
                          <div style={{ fontWeight: 600, fontSize: '0.88rem', color: 'var(--text-primary)' }}>
                            Import from Labour Discipline Template
                          </div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                            Pre-populate standard disciplines and trade crews (roles, hours, billing rates) with 1 click.
                          </div>
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                        <select
                          className="form-input"
                          value={selectedLabourDisciplineTemplateId}
                          onChange={(e) => setSelectedLabourDisciplineTemplateId(e.target.value)}
                          style={{ fontSize: '0.82rem', padding: '0.35rem 0.6rem', minWidth: '260px' }}
                        >
                          <option value="">-- Select Labour Discipline Template --</option>
                          {labourDisciplineTemplates.map((t) => (
                            <option key={t.id} value={String(t.id)}>
                              {t.template_name} ({t.template_code})
                            </option>
                          ))}
                        </select>
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          disabled={!selectedLabourDisciplineTemplateId || isApplyingLabourTemplate}
                          onClick={() => handleApplyLabourDisciplineTemplate(selectedLabourDisciplineTemplateId, false)}
                          style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.82rem', padding: '0.35rem 0.75rem' }}
                        >
                          <Sparkles size={14} /> {isApplyingLabourTemplate ? 'Applying...' : 'Apply Template'}
                        </Button>
                        {wbsItems.length > 0 && (
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            disabled={!selectedLabourDisciplineTemplateId || isApplyingLabourTemplate}
                            onClick={() => handleApplyLabourDisciplineTemplate(selectedLabourDisciplineTemplateId, true)}
                            style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.82rem', padding: '0.35rem 0.75rem' }}
                          >
                            + Append Template
                          </Button>
                        )}
                      </div>
                    </div>
                  )}

                  {errors.wbs && (
                    <div
                      style={{
                        padding: '0.6rem 0.85rem',
                        borderRadius: 'var(--radius-sm)',
                        background: 'rgba(239, 68, 68, 0.12)',
                        border: '1px solid rgba(239, 68, 68, 0.25)',
                        color: 'var(--danger)',
                        fontSize: '0.82rem',
                        marginBottom: '1rem',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.4rem',
                      }}
                    >
                      <AlertCircle size={15} /> {errors.wbs}
                    </div>
                  )}

                  {wbsItems.length === 0 ? (
                    <div
                      style={{
                        padding: '2rem',
                        textAlign: 'center',
                        color: 'var(--text-muted)',
                        border: '1px dashed var(--border-color)',
                        borderRadius: 'var(--radius-md)',
                      }}
                    >
                      <p>No WBS line items added yet.</p>
                      <p style={{ fontSize: '0.8rem', marginTop: '0.3rem' }}>
                        Select one or more WBS templates above or click "+ Add Custom WBS Task".
                      </p>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                      {wbsItems.map((item, idx) => (
                        <div
                          key={item.id}
                          className="wbs-item-card"
                          style={{
                            background: 'var(--border-color)',
                            border: '1px solid var(--border-color)',
                            borderRadius: 'var(--radius-md)',
                            padding: '1rem',
                          }}
                        >
                          {/* WBS Item Header */}
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              flexWrap: 'wrap',
                              gap: '0.5rem',
                              marginBottom: '0.75rem',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flex: 1, minWidth: '220px' }}>
                              <span
                                style={{
                                  fontSize: '0.75rem',
                                  fontWeight: 700,
                                  padding: '0.15rem 0.45rem',
                                  borderRadius: '4px',
                                  background: 'rgba(99, 102, 241, 0.15)',
                                  color: 'var(--accent-primary)',
                                }}
                              >
                                #{idx + 1}
                              </span>
                              {formData.project_id && projectDisciplines.length > 0 ? (
                                <div style={{ minWidth: '240px', flex: 1 }}>
                                  <SearchableSelect
                                    placeholder="Select Project Discipline..."
                                    value={item.discipline_name || ''}
                                    options={projectDisciplines.map((pd: any) => ({
                                      value: pd.discipline_name || pd.wbs_name,
                                      label: pd.discipline_name || pd.wbs_name,
                                      code: pd.discipline_code || pd.wbs_code,
                                      subLabel: `Budget: ${selectedCurrency.symbol}${Number(pd.budget_amount || 0).toLocaleString()}`,
                                    }))}
                                    onChange={(val) => {
                                      const matched = projectDisciplines.find((pd: any) => (pd.discipline_name || pd.wbs_name) === String(val));
                                      handleUpdateWbsItem(item.id, {
                                        discipline_name: String(val),
                                        wbs_id: matched?.wbs_id || matched?.id || item.wbs_id,
                                        description: item.description || matched?.description || '',
                                        unit: matched?.unit || item.unit,
                                      });
                                    }}
                                  />
                                </div>
                              ) : (
                                <input
                                  className="form-input"
                                  style={{ fontWeight: 600, fontSize: '0.9rem' }}
                                  value={item.discipline_name}
                                  onChange={(e) => handleUpdateWbsItem(item.id, { discipline_name: e.target.value })}
                                  placeholder="Task / Discipline Name"
                                />
                              )}
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                              {item.wbs_template_name && (
                                <Badge variant="info" style={{ fontSize: '0.72rem' }}>
                                  {item.wbs_template_name}
                                </Badge>
                              )}
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                                {item.labours?.length > 0 && (
                                  <span style={{ fontSize: '0.72rem', fontWeight: 600, padding: '0.15rem 0.45rem', borderRadius: '4px', background: 'rgba(245, 158, 11, 0.15)', color: 'var(--warning)' }}>
                                    👷 Labour ({item.labours.length})
                                  </span>
                                )}
                                {(item.contractors?.length || 0) > 0 && (
                                  <span style={{ fontSize: '0.72rem', fontWeight: 600, padding: '0.15rem 0.45rem', borderRadius: '4px', background: 'rgba(139, 92, 246, 0.15)', color: '#8b5cf6' }}>
                                    🤝 Contractor ({item.contractors?.length})
                                  </span>
                                )}
                                {item.materials?.length > 0 && (
                                  <span style={{ fontSize: '0.72rem', fontWeight: 600, padding: '0.15rem 0.45rem', borderRadius: '4px', background: 'rgba(6, 182, 212, 0.15)', color: 'var(--info)' }}>
                                    📦 Material ({item.materials.length})
                                  </span>
                                )}
                                {(item.equipment?.length || 0) > 0 && (
                                  <span style={{ fontSize: '0.72rem', fontWeight: 600, padding: '0.15rem 0.45rem', borderRadius: '4px', background: 'rgba(245, 158, 11, 0.15)', color: '#b45309' }}>
                                    🚜 Equipment ({item.equipment?.length})
                                  </span>
                                )}
                                {(item.other_expenses?.length || 0) > 0 && (
                                  <span style={{ fontSize: '0.72rem', fontWeight: 600, padding: '0.15rem 0.45rem', borderRadius: '4px', background: 'rgba(16, 185, 129, 0.15)', color: '#10b981' }}>
                                    💼 Other ({item.other_expenses?.length})
                                  </span>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => handleRemoveWbsItem(item.id)}
                                style={{
                                  padding: '0.3rem 0.5rem',
                                  borderRadius: '4px',
                                  border: '1px solid rgba(239, 68, 68, 0.3)',
                                  background: 'transparent',
                                  color: 'var(--danger)',
                                  cursor: 'pointer',
                                }}
                                title="Remove WBS Task"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>

                          {/* Schedule Dates */}
                          <div
                            style={{
                              display: 'grid',
                              gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
                              gap: '0.75rem',
                              marginBottom: '0.85rem',
                            }}
                          >
                            <FormInput
                              label="Start Date"
                              type="date"
                              value={item.start_date}
                              min={todayStr}
                              onChange={(e) => {
                                const newStartDate = e.target.value;
                                if (newStartDate && newStartDate < todayStr) {
                                  showWarning('Start Date cannot be a past date');
                                  return;
                                }
                                const updates: Partial<QuotationWbsItem> = { start_date: newStartDate };
                                if (item.end_date && item.end_date < newStartDate) {
                                  updates.end_date = newStartDate;
                                }
                                handleUpdateWbsItem(item.id, updates);
                              }}
                            />
                            <FormInput
                              label="End Date"
                              type="date"
                              value={item.end_date}
                              min={item.start_date || todayStr}
                              onChange={(e) => {
                                const newEndDate = e.target.value;
                                const minAllowed = item.start_date || todayStr;
                                if (newEndDate && newEndDate < minAllowed) {
                                  showWarning(item.start_date ? 'End Date cannot be earlier than Start Date' : 'End Date cannot be a past date');
                                  return;
                                }
                                handleUpdateWbsItem(item.id, { end_date: newEndDate });
                              }}
                            />
                          </div>

                          {/* Discipline Item Scope, Unit & Rate Row */}
                          {quotationType === 'combined' && (
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '0.6rem', background: 'var(--bg-card)', padding: '0.6rem 0.8rem', borderRadius: '6px', marginBottom: '0.85rem', border: '1px solid var(--border-color)' }}>
                              <div>
                                <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Item / Scope Name</label>
                                <input
                                  type="text"
                                  className="form-input"
                                  style={{ fontSize: '0.82rem', padding: '0.3rem 0.5rem' }}
                                  value={item.item_name || ''}
                                  onChange={(e) => handleUpdateWbsItem(item.id, { item_name: e.target.value })}
                                  placeholder="e.g. Floor Tiles, Internal Paint"
                                />
                              </div>
                              <div>
                                <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Unit</label>
                                <input
                                  type="text"
                                  className="form-input"
                                  style={{ fontSize: '0.82rem', padding: '0.3rem 0.5rem' }}
                                  value={item.unit || 'Nos'}
                                  onChange={(e) => handleUpdateWbsItem(item.id, { unit: e.target.value })}
                                  placeholder="Nos, Sq.Mtr, R.Mtr"
                                />
                              </div>
                              <div>
                                <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Quantity</label>
                                <input
                                  type="number"
                                  step="0.01"
                                  className="form-input"
                                  style={{ fontSize: '0.82rem', padding: '0.3rem 0.5rem', textAlign: 'right' }}
                                  value={item.quantity !== undefined ? item.quantity : 1}
                                  onChange={(e) => {
                                    const q = parseFloat(e.target.value) || 0;
                                    const r = Number(item.rate || 0);
                                    handleUpdateWbsItem(item.id, { quantity: q, amount: q * r });
                                  }}
                                />
                              </div>
                              <div>
                                <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Rate / Unit</label>
                                <input
                                  type="number"
                                  step="0.01"
                                  className="form-input"
                                  style={{ fontSize: '0.82rem', padding: '0.3rem 0.5rem', textAlign: 'right' }}
                                  value={item.rate !== undefined ? item.rate : 0}
                                  onChange={(e) => {
                                    const r = parseFloat(e.target.value) || 0;
                                    const q = Number(item.quantity || 1);
                                    handleUpdateWbsItem(item.id, { rate: r, amount: q * r });
                                  }}
                                />
                              </div>
                              <div>
                                <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Discipline Line Total</label>
                                <div style={{ fontSize: '0.88rem', fontWeight: 700, padding: '0.35rem 0', color: 'var(--accent-primary)', textAlign: 'right' }}>
                                  {selectedCurrency.symbol} {((Number(item.quantity || 1) * Number(item.rate || 0))).toFixed(2)}
                                </div>
                              </div>
                            </div>
                          )}

                          {/* Optional Labour & Material Sub-sections */}
                          <div
                            style={{
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '0.75rem',
                              paddingTop: '0.75rem',
                              borderTop: '1px dashed var(--border-color)',
                            }}
                          >
                            <style>{`
                        .wbs-item-card { container-type: inline-size; }
                        .wbs-details-table { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
                        .wbs-details-table th { background: var(--bg-card); color: var(--text-secondary); font-weight: 600; padding: 0.5rem; text-align: left; border-bottom: 1px solid var(--border-color); }
                        .wbs-details-table td { padding: 0.5rem; border-bottom: 1px solid var(--border-color); vertical-align: middle; }
                        .wbs-details-table .form-input { padding: 0.35rem 0.5rem; }
                        .wbs-mobile-cards { display: none; }
                        
                        @container (max-width: 820px) {
                          .grid-responsive-4 {
                            grid-template-columns: 1fr 1fr !important;
                            gap: 0.75rem !important;
                          }
                        }
                        @container (max-width: 480px) {
                          .grid-responsive-4 {
                            grid-template-columns: 1fr !important;
                            gap: 0.75rem !important;
                          }
                        }
                        
                        @media (max-width: 900px) {
                          .wbs-details-table { display: none; }
                          .wbs-mobile-cards { display: flex; flex-direction: column; gap: 0.75rem; }
                          .wbs-mobile-card { background: rgba(0,0,0,0.02); border: 1px solid var(--border-color); border-radius: 6px; padding: 0.75rem; position: relative; display: flex; flex-direction: column; gap: 0.5rem; }
                          .wbs-mobile-card .close-btn { position: absolute; top: -8px; right: -8px; background: var(--danger); color: white; border: none; border-radius: 50%; width: 22px; height: 22px; display: flex; align-items: center; justify-content: center; cursor: pointer; z-index: 10; font-size: 12px; }
                        }
                      `}</style>

                            {/* Labour Section */}
                            {quotationType === 'combined' && (
                              <div>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.6rem' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.9rem', fontWeight: 600, color: 'var(--warning)' }}>
                                    <HardHat size={16} /> LABOUR DETAILS
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => handleAddLabour(item.id)}
                                    style={{ fontSize: '0.75rem', color: 'var(--warning)', background: 'rgba(245, 158, 11, 0.08)', border: '1px dashed rgba(245, 158, 11, 0.3)', padding: '0.25rem 0.6rem', borderRadius: 'var(--radius-sm)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.2rem', }}
                                  >
                                    <Plus size={12} /> Add Labour
                                  </button>
                                </div>

                                {item.labours.length > 0 ? (
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem', marginTop: '0.5rem' }}>
                                    {item.labours.map((l, idx) => (
                                      <div key={l.id} style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', padding: '0.85rem', display: 'flex', flexDirection: 'column', gap: '0.85rem', position: 'relative' }}>
                                        <button type="button" onClick={() => handleRemoveLabour(item.id, l.id)} style={{ position: 'absolute', top: '0.85rem', right: '0.85rem', color: 'var(--danger)', background: 'rgba(239, 68, 68, 0.1)', width: '28px', height: '28px', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '4px', border: 'none', cursor: 'pointer' }}><Trash2 size={14} /></button>

                                        <div className="grid-responsive-4" style={{ paddingRight: '2.5rem' }}>
                                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', minWidth: 0 }}>
                                            <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Labour / Role</label>
                                            <SearchableSelect
                                              options={labourOptions}
                                              value={l.labour_id ? String(l.labour_id) : l.labour_name || ''}
                                              onChange={(val) => {
                                                const found = laboursList.find(x => String(x.labour_id) === val);
                                                if (found) {
                                                  handleUpdateLabour(item.id, l.id, 'labour_id', found.labour_id);
                                                  handleUpdateLabour(item.id, l.id, 'labour_name', found.name);
                                                  handleUpdateLabour(item.id, l.id, 'labour_type', found.payment_type || found.labour_type || 'hourly');
                                                  if (found.standard_rate && (!l.rate || Number(l.rate) === 0)) {
                                                    handleUpdateLabour(item.id, l.id, 'rate', Number(found.standard_rate));
                                                  }
                                                } else {
                                                  handleUpdateLabour(item.id, l.id, 'labour_id', null);
                                                  handleUpdateLabour(item.id, l.id, 'labour_name', val || '');
                                                }
                                              }}
                                              placeholder="Select or type role..."
                                            />
                                          </div>
                                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', minWidth: '130px' }}>
                                            <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Payment Basis</label>
                                            <select
                                              className="form-input"
                                              value={l.labour_type || 'hourly'}
                                              onChange={e => handleUpdateLabour(item.id, l.id, 'labour_type', e.target.value)}
                                              style={{ width: '100%', minWidth: '130px' }}
                                            >
                                              <option value="hourly">Hourly / Temporary</option>
                                              <option value="daily">Daily Payment</option>
                                              <option value="contractor">Contractor Based</option>
                                              <option value="project">Project Basis</option>
                                              <option value="direct_labour">Direct Labour</option>
                                            </select>
                                          </div>
                                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', minWidth: 0 }}>
                                            <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Start Date</label>
                                            <input
                                              type="date"
                                              className="form-input"
                                              value={l.start_date || ''}
                                              min={item.start_date || todayStr}
                                              onChange={e => {
                                                const newStart = e.target.value;
                                                const minAllowed = item.start_date || todayStr;
                                                if (newStart && newStart < minAllowed) {
                                                  showWarning('Start Date cannot be a past date');
                                                  return;
                                                }
                                                handleUpdateLabour(item.id, l.id, 'start_date', newStart);
                                                if (l.end_date && l.end_date < newStart) {
                                                  handleUpdateLabour(item.id, l.id, 'end_date', newStart);
                                                }
                                              }}
                                            />
                                          </div>
                                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', minWidth: 0 }}>
                                            <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>End Date</label>
                                            <input
                                              type="date"
                                              className="form-input"
                                              value={l.end_date || ''}
                                              min={l.start_date || item.start_date || todayStr}
                                              onChange={e => {
                                                const newEnd = e.target.value;
                                                const minAllowed = l.start_date || item.start_date || todayStr;
                                                if (newEnd && newEnd < minAllowed) {
                                                  showWarning(l.start_date ? 'End Date cannot be earlier than Start Date' : 'End Date cannot be a past date');
                                                  return;
                                                }
                                                handleUpdateLabour(item.id, l.id, 'end_date', newEnd);
                                              }}
                                            />
                                          </div>
                                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                                            <label style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                                              {l.labour_type === 'daily' ? 'Days' : l.labour_type === 'project' || l.labour_type === 'contractor' ? 'Qty / Units' : 'Hours'}
                                            </label>
                                            <input type="number" min="0" step="0.5" className="form-input" placeholder="0" value={l.hours || ''} onChange={e => handleUpdateLabour(item.id, l.id, 'hours', Math.max(0, Number(e.target.value) || 0))} />
                                          </div>
                                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                                            <label style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Rate ({selectedCurrency.symbol})</label>
                                            <input type="number" min="0" step="0.01" className="form-input" placeholder="0.00" value={l.rate || ''} onChange={e => handleUpdateLabour(item.id, l.id, 'rate', Math.max(0, Number(e.target.value) || 0))} />
                                          </div>
                                        </div>

                                        {/* Calculation summary footer */}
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

                            {/* Material Section */}
                            {quotationType === 'combined' && (
                              <div style={{ paddingTop: '0.75rem' }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.6rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.9rem', fontWeight: 600, color: 'var(--info)' }}>
                                    <Package size={16} /> MATERIAL & EQUIPMENT DETAILS
                                  </div>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                    <button
                                      type="button"
                                      onClick={() => handleAddEquipment(item.id)}
                                      style={{
                                        fontSize: '0.75rem',
                                        color: '#b45309',
                                        background: 'rgba(245, 158, 11, 0.1)',
                                        border: '1px dashed rgba(245, 158, 11, 0.4)',
                                        padding: '0.25rem 0.6rem',
                                        borderRadius: 'var(--radius-sm)',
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
                                      onClick={() => handleAddMaterial(item.id)}
                                      style={{ fontSize: '0.75rem', color: 'var(--info)', background: 'rgba(6, 182, 212, 0.08)', border: '1px dashed rgba(6, 182, 212, 0.3)', padding: '0.25rem 0.6rem', borderRadius: 'var(--radius-sm)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.2rem', }}
                                    >
                                      <Plus size={12} /> Add Material
                                    </button>
                                  </div>
                                </div>

                                {item.materials.length > 0 ? (
                                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem', marginTop: '0.5rem' }}>
                                    {item.materials.map((m, idx) => (
                                      <div
                                        key={m.id}
                                        style={{
                                          background: 'var(--bg-card)',
                                          border: '1px solid var(--border-color)',
                                          borderLeft: m.material_name?.toLowerCase().includes('equipment') ? '4px solid #f59e0b' : '4px solid #06b6d4',
                                          borderRadius: '10px',
                                          padding: '1rem',
                                          display: 'flex',
                                          flexDirection: 'column',
                                          gap: '0.85rem',
                                          boxShadow: '0 2px 8px rgba(0, 0, 0, 0.04)',
                                          transition: 'border-color 0.15s ease',
                                        }}
                                      >
                                        {/* Card Header with Item #, Cost badge, and Remove button */}
                                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', paddingBottom: '0.65rem', borderBottom: '1px solid var(--border-color)' }}>
                                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                            {m.material_name?.toLowerCase().includes('equipment') ? (
                                              <span style={{ fontSize: '0.72rem', fontWeight: 700, padding: '0.2rem 0.5rem', borderRadius: '4px', background: 'rgba(245, 158, 11, 0.15)', color: '#b45309', letterSpacing: '0.3px', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                                                <Truck size={11} /> EQUIPMENT #{idx + 1}
                                              </span>
                                            ) : (
                                              <span style={{ fontSize: '0.72rem', fontWeight: 700, padding: '0.2rem 0.5rem', borderRadius: '4px', background: 'rgba(6, 182, 212, 0.15)', color: '#0891b2', letterSpacing: '0.3px' }}>
                                                MATERIAL #{idx + 1}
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
                                              onClick={() => handleRemoveMaterial(item.id, m.id)}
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
                                                transition: 'all 0.15s ease',
                                              }}
                                              title="Remove item"
                                            >
                                              <Trash2 size={14} />
                                            </button>
                                          </div>
                                        </div>

                                        {/* Row 1: Material Name + Unit (Spacious 2-column) */}
                                        <div
                                          style={{
                                            display: 'grid',
                                            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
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
                                                    handleUpdateMaterial(item.id, m.id, 'material_id', null);
                                                    handleUpdateMaterial(item.id, m.id, 'material_name', `[Equipment Rent] ${eq.equipment_name} (${eq.equipment_code})`);
                                                    handleUpdateMaterial(item.id, m.id, 'unit', rentalUnit);
                                                    handleUpdateMaterial(item.id, m.id, 'rate', rentalRate);
                                                    return;
                                                  }
                                                }

                                                const rawId = strVal.startsWith('mat_') ? strVal.replace('mat_', '') : strVal;
                                                const found = materialsList.find(x => String(x.material_id || x.id) === rawId);
                                                if (found) {
                                                  handleUpdateMaterial(item.id, m.id, 'material_id', found.material_id || found.id);
                                                  handleUpdateMaterial(item.id, m.id, 'material_name', found.material_name);
                                                  if (found.unit) handleUpdateMaterial(item.id, m.id, 'unit', found.unit);
                                                  const r = Number(found.billing_rate || found.rate || found.purchase_rate || 0);
                                                  if (r > 0) handleUpdateMaterial(item.id, m.id, 'rate', r);
                                                } else {
                                                  handleUpdateMaterial(item.id, m.id, 'material_id', null);
                                                  handleUpdateMaterial(item.id, m.id, 'material_name', strVal);
                                                }
                                              }}
                                              placeholder="Select material or equipment on rent..."
                                            />
                                          </div>
                                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', minWidth: '80px' }}>
                                            <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Unit</label>
                                            <input
                                              className="form-input"
                                              placeholder="e.g. Kg, Pcs"
                                              value={m.unit || ''}
                                              onChange={e => handleUpdateMaterial(item.id, m.id, 'unit', e.target.value)}
                                              style={{ width: '100%', minWidth: '80px' }}
                                            />
                                          </div>
                                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', minWidth: 0 }}>
                                            <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Start Date</label>
                                            <input
                                              type="date"
                                              className="form-input"
                                              value={m.start_date || ''}
                                              min={item.start_date || todayStr}
                                              onChange={e => {
                                                const newStart = e.target.value;
                                                const minAllowed = item.start_date || todayStr;
                                                if (newStart && newStart < minAllowed) {
                                                  showWarning('Start Date cannot be a past date');
                                                  return;
                                                }
                                                handleUpdateMaterial(item.id, m.id, 'start_date', newStart);
                                                if (m.end_date && m.end_date < newStart) {
                                                  handleUpdateMaterial(item.id, m.id, 'end_date', newStart);
                                                }
                                              }}
                                            />
                                          </div>
                                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', minWidth: 0 }}>
                                            <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>End Date</label>
                                            <input
                                              type="date"
                                              className="form-input"
                                              value={m.end_date || ''}
                                              min={m.start_date || item.start_date || todayStr}
                                              onChange={e => {
                                                const newEnd = e.target.value;
                                                const minAllowed = m.start_date || item.start_date || todayStr;
                                                if (newEnd && newEnd < minAllowed) {
                                                  showWarning(m.start_date ? 'End Date cannot be earlier than Start Date' : 'End Date cannot be a past date');
                                                  return;
                                                }
                                                handleUpdateMaterial(item.id, m.id, 'end_date', newEnd);
                                              }}
                                            />
                                          </div>
                                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                                            <label style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Quantity</label>
                                            <input type="number" min="0" step="0.01" className="form-input" placeholder="0" value={m.quantity || ''} onChange={e => handleUpdateMaterial(item.id, m.id, 'quantity', Number(e.target.value))} />
                                          </div>
                                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                                            <label style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Rate ({selectedCurrency.symbol})</label>
                                            <input type="number" min="0" step="0.01" className="form-input" placeholder="0.00" value={m.rate || ''} onChange={e => handleUpdateMaterial(item.id, m.id, 'rate', Number(e.target.value))} />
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
                                    ))}
                                  </div>
                                ) : (
                                  <div style={{ padding: '0.85rem 1rem', background: 'var(--bg-secondary)', border: '1px dashed var(--border-color)', borderRadius: '8px', fontSize: '0.8rem', color: 'var(--text-muted)', textAlign: 'center' }}>
                                    No materials added yet. Click <strong>+ Add Material</strong> to specify items.
                                  </div>
                                )}
                              </div>
                            )}

                            {/* Contractor Section */}
                            {((quotationType === 'combined' || quotationType === 'labour') && ((item.contractors?.length || 0) > 0)) && (
                              <div style={{ paddingTop: '0.75rem', borderTop: '1px dashed var(--border-color)' }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.6rem' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.9rem', fontWeight: 600, color: '#8b5cf6' }}>
                                    <span>🤝</span> CONTRACTOR DETAILS ({item.contractors?.length})
                                  </div>
                                </div>

                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                                  {item.contractors?.map((c) => (
                                    <div
                                      key={c.id}
                                      style={{
                                        background: 'var(--bg-secondary)',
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
                                        onClick={() => handleRemoveContractor(item.id, c.id)}
                                        style={{ position: 'absolute', top: '0.75rem', right: '0.75rem', color: 'var(--danger)', background: 'rgba(239, 68, 68, 0.1)', width: '26px', height: '26px', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '4px', border: 'none', cursor: 'pointer' }}
                                        title="Remove Contractor"
                                      >
                                        <Trash2 size={13} />
                                      </button>

                                      <div className="grid-responsive-4" style={{ paddingRight: '2.5rem' }}>
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                                          <label style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Contractor / Subcontractor</label>
                                          <input
                                            className="form-input"
                                            value={c.contractor_name}
                                            onChange={(e) => handleUpdateContractor(item.id, c.id, 'contractor_name', e.target.value)}
                                            placeholder="Contractor Firm Name"
                                          />
                                        </div>
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                                          <label style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Work Description</label>
                                          <input
                                            className="form-input"
                                            value={c.work_description}
                                            onChange={(e) => handleUpdateContractor(item.id, c.id, 'work_description', e.target.value)}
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
                                            onChange={(e) => handleUpdateContractor(item.id, c.id, 'quantity', Number(e.target.value))}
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
                                            onChange={(e) => handleUpdateContractor(item.id, c.id, 'rate', Number(e.target.value))}
                                          />
                                        </div>
                                      </div>

                                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                        <span>Calculation: {Number(c.quantity || 1)} × {selectedCurrency.symbol} {Number(c.rate || 0).toFixed(2)}</span>
                                        <span style={{ fontWeight: 600, color: '#8b5cf6' }}>Subtotal: {selectedCurrency.symbol} {Number(c.amount || 0).toFixed(2)}</span>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                            {/* Equipment Section */}
                            {(quotationType === 'combined' && ((item.equipment?.length || 0) > 0)) && (
                              <div style={{ paddingTop: '0.75rem', borderTop: '1px dashed var(--border-color)' }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.6rem' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.9rem', fontWeight: 600, color: '#b45309' }}>
                                    <span>🚜</span> EQUIPMENT DETAILS ({item.equipment?.length})
                                  </div>
                                </div>

                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                                  {item.equipment?.map((eq) => (
                                    <div
                                      key={eq.id}
                                      style={{
                                        background: 'var(--bg-secondary)',
                                        border: '1px solid var(--border-color)',
                                        borderLeft: '4px solid #f59e0b',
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
                                        onClick={() => handleRemoveEquipment(item.id, eq.id)}
                                        style={{ position: 'absolute', top: '0.75rem', right: '0.75rem', color: 'var(--danger)', background: 'rgba(239, 68, 68, 0.1)', width: '26px', height: '26px', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '4px', border: 'none', cursor: 'pointer' }}
                                        title="Remove Equipment"
                                      >
                                        <Trash2 size={13} />
                                      </button>

                                      <div className="grid-responsive-4" style={{ paddingRight: '2.5rem' }}>
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                                          <label style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Equipment Name</label>
                                          <input
                                            className="form-input"
                                            value={eq.equipment_name}
                                            onChange={(e) => handleUpdateEquipment(item.id, eq.id, 'equipment_name', e.target.value)}
                                            placeholder="Equipment / Machinery"
                                          />
                                        </div>
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                                          <label style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Usage Duration (Hrs / Days)</label>
                                          <input
                                            type="number"
                                            min="0"
                                            step="0.5"
                                            className="form-input"
                                            value={eq.usage_duration || ''}
                                            onChange={(e) => handleUpdateEquipment(item.id, eq.id, 'usage_duration', Number(e.target.value))}
                                          />
                                        </div>
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                                          <label style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Rate ({selectedCurrency.symbol})</label>
                                          <input
                                            type="number"
                                            min="0"
                                            step="0.01"
                                            className="form-input"
                                            value={eq.rate || ''}
                                            onChange={(e) => handleUpdateEquipment(item.id, eq.id, 'rate', Number(e.target.value))}
                                          />
                                        </div>
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                                          <label style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Remarks</label>
                                          <input
                                            className="form-input"
                                            value={eq.remarks || ''}
                                            onChange={(e) => handleUpdateEquipment(item.id, eq.id, 'remarks', e.target.value)}
                                            placeholder="Rental notes / meter hours"
                                          />
                                        </div>
                                      </div>

                                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                        <span>Calculation: {Number(eq.usage_duration || 1)} hrs × {selectedCurrency.symbol} {Number(eq.rate || 0).toFixed(2)}</span>
                                        <span style={{ fontWeight: 600, color: '#b45309' }}>Subtotal: {selectedCurrency.symbol} {Number(eq.amount || 0).toFixed(2)}</span>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                            {/* Other Expenses Section */}
                            {(quotationType === 'combined' && ((item.other_expenses?.length || 0) > 0)) && (
                              <div style={{ paddingTop: '0.75rem', borderTop: '1px dashed var(--border-color)' }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.6rem' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.9rem', fontWeight: 600, color: '#10b981' }}>
                                    <span>💼</span> OTHER EXPENSES ({item.other_expenses?.length})
                                  </div>
                                </div>

                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                                  {item.other_expenses?.map((oth) => (
                                    <div
                                      key={oth.id}
                                      style={{
                                        background: 'var(--bg-secondary)',
                                        border: '1px solid var(--border-color)',
                                        borderLeft: '4px solid #10b981',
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
                                        onClick={() => handleRemoveOtherExpense(item.id, oth.id)}
                                        style={{ position: 'absolute', top: '0.75rem', right: '0.75rem', color: 'var(--danger)', background: 'rgba(239, 68, 68, 0.1)', width: '26px', height: '26px', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '4px', border: 'none', cursor: 'pointer' }}
                                        title="Remove Expense"
                                      >
                                        <Trash2 size={13} />
                                      </button>

                                      <div className="grid-responsive-4" style={{ paddingRight: '2.5rem' }}>
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                                          <label style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Expense Category</label>
                                          <input
                                            className="form-input"
                                            value={oth.expense_category}
                                            onChange={(e) => handleUpdateOtherExpense(item.id, oth.id, 'expense_category', e.target.value)}
                                            placeholder="e.g. Permits / Site Overhead"
                                          />
                                        </div>
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                                          <label style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Description</label>
                                          <input
                                            className="form-input"
                                            value={oth.description}
                                            onChange={(e) => handleUpdateOtherExpense(item.id, oth.id, 'description', e.target.value)}
                                            placeholder="Description / Reason"
                                          />
                                        </div>
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                                          <label style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Qty</label>
                                          <input
                                            type="number"
                                            min="0"
                                            step="1"
                                            className="form-input"
                                            value={oth.quantity || ''}
                                            onChange={(e) => handleUpdateOtherExpense(item.id, oth.id, 'quantity', Number(e.target.value))}
                                          />
                                        </div>
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                                          <label style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Rate / Amount ({selectedCurrency.symbol})</label>
                                          <input
                                            type="number"
                                            min="0"
                                            step="0.01"
                                            className="form-input"
                                            value={oth.rate || ''}
                                            onChange={(e) => handleUpdateOtherExpense(item.id, oth.id, 'rate', Number(e.target.value))}
                                          />
                                        </div>
                                      </div>

                                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                        <span>Calculation: {Number(oth.quantity || 1)} × {selectedCurrency.symbol} {Number(oth.rate || 0).toFixed(2)}</span>
                                        <span style={{ fontWeight: 600, color: '#10b981' }}>Subtotal: {selectedCurrency.symbol} {Number(oth.amount || 0).toFixed(2)}</span>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                            {/* WBS Cost Summary */}
                            <div style={{
                              marginTop: '1rem',
                              paddingTop: '0.75rem',
                              borderTop: '1px solid var(--border-color)',
                              display: 'flex',
                              justifyContent: 'flex-end'
                            }}>
                              <div style={{
                                background: 'var(--bg-secondary)',
                                border: '1px solid var(--border-color)',
                                borderRadius: '8px',
                                padding: '1rem',
                                minWidth: '280px'
                              }}>
                                <h4 style={{ margin: '0 0 0.75rem 0', fontSize: '0.85rem', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>WBS Cost Summary</h4>

                                {item.labours?.length > 0 && (
                                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.4rem', fontSize: '0.88rem' }}>
                                    <span style={{ color: 'var(--text-muted)' }}>👷 Labour Cost:</span>
                                    <span style={{ fontWeight: 600 }}>{selectedCurrency.symbol} {item.labours.reduce((sum, l) => sum + Number(l.amount || 0), 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                                  </div>
                                )}
                                {(item.contractors?.length || 0) > 0 && (
                                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.4rem', fontSize: '0.88rem' }}>
                                    <span style={{ color: 'var(--text-muted)' }}>🤝 Contractor Cost:</span>
                                    <span style={{ fontWeight: 600 }}>{selectedCurrency.symbol} {(item.contractors || []).reduce((sum, c) => sum + Number(c.amount || 0), 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                                  </div>
                                )}
                                {item.materials?.length > 0 && (
                                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.4rem', fontSize: '0.88rem' }}>
                                    <span style={{ color: 'var(--text-muted)' }}>📦 Material Cost:</span>
                                    <span style={{ fontWeight: 600 }}>{selectedCurrency.symbol} {item.materials.reduce((sum, m) => sum + Number(m.amount || 0), 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                                  </div>
                                )}
                                {(item.equipment?.length || 0) > 0 && (
                                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.4rem', fontSize: '0.88rem' }}>
                                    <span style={{ color: 'var(--text-muted)' }}>🚜 Equipment Cost:</span>
                                    <span style={{ fontWeight: 600 }}>{selectedCurrency.symbol} {(item.equipment || []).reduce((sum, eq) => sum + Number(eq.amount || 0), 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                                  </div>
                                )}
                                {(item.other_expenses?.length || 0) > 0 && (
                                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.4rem', fontSize: '0.88rem' }}>
                                    <span style={{ color: 'var(--text-muted)' }}>💼 Other Expenses:</span>
                                    <span style={{ fontWeight: 600 }}>{selectedCurrency.symbol} {(item.other_expenses || []).reduce((sum, oth) => sum + Number(oth.amount || 0), 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                                  </div>
                                )}

                                {(() => {
                                  const lCost = (item.labours || []).reduce((sum, l) => sum + Number(l.amount || 0), 0);
                                  const cCost = (item.contractors || []).reduce((sum, c) => sum + Number(c.amount || 0), 0);
                                  const mCost = (item.materials || []).reduce((sum, m) => sum + Number(m.amount || 0), 0);
                                  const eqCost = (item.equipment || []).reduce((sum, eq) => sum + Number(eq.amount || 0), 0);
                                  const othCost = (item.other_expenses || []).reduce((sum, oth) => sum + Number(oth.amount || 0), 0);
                                  const total = lCost + cCost + mCost + eqCost + othCost;
                                  return (
                                    <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: '0.5rem', borderTop: '1px solid var(--border-color)', fontSize: '1.05rem', color: 'var(--text-primary)' }}>
                                      <strong>WBS Total:</strong>
                                      <strong style={{ color: 'var(--accent-primary)' }}>{selectedCurrency.symbol} {total.toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong>
                                    </div>
                                  );
                                })()}
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Step 2 Navigation Footer */}
              {!showAllSteps && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.75rem' }}>
                  <Button
                    variant="outline"
                    type="button"
                    onClick={() => setActiveStep(1)}
                    style={{ fontWeight: 600 }}
                  >
                    ← Back to Client Setup
                  </Button>
                  <Button
                    variant="primary"
                    type="button"
                    onClick={() => setActiveStep((quotationType === 'discipline' || quotationType === 'labour' || quotationType === 'combined' || quotationType === 'materials') ? 3 : 4)}
                    style={{ fontWeight: 700 }}
                  >
                    {(quotationType === 'discipline' || quotationType === 'labour' || quotationType === 'combined' || quotationType === 'materials') ? 'Next: Payment Milestones Schedule →' : 'Next: Terms & Conditions →'}
                  </Button>
                </div>
              )}
            </>
          )}

          {/* ═══════════════════════════════════════════════════════════════ */}
          {/* STEP 3: PAYMENT MILESTONES SCHEDULE (Discipline / Labour / Materials) */}
          {/* ═══════════════════════════════════════════════════════════════ */}
          {(quotationType === 'discipline' || quotationType === 'labour' || quotationType === 'combined' || quotationType === 'materials') && (showAllSteps || activeStep === 3) && (
            <>
              {isPaymentSlabsSectionVisible && (
                <div className="glass-card" style={{ padding: '1.25rem' }}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '0.5rem',
                      marginBottom: '1rem',
                      paddingBottom: '0.5rem',
                      borderBottom: '1px solid var(--border-color)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '1rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                      <Calendar size={18} color="var(--accent-primary)" />
                      <span>4. Vendor Payment Slabs (% Payable to Vendor) ({paymentSlabs.length} milestones)</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <Button
                        variant="outline"
                        onClick={handleLoadStandardSlabs}
                        style={{ padding: '0.35rem 0.65rem', fontSize: '0.82rem' }}
                      >
                        Reset 5 Standard Slabs
                      </Button>
                      <Button
                        variant="secondary"
                        onClick={handleAddSlab}
                        style={{ padding: '0.35rem 0.65rem', fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}
                      >
                        <Plus size={14} /> Add Milestone
                      </Button>
                    </div>
                  </div>

                  {/* Visual Percentage Allocation Progress Bar */}
                  {(() => {
                    const totalPct = paymentSlabs.reduce((sum, s) => sum + Number(s.percentage || 0), 0);
                    const is100 = Math.abs(totalPct - 100) < 0.05;
                    return (
                      <div style={{ marginBottom: '1rem', padding: '0.75rem', borderRadius: '8px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem', fontSize: '0.8rem', fontWeight: 600 }}>
                          <span style={{ color: 'var(--text-secondary)' }}>Milestone Allocation: <strong>{totalPct.toFixed(1)}% / 100%</strong></span>
                          <span style={{ color: is100 ? 'var(--success)' : 'var(--danger)', fontWeight: 700 }}>
                            {is100 ? '✓ Balanced (100%)' : `⚠ ${totalPct < 100 ? `${(100 - totalPct).toFixed(1)}% Remaining` : `${(totalPct - 100).toFixed(1)}% Over-allocated`}`}
                          </span>
                        </div>
                        <div style={{ width: '100%', height: '8px', borderRadius: '4px', background: 'rgba(100, 116, 139, 0.2)', overflow: 'hidden' }}>
                          <div
                            style={{
                              width: `${Math.min(100, totalPct)}%`,
                              height: '100%',
                              background: is100 ? '#10b981' : totalPct > 100 ? '#ef4444' : '#4f46e5',
                              transition: 'width 0.3s ease',
                            }}
                          />
                        </div>
                      </div>
                    );
                  })()}

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.6rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                      <ArrowRightLeft size={13} />
                      <span>Table scrolls horizontally on compact screens for full milestone & amount visibility</span>
                    </div>
                  </div>

                  <div className="quotation-table-container">
                    <table className="quotation-slabs-table" style={{ width: '100%', minWidth: '920px', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                      <thead>
                        <tr style={{ background: 'var(--bg-secondary)', borderBottom: '2px solid var(--border-color)' }}>
                          <th style={{ padding: '0.65rem 0.5rem', textAlign: 'center', width: '40px' }}>#</th>
                          <th style={{ padding: '0.65rem 0.5rem', width: '170px' }}>Milestone / Stage Name</th>
                          <th style={{ padding: '0.65rem 0.5rem', minWidth: '200px' }}>Trigger / Milestone Description</th>
                          <th style={{ padding: '0.65rem 0.5rem', width: '100px', textAlign: 'right' }}>% Share</th>
                          <th style={{ padding: '0.65rem 0.5rem', width: '130px', textAlign: 'right' }}>Main Amount ({selectedCurrency.symbol})</th>
                          <th style={{ padding: '0.65rem 0.5rem', width: '120px', textAlign: 'right' }}>Tax / Discount ({selectedCurrency.symbol})</th>
                          <th style={{ padding: '0.65rem 0.5rem', width: '150px', textAlign: 'right' }}>Total Amount ({selectedCurrency.symbol})</th>
                          <th style={{ padding: '0.65rem 0.5rem', width: '40px', textAlign: 'center' }}></th>
                        </tr>
                      </thead>
                      <tbody>
                        {paymentSlabs.map((slab, idx) => {
                          const pct = Number(slab.percentage || 0);
                          const baseAmt = Math.round(((calculations.netSubtotal * pct) / 100) * 100) / 100;
                          const slabAmt = Math.round(((calculations.grandTotal * pct) / 100) * 100) / 100;
                          const taxDiscAmt = Math.round((slabAmt - baseAmt) * 100) / 100;

                          return (
                            <tr key={slab.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                              <td style={{ textAlign: 'center', fontWeight: 600, color: 'var(--text-muted)' }}>{idx + 1}</td>
                              <td>
                                <input
                                  className="form-input"
                                  style={{ fontSize: '0.82rem', padding: '0.35rem 0.5rem', fontWeight: 600, width: '100%' }}
                                  value={slab.slab_name}
                                  onChange={(e) => handleUpdateSlab(slab.id, { slab_name: e.target.value })}
                                  placeholder="e.g. Booking Advance"
                                />
                              </td>
                              <td style={{ position: 'relative' }}>
                                {(() => {
                                  const isExpanded = !!expandedSlabDescIds[slab.id] || activeSlabFocusId === slab.id;
                                  return (
                                    <div style={{ position: 'relative', width: '100%' }}>
                                      <textarea
                                        className="form-input"
                                        rows={isExpanded ? 3 : 1}
                                        style={{
                                          fontSize: '0.82rem',
                                          padding: '0.35rem 1.6rem 0.35rem 0.5rem',
                                          width: '100%',
                                          minHeight: isExpanded ? '78px' : '34px',
                                          height: isExpanded ? 'auto' : '34px',
                                          resize: isExpanded ? 'vertical' : 'none',
                                          transition: 'min-height 0.2s ease, border-color 0.2s ease',
                                          whiteSpace: 'pre-wrap',
                                          lineHeight: '1.3',
                                          background: isExpanded ? 'var(--bg-primary)' : undefined,
                                          boxShadow: isExpanded ? '0 4px 12px rgba(0,0,0,0.1)' : 'none',
                                          zIndex: isExpanded ? 5 : 1,
                                          position: isExpanded ? 'relative' : 'static',
                                        }}
                                        value={slab.description || ''}
                                        onFocus={() => setActiveSlabFocusId(slab.id)}
                                        onBlur={() => setActiveSlabFocusId(null)}
                                        onChange={(e) => handleUpdateSlab(slab.id, { description: e.target.value })}
                                        placeholder="e.g. Payable upon agreement signing (click to expand)"
                                      />
                                      <button
                                        type="button"
                                        tabIndex={-1}
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setExpandedSlabDescIds((prev) => ({ ...prev, [slab.id]: !prev[slab.id] }));
                                        }}
                                        title={isExpanded ? 'Collapse' : 'Expand full description'}
                                        style={{
                                          position: 'absolute',
                                          right: '4px',
                                          top: '6px',
                                          zIndex: 6,
                                          background: 'transparent',
                                          border: 'none',
                                          cursor: 'pointer',
                                          padding: '2px',
                                          color: isExpanded ? 'var(--accent-primary)' : 'var(--text-muted)',
                                          display: 'flex',
                                          alignItems: 'center',
                                        }}
                                      >
                                        {isExpanded ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
                                      </button>
                                    </div>
                                  );
                                })()}
                              </td>
                              <td>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', justifyContent: 'flex-end' }}>
                                  <input
                                    type="number"
                                    step="0.1"
                                    min="0"
                                    max="100"
                                    className="form-input"
                                    style={{ fontSize: '0.82rem', padding: '0.35rem 0.5rem', textAlign: 'right', width: '75px' }}
                                    value={slab.percentage}
                                    onChange={(e) => handleUpdateSlab(slab.id, { percentage: parseFloat(e.target.value) || 0 })}
                                  />
                                  <span style={{ fontWeight: 600, color: 'var(--text-muted)' }}>%</span>
                                </div>
                              </td>
                              <td style={{ textAlign: 'right', fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.84rem', whiteSpace: 'nowrap' }}>
                                {selectedCurrency.symbol} {baseAmt.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </td>
                              <td style={{ textAlign: 'right', fontWeight: 600, fontSize: '0.82rem', whiteSpace: 'nowrap', color: taxDiscAmt >= 0 ? '#10b981' : '#ef4444' }}>
                                {taxDiscAmt >= 0 ? '+' : ''}{selectedCurrency.symbol} {taxDiscAmt.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </td>
                              <td style={{ textAlign: 'right', fontWeight: 700, color: '#4f46e5', fontSize: '0.88rem', whiteSpace: 'nowrap' }}>
                                {selectedCurrency.symbol} {slabAmt.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </td>
                              <td style={{ textAlign: 'center' }}>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveSlab(slab.id)}
                                  style={{
                                    padding: '0.25rem',
                                    background: 'transparent',
                                    border: 'none',
                                    color: 'var(--danger)',
                                    cursor: 'pointer',
                                  }}
                                  title="Remove Milestone"
                                >
                                  <Trash2 size={15} />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot>
                        {(() => {
                          const totalPct = paymentSlabs.reduce((sum, s) => sum + Number(s.percentage || 0), 0);
                          const totalBaseAmt = paymentSlabs.reduce((sum, s) => sum + Math.round(((calculations.netSubtotal * Number(s.percentage || 0)) / 100) * 100) / 100, 0);
                          const totalSlabAmt = paymentSlabs.reduce((sum, s) => sum + Math.round(((calculations.grandTotal * Number(s.percentage || 0)) / 100) * 100) / 100, 0);
                          const totalTaxDiscAmt = Math.round((totalSlabAmt - totalBaseAmt) * 100) / 100;
                          const is100 = Math.abs(totalPct - 100) < 0.05;
                          return (
                            <tr style={{ background: 'var(--bg-secondary)', fontWeight: 700, borderTop: '2px solid var(--border-color)' }}>
                              <td colSpan={3} style={{ padding: '0.75rem', textAlign: 'right' }}>Total Payment Schedule:</td>
                              <td style={{ padding: '0.75rem', textAlign: 'right', color: is100 ? 'var(--success)' : 'var(--danger)', whiteSpace: 'nowrap' }}>
                                {totalPct.toFixed(1)}% {is100 ? '✓' : '(Must be 100%)'}
                              </td>
                              <td style={{ padding: '0.75rem', textAlign: 'right', color: 'var(--text-primary)', fontSize: '0.88rem', whiteSpace: 'nowrap' }}>
                                {selectedCurrency.symbol} {totalBaseAmt.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              </td>
                              <td style={{ padding: '0.75rem', textAlign: 'right', fontSize: '0.85rem', whiteSpace: 'nowrap', color: totalTaxDiscAmt >= 0 ? '#10b981' : '#ef4444' }}>
                                {totalTaxDiscAmt >= 0 ? '+' : ''}{selectedCurrency.symbol} {totalTaxDiscAmt.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              </td>
                              <td style={{ padding: '0.75rem', textAlign: 'right', color: 'var(--accent-primary)', fontSize: '1rem', whiteSpace: 'nowrap' }}>
                                {selectedCurrency.symbol} {totalSlabAmt.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                              </td>
                              <td></td>
                            </tr>
                          );
                        })()}
                      </tfoot>
                    </table>
                  </div>
                </div>
              )}

              {/* Step 3 Navigation Footer */}
              {!showAllSteps && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.75rem' }}>
                  <Button
                    variant="outline"
                    type="button"
                    onClick={() => setActiveStep(2)}
                    style={{ fontWeight: 600 }}
                  >
                    ← Back to Scope & BOQ
                  </Button>
                  <Button
                    variant="primary"
                    type="button"
                    onClick={() => setActiveStep(4)}
                    style={{ fontWeight: 700 }}
                  >
                    Next: Terms & Supporting Documents →
                  </Button>
                </div>
              )}
            </>
          )}

          {/* ═══════════════════════════════════════════════════════════════ */}
          {/* STEP 4: TERMS & CONDITIONS & SUPPORTING DOCUMENTS              */}
          {/* ═══════════════════════════════════════════════════════════════ */}
          {(showAllSteps || activeStep === 4) && (
            <>
              {/* 5. TERMS & CONDITIONS (Only shown if terms are available in selected template) */}
              {isTermsSectionVisible && (
                <div className="glass-card" style={{ padding: '1.25rem' }}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '0.5rem',
                      marginBottom: '1rem',
                      paddingBottom: '0.5rem',
                      borderBottom: '1px solid var(--border-color)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '1rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                      <FileText size={18} color="var(--accent-primary)" />
                      <span>5. Terms & Conditions</span>
                    </div>
                    <Button
                      variant="secondary"
                      onClick={handleAddCustomTerm}
                      style={{ padding: '0.35rem 0.65rem', fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}
                    >
                      <Plus size={14} /> Add Custom Term
                    </Button>
                  </div>

                  {/* Template Multi-select Badges */}
                  <div style={{ marginBottom: '1rem' }}>
                    <label className="form-label">Available Master Terms Templates:</label>
                    <MultiSelectDropdown
                      options={termsTemplates.map(tpl => ({ value: tpl.template_id, label: tpl.template_name }))}
                      selectedValues={selectedTermsTemplateIds}
                      onChange={handleTermsTemplatesChange}
                      placeholder="Select Terms Templates..."
                    />
                  </div>

                  {/* Terms List */}
                  {termsSnapshots.length === 0 ? (
                    <div style={{ padding: '1rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                      No terms selected. Click any template above or "+ Add Custom Term".
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                      {termsSnapshots.map((t, idx) => (
                        <div
                          key={idx}
                          style={{
                            padding: '0.75rem 1rem',
                            borderRadius: 'var(--radius-sm)',
                            background: 'var(--border-color)',
                            border: '1px solid var(--border-color)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '0.4rem',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                            <input
                              className="form-input"
                              style={{ fontWeight: 600, fontSize: '0.85rem', flex: 1 }}
                              value={t.title}
                              onChange={(e) => handleUpdateTerm(idx, 'title', e.target.value)}
                              placeholder="Clause Title"
                            />
                            <button
                              type="button"
                              onClick={() => handleRemoveTerm(idx)}
                              style={{
                                padding: '0.3rem 0.5rem',
                                borderRadius: '4px',
                                border: 'none',
                                background: 'none',
                                color: 'var(--danger)',
                                cursor: 'pointer',
                              }}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                          <textarea
                            className="form-input"
                            rows={2}
                            value={t.description}
                            onChange={(e) => handleUpdateTerm(idx, 'description', e.target.value)}
                            placeholder="Clause Description..."
                            style={{ resize: 'vertical', fontSize: '0.82rem' }}
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* 6. DOCUMENTS & ATTACHMENTS */}
              <div className="glass-card" style={{ padding: '1.25rem' }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '0.5rem',
                    marginBottom: '1rem',
                    paddingBottom: '0.5rem',
                    borderBottom: '1px solid var(--border-color)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '1rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                    <Paperclip size={18} color="var(--teal)" />
                    <span>6. Supporting Documents ({documentsList.length})</span>
                  </div>
                  <label
                    style={{
                      padding: '0.35rem 0.75rem',
                      borderRadius: 'var(--radius-sm)',
                      background: 'var(--accent-primary)',
                      color: '#ffffff',
                      fontSize: '0.82rem',
                      fontWeight: 500,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.35rem',
                    }}
                  >
                    <Upload size={14} /> Upload Files
                    <input
                      type="file"
                      multiple
                      accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg"
                      onChange={handleFileUpload}
                      style={{ display: 'none' }}
                    />
                  </label>
                </div>

                {documentsList.length === 0 ? (
                  <div
                    style={{
                      padding: '1.5rem',
                      textAlign: 'center',
                      color: 'var(--text-muted)',
                      border: '1px dashed var(--border-color)',
                      borderRadius: 'var(--radius-md)',
                      fontSize: '0.85rem',
                    }}
                  >
                    <Upload size={20} style={{ margin: '0 auto 0.5rem auto', opacity: 0.6 }} />
                    <p>No documents uploaded.</p>
                    <p style={{ fontSize: '0.75rem', marginTop: '0.2rem' }}>
                      Supports PDF, Excel, Word, and Image files.
                    </p>
                  </div>
                ) : (
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                      gap: '0.75rem',
                    }}
                  >
                    {documentsList.map((doc) => (
                      <div
                        key={doc.id}
                        style={{
                          padding: '0.75rem',
                          borderRadius: 'var(--radius-sm)',
                          background: 'var(--border-color)',
                          border: '1px solid var(--border-color)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '0.5rem',
                        }}
                      >
                        <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          <div style={{ fontWeight: 600, fontSize: '0.85rem', color: 'var(--text-primary)', textOverflow: 'ellipsis', overflow: 'hidden' }}>
                            {doc.file_name}
                          </div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                            {doc.file_size ? `${(doc.file_size / 1024).toFixed(1)} KB` : 'Uploaded'}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveDocument(doc.id)}
                          style={{
                            padding: '0.25rem',
                            background: 'none',
                            border: 'none',
                            color: 'var(--danger)',
                            cursor: 'pointer',
                            flexShrink: 0,
                          }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Step 4 Navigation Footer */}
              {!showAllSteps && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.75rem' }}>
                  <Button
                    variant="outline"
                    type="button"
                    onClick={() => setActiveStep(3)}
                    style={{ fontWeight: 600 }}
                  >
                    ← Back to Payment Milestones
                  </Button>
                  <Button
                    variant="primary"
                    type="button"
                    onClick={() => handleSubmit('pending_approval')}
                    disabled={isSubmitting}
                    style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 700 }}
                  >
                    <Send size={16} /> {isEditMode ? 'Update & Submit' : 'Save & Submit'}
                  </Button>
                </div>
              )}
            </>
          )}
        </div>

        {/* ── RIGHT COLUMN: STICKY FINANCIAL SUMMARY ───────────────────── */}
        <div style={{ position: 'sticky', top: '1.5rem', maxHeight: 'calc(100vh - 3rem)', overflowY: 'auto' }}>
          <div className="glass-card" style={{ padding: '1.25rem' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                fontSize: '1rem',
                fontWeight: 600,
                color: 'var(--text-primary)',
                marginBottom: '1rem',
                paddingBottom: '0.5rem',
                borderBottom: '1px solid var(--border-color)',
              }}
            >
              <DollarSign size={18} color="var(--success)" />
              <span>Financial Summary</span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', fontSize: '0.88rem' }}>
              {calculations.labourSubtotal > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                  <span>👷 Labour Subtotal:</span>
                  <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                    {selectedCurrency.symbol} {calculations.labourSubtotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </span>
                </div>
              )}

              {calculations.contractorSubtotal > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                  <span>🤝 Contractor Subtotal:</span>
                  <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                    {selectedCurrency.symbol} {calculations.contractorSubtotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </span>
                </div>
              )}

              {calculations.materialSubtotal > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                  <span>📦 Material Subtotal:</span>
                  <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                    {selectedCurrency.symbol} {calculations.materialSubtotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </span>
                </div>
              )}

              {calculations.equipmentSubtotal > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                  <span>🚜 Equipment Subtotal:</span>
                  <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                    {selectedCurrency.symbol} {calculations.equipmentSubtotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </span>
                </div>
              )}

              {calculations.otherExpensesSubtotal > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                  <span>💼 Other Expenses Subtotal:</span>
                  <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                    {selectedCurrency.symbol} {calculations.otherExpensesSubtotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </span>
                </div>
              )}

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  paddingTop: '0.5rem',
                  borderTop: '1px solid var(--border-color)',
                  fontWeight: 600,
                  color: 'var(--text-primary)',
                }}
              >
                <span>Net Subtotal:</span>
                <span>
                  {selectedCurrency.symbol} {calculations.netSubtotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </span>
              </div>

              {/* Discount Input (Fixed or Percentage) */}
              <div style={{ paddingTop: '0.4rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.3rem' }}>
                  <label className="form-label" style={{ margin: 0, fontSize: '0.8rem', fontWeight: 600 }}>Discount:</label>
                  <div style={{ display: 'flex', gap: '0.2rem' }}>
                    <button
                      type="button"
                      onClick={() => setDiscountMode('fixed')}
                      style={{
                        padding: '0.15rem 0.4rem',
                        fontSize: '0.72rem',
                        borderRadius: '4px',
                        border: '1px solid var(--border-color)',
                        background: discountMode === 'fixed' ? 'var(--accent-primary)' : 'transparent',
                        color: discountMode === 'fixed' ? '#ffffff' : 'var(--text-secondary)',
                        cursor: 'pointer',
                        fontWeight: 600,
                      }}
                    >
                      {selectedCurrency.symbol} Fixed
                    </button>
                    <button
                      type="button"
                      onClick={() => setDiscountMode('percentage')}
                      style={{
                        padding: '0.15rem 0.4rem',
                        fontSize: '0.72rem',
                        borderRadius: '4px',
                        border: '1px solid var(--border-color)',
                        background: discountMode === 'percentage' ? 'var(--accent-primary)' : 'transparent',
                        color: discountMode === 'percentage' ? '#ffffff' : 'var(--text-secondary)',
                        cursor: 'pointer',
                        fontWeight: 600,
                      }}
                    >
                      % Percent
                    </button>
                  </div>
                </div>
                {discountMode === 'percentage' ? (
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="100"
                    className="form-input"
                    placeholder="0.00 %"
                    value={discountPercent}
                    onChange={(e) => setDiscountPercent(e.target.value)}
                  />
                ) : (
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    className="form-input"
                    placeholder="0.00"
                    value={formData.discount_amount}
                    onChange={(e) => setFormData({ ...formData, discount_amount: e.target.value })}
                  />
                )}
                {calculations.discountAmount > 0 && (
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.25rem', display: 'flex', justifyContent: 'space-between' }}>
                    <span>Post-discount Taxable:</span>
                    <strong style={{ color: 'var(--text-primary)' }}>{selectedCurrency.symbol} {calculations.taxableAmount.toFixed(2)}</strong>
                  </div>
                )}
              </div>

              {/* Tax Master Multi-Selection */}
              <div style={{ paddingTop: '0.4rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.3rem' }}>
                  <label className="form-label" style={{ marginBottom: 0, fontSize: '0.8rem', fontWeight: 600 }}>
                    Applicable Taxes (from Master):
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowAllTaxes((prev) => !prev)}
                    style={{
                      fontSize: '0.72rem',
                      background: 'none',
                      border: 'none',
                      color: 'var(--accent-primary)',
                      cursor: 'pointer',
                      fontWeight: 600,
                      textDecoration: 'underline',
                      padding: 0,
                    }}
                  >
                    {showAllTaxes ? `Filter for ${selectedCurrency.currency_code}` : 'Show All Taxes'}
                  </button>
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginBottom: '0.35rem' }}>
                  {!showAllTaxes ? (
                    <span>Applicable to <strong>{selectedCurrency.currency_code} ({selectedCurrency.currency_name})</strong>:</span>
                  ) : (
                    <span>All Master Taxes ({taxesList.length} total):</span>
                  )}
                </div>
                <MultiSelectDropdown
                  options={displayedTaxes.map((tax) => ({
                    value: tax.tax_id,
                    label: `${tax.tax_name} (${tax.tax_percentage}%)${tax.country_name ? ` • ${tax.country_name}` : tax.country_code ? ` • ${tax.country_code}` : ''}`,
                  }))}
                  selectedValues={selectedTaxIds}
                  onChange={(vals) => setSelectedTaxIds(vals.map(Number))}
                  placeholder={`Select Taxes for ${selectedCurrency.currency_code}...`}
                />
              </div>

              {/* Detailed Calculated Taxes */}
              {calculations.taxDetails.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', paddingTop: '0.4rem' }}>
                  {calculations.taxDetails.map((td) => (
                    <div key={td.tax_id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                        <span>{td.tax_name}</span>
                        <input
                          type="number"
                          className="form-input"
                          style={{ width: '60px', padding: '0.1rem 0.25rem', height: 'auto', fontSize: '0.75rem' }}
                          value={td.tax_percentage}
                          onChange={(e) => setCustomTaxRates(prev => ({ ...prev, [td.tax_id]: Number(e.target.value) }))}
                        />
                        <span>%</span>
                      </div>
                      <span>
                        {selectedCurrency.symbol} {td.calculated_amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {/* Grand Total */}
              <div
                style={{
                  marginTop: '0.75rem',
                  paddingTop: '0.85rem',
                  borderTop: '2px solid var(--accent-primary)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                    Grand Total
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--accent-primary)' }}>
                    Currency: {selectedCurrency.currency_code}
                  </div>
                </div>
                <div
                  style={{
                    fontSize: '1.25rem',
                    fontWeight: 700,
                    color: 'var(--accent-primary)',
                  }}
                >
                  {selectedCurrency.symbol} {calculations.grandTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </div>
              </div>
            </div>

            {/* Quick Action Buttons inside sidebar for desktop */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginTop: '1.25rem' }}>
              <Button
                variant="primary"
                onClick={() => handleSubmit('pending_approval')}
                disabled={isSubmitting}
                style={{ width: '100%', justifyContent: 'center' }}
              >
                <Send size={16} /> {isEditMode ? 'Update & Submit' : 'Save & Submit'}
              </Button>
              <Button
                variant="secondary"
                onClick={() => handleSubmit('pending_approval', true)}
                disabled={isSubmitting}
                style={{ width: '100%', justifyContent: 'center', borderColor: '#3b82f6', color: '#3b82f6' }}
              >
                <Mail size={16} /> {isEditMode ? 'Update & Send Email' : 'Save & Send Email'}
              </Button>
              <Button
                variant="secondary"
                onClick={() => handleSubmit('draft')}
                disabled={isSubmitting}
                style={{ width: '100%', justifyContent: 'center' }}
              >
                <Save size={16} /> Save Draft
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* ── STICKY BOTTOM ACTION BAR ─────────────────────────────────── */}
      <div
        style={{
          position: 'fixed',
          bottom: 0,
          left: 0,
          right: 0,
          background: 'var(--bg-glass)',
          backdropFilter: 'blur(12px)',
          borderTop: '1px solid var(--border-color)',
          padding: '0.85rem 2rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          zIndex: 40,
          boxShadow: 'var(--shadow-lg)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
          <Button variant="secondary" onClick={onBack} disabled={isSubmitting}>
            Cancel
          </Button>
          <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }} className="hide-mobile">
            All updates calculate in real-time.
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <Button variant="secondary" onClick={() => handleSubmit('draft')} disabled={isSubmitting}>
            <Save size={16} /> Save Draft
          </Button>
          <Button variant="secondary" onClick={() => handleSubmit('pending_approval', true)} disabled={isSubmitting} style={{ borderColor: '#3b82f6', color: '#3b82f6' }}>
            <Mail size={16} /> {isEditMode ? 'Update & Send Email' : 'Save & Send Email'}
          </Button>
          <Button variant="primary" onClick={() => handleSubmit('pending_approval')} disabled={isSubmitting}>
            <Send size={16} /> {isEditMode ? 'Update & Submit' : 'Save & Submit'}
          </Button>
        </div>
      </div>

      {/* ── QUICK CUSTOMER CREATION MODAL ────────────────────────────── */}
      <Modal
        isOpen={isQuickCustomerOpen}
        onClose={() => setIsQuickCustomerOpen(false)}
        title={
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Building2 size={18} color="var(--accent-primary)" />
            <span>Quick Register Customer</span>
          </div>
        }
      >
        <form onSubmit={handleQuickCustomerSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <FormInput
            label="Customer / Company Name"
            placeholder="e.g. Al Habtoor Group LLC"
            value={quickCustomerData.customer_name}
            onChange={(e) => setQuickCustomerData({ ...quickCustomerData, customer_name: e.target.value })}
            required
          />

          <FormInput
            label="Contact Person"
            placeholder="Primary contact person name"
            value={quickCustomerData.contact_person}
            onChange={(e) => setQuickCustomerData({ ...quickCustomerData, contact_person: e.target.value })}
          />

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <FormInput
              label="Contact Phone"
              placeholder="+971 50 123 4567"
              value={quickCustomerData.contact_number}
              onChange={(e) => setQuickCustomerData({ ...quickCustomerData, contact_number: e.target.value })}
            />
            <FormInput
              label="Email Address"
              type="email"
              placeholder="client@company.com"
              value={quickCustomerData.email}
              onChange={(e) => setQuickCustomerData({ ...quickCustomerData, email: e.target.value })}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div>
              <label className="form-label">Billing Currency</label>
              <select
                className="form-select"
                value={quickCustomerData.currency_id || formData.currency_id}
                onChange={(e) => setQuickCustomerData({ ...quickCustomerData, currency_id: e.target.value })}
              >
                <option value="">-- Match Quotation Currency --</option>
                {currenciesList.map((c) => (
                  <option key={c.currency_id} value={String(c.currency_id)}>
                    {c.currency_code} ({c.symbol}) - {c.currency_name}
                  </option>
                ))}
              </select>
            </div>
            <FormInput
              label="Address / Location"
              placeholder="e.g. Business Bay, Dubai, UAE"
              value={quickCustomerData.address}
              onChange={(e) => setQuickCustomerData({ ...quickCustomerData, address: e.target.value })}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.75rem' }}>
            <Button type="button" variant="secondary" onClick={() => setIsQuickCustomerOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={isCreatingCustomer}>
              {isCreatingCustomer ? 'Saving...' : 'Save & Select'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* PDF Preview Modal */}
      <Modal
        isOpen={isPdfModalOpen}
        onClose={() => setIsPdfModalOpen(false)}
        title="Quotation PDF Preview"
        size="xl"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <Button
              type="button"
              variant="primary"
              onClick={() => handlePreviewOrDownloadPdf('download')}
              style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}
            >
              <Download size={15} /> Download PDF
            </Button>
          </div>
          {pdfPreviewUrl ? (
            <iframe
              src={pdfPreviewUrl}
              title="Quotation PDF Preview"
              style={{ width: '100%', height: '72vh', border: '1px solid var(--border-color)', borderRadius: '8px' }}
            />
          ) : (
            <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>
              Generating PDF preview...
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
};

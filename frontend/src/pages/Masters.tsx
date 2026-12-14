import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { useWorkCategory } from '../context/WorkCategoryContext';
import { useModuleFilter } from '../context/ModuleFilterContext';
import { apiRequest } from '../services/api';
import { DataTable, Column } from '../components/common/DataTable';
import { Button } from '../components/common/Button';
import { Modal } from '../components/common/Modal';
import { FormInput } from '../components/forms/FormInput';
import { FormSelect } from '../components/forms/FormSelect';
import { Badge } from '../components/common/Badge';
import {
  LucideIcon, Plus, Edit, Eye, Trash2, Power, Sparkles, Loader2, FileText,
  CheckCircle, AlertCircle, FolderKanban, Layers, Package, Users,
  Briefcase, Ruler, Building2, Coins, Percent, CalendarCheck, Sliders,
  Wrench, Warehouse, Receipt, ChevronLeft, ChevronRight
} from 'lucide-react';
import { showSuccess, showError, showWarning } from '../utils/toast';
import { useConfirm } from '../context/ConfirmationContext';
import { WbsTemplates } from './WbsTemplates';
import { Employees } from './Employees';
import { Labours } from './Labours';
import { Materials } from './Materials';
import { QuotationFormatTemplates } from './QuotationFormatTemplates';
import { InvoiceManagement } from './InvoiceManagement';
import { LabourDisciplineTemplates } from './LabourDisciplineTemplates';
import { LabourMastersPanel } from '../components/masters/LabourMastersPanel';
import { LayoutTemplate } from 'lucide-react';

export type MasterTab =
  | 'project_types'
  | 'allocation_categories'
  | 'wbs_templates'
  | 'terms_templates'
  | 'materials'
  | 'equipment'
  | 'stores'
  | 'employees'
  | 'labour_types'
  | 'labour_masters'
  | 'labour_discipline_templates'
  | 'units'
  | 'communities'
  | 'currencies'
  | 'taxes'
  | 'calendars'
  | 'invoice_templates'
  | 'quotation_format_templates';

export type MasterCategoryKey = 'templates' | 'workforce' | 'project_work' | 'procurement' | 'financial';

export const MASTER_CATEGORIES: { key: MasterCategoryKey; label: string }[] = [
  { key: 'templates', label: 'Templates' },
  { key: 'workforce', label: 'Workforce & Employees' },
  { key: 'project_work', label: 'Project & Work Masters' },
  { key: 'procurement', label: 'Procurement & Inventory Masters' },
  { key: 'financial', label: 'Financial & Configuration Masters' },
];

export interface MasterTabDef {
  key: MasterTab;
  label: string;
  icon: LucideIcon;
  slug: string;
  category: MasterCategoryKey;
  modules?: ('discipline' | 'labour' | 'materials' | 'shared')[];
}

export const masterTabDefinitions: MasterTabDef[] = [
  // A. Templates
  { key: 'quotation_format_templates', label: 'Discipline Quotation Templates', icon: LayoutTemplate, slug: 'quotation-formats', category: 'templates', modules: ['discipline', 'labour', 'materials'] },
  { key: 'invoice_templates', label: 'Invoice Management', icon: Receipt, slug: 'invoice-management', category: 'templates', modules: ['discipline', 'labour', 'materials', 'shared'] },
  { key: 'wbs_templates', label: 'Discipline Templates', icon: Layers, slug: 'wbs-templates', category: 'templates', modules: ['discipline', 'labour', 'materials'] },
  { key: 'terms_templates', label: 'Terms & Conditions', icon: FileText, slug: 'terms', category: 'templates', modules: ['discipline', 'shared'] },
  // B. Workforce & Employees
  { key: 'employees', label: 'Employee Master', icon: Users, slug: 'employees', category: 'workforce', modules: ['discipline', 'labour', 'shared'] },
  { key: 'labour_types', label: 'Labour / Contractor', icon: Briefcase, slug: 'labour', category: 'workforce', modules: ['labour'] },
  { key: 'labour_masters', label: 'Labour Categories, Skills & Rates', icon: Sliders, slug: 'labour-masters', category: 'workforce', modules: ['labour'] },
  // C. Project & Work Masters
  { key: 'project_types', label: 'Project Types', icon: FolderKanban, slug: 'project-types', category: 'project_work', modules: ['discipline', 'labour', 'materials', 'shared'] },
  { key: 'allocation_categories', label: 'Allocation Categories', icon: Layers, slug: 'allocation-categories', category: 'project_work', modules: ['discipline', 'labour', 'materials', 'shared'] },
  { key: 'units', label: 'Units & Disciplines', icon: Ruler, slug: 'units', category: 'project_work', modules: ['discipline', 'materials', 'shared'] },
  { key: 'communities', label: 'Communities', icon: Building2, slug: 'communities', category: 'project_work', modules: ['shared'] },
  { key: 'calendars', label: 'Calendars & Holidays', icon: CalendarCheck, slug: 'calendars', category: 'project_work', modules: ['labour', 'shared'] },
  // D. Procurement & Inventory Masters
  { key: 'materials', label: 'Materials', icon: Package, slug: 'materials', category: 'procurement', modules: ['materials'] },
  { key: 'equipment', label: 'Equipment & Plant', icon: Wrench, slug: 'equipment', category: 'procurement', modules: ['materials'] },
  { key: 'stores', label: 'Stores & Warehouses', icon: Warehouse, slug: 'stores', category: 'procurement', modules: ['materials'] },
  // E. Financial & Configuration Masters
  { key: 'currencies', label: 'Currency', icon: Coins, slug: 'currency', category: 'financial', modules: ['discipline', 'labour', 'materials', 'shared'] },
  { key: 'taxes', label: 'Taxes', icon: Percent, slug: 'taxes', category: 'financial', modules: ['discipline', 'labour', 'materials', 'shared'] },
];

export function parseMasterTab(tabStr?: string): MasterTab {
  if (!tabStr) return 'project_types';
  const clean = tabStr.toLowerCase().replace(/_/g, '-');
  if (clean === 'quotation-formats' || clean === 'quotation-format-templates' || clean === 'quotation_format_templates' || clean === 'discipline-items' || clean === 'discipline-item-templates' || clean === 'discipline_item_templates') return 'quotation_format_templates';
  if (clean === 'invoice-management' || clean === 'invoice-management-templates' || clean === 'invoice-templates' || clean === 'invoice-template' || clean === 'invoice_templates' || clean === 'invoice_management' || clean === 'invoice-formats') return 'invoice_templates';
  if (clean === 'wbs-templates' || clean === 'wbs' || clean === 'wbs-template') return 'wbs_templates';
  if (clean === 'terms' || clean === 'terms-templates' || clean === 'terms_templates' || clean === 'terms-and-conditions') return 'terms_templates';
  if (clean === 'materials' || clean === 'material') return 'materials';
  if (clean === 'equipment' || clean === 'machinery' || clean === 'plant') return 'equipment';
  if (clean === 'stores' || clean === 'store' || clean === 'warehouses' || clean === 'warehouse') return 'stores';
  if (clean === 'employees' || clean === 'employee') return 'employees';
  if (clean === 'labour-discipline-templates' || clean === 'labour_discipline_templates') return 'labour_discipline_templates';
  if (clean === 'labour-masters' || clean === 'labour_masters') return 'labour_masters';
  if (clean === 'labour' || clean === 'labours' || clean === 'contractor' || clean === 'contractors' || clean === 'labour-types' || clean === 'labour_types') return 'labour_types';
  if (clean === 'units' || clean === 'unit' || clean === 'disciplines' || clean === 'discipline') return 'units';
  if (clean === 'communities' || clean === 'community') return 'communities';
  if (clean === 'currency' || clean === 'currencies') return 'currencies';
  if (clean === 'taxes' || clean === 'tax') return 'taxes';
  if (clean === 'calendars' || clean === 'calendar' || clean === 'holidays') return 'calendars';
  if (clean === 'allocation-categories' || clean === 'allocation_categories' || clean === 'allocation-category') return 'allocation_categories';
  if (clean === 'project-types' || clean === 'project_types') return 'project_types';
  return 'project_types';
}

export function masterTabToSlug(tab: MasterTab): string {
  const match = masterTabDefinitions.find(t => t.key === tab);
  return match ? match.slug : 'project-types';
}

interface MastersProps {
  initialTab?: string;
  initialAction?: string;
  onNavigate?: (page: string) => void;
}

// Auto short-form code generator helper
function generateShortCode(name: string, fallback = 'CODE'): string {
  if (!name || !name.trim()) return '';
  const clean = name.trim().replace(/[^a-zA-Z0-9\s]/g, ' ');
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length === 0) return fallback;
  if (words.length === 1) {
    return words[0].substring(0, 4).toUpperCase();
  }
  return words.map(w => w[0]).join('').substring(0, 6).toUpperCase();
}

export const Masters: React.FC<MastersProps> = ({ initialTab, initialAction, onNavigate }) => {
  const { hasPermission, user } = useAuth();
  const isAdminOrSuperAdmin = user?.role_name === 'Admin' || user?.role_name === 'Super Admin';
  const { moduleFilter } = useModuleFilter();
  const { clientModuleConfiguration, isLabourEnabled, isMaterialEnabled, isDisciplineEnabled } = useWorkCategory();

  const isLabourWorkspace = clientModuleConfiguration === 'labour_only' || (clientModuleConfiguration === 'all_modules' && moduleFilter === 'labour');
  const isMaterialsWorkspace = clientModuleConfiguration === 'materials_only' || (clientModuleConfiguration === 'all_modules' && moduleFilter === 'materials');
  const isDisciplineWorkspace = clientModuleConfiguration === 'discipline_only' || (clientModuleConfiguration === 'all_modules' && moduleFilter === 'discipline');

  const visibleTabs = useMemo(() => {
    return masterTabDefinitions.filter((tab) => {
      if (isDisciplineWorkspace) return tab.modules?.includes('discipline') || tab.modules?.includes('shared');
      if (isLabourWorkspace) return tab.modules?.includes('labour') || tab.modules?.includes('shared');
      if (isMaterialsWorkspace) return tab.modules?.includes('materials') || tab.modules?.includes('shared');
      // All modules / mixed mode:
      if (tab.modules?.includes('discipline') && !tab.modules?.includes('shared') && !isDisciplineEnabled) return false;
      if (tab.modules?.includes('labour') && !tab.modules?.includes('shared') && !isLabourEnabled) return false;
      if (tab.modules?.includes('materials') && !tab.modules?.includes('shared') && !isMaterialEnabled) return false;
      return true;
    });
  }, [isDisciplineWorkspace, isLabourWorkspace, isMaterialsWorkspace, isDisciplineEnabled, isLabourEnabled, isMaterialEnabled]);

  const [activeTab, setActiveTab] = useState<MasterTab>(() => {
    const parsed = parseMasterTab(initialTab);
    return parsed;
  });
  const [data, setData] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);



  // Sync initialTab when provided or changed
  useEffect(() => {
    if (initialTab) {
      setActiveTab(parseMasterTab(initialTab));
    }
  }, [initialTab]);

  // Guard against navigating to hidden tabs via direct URL / query string
  useEffect(() => {
    if (visibleTabs.length > 0 && !visibleTabs.some(t => t.key === activeTab)) {
      if (activeTab === 'quotation_format_templates') {
        showWarning('Quotation Templates are only available within the Discipline and Labour modules.');
      }
      handleTabChange(visibleTabs[0].key);
    }
  }, [activeTab, visibleTabs]);

  // Auto-open create modal if initialAction === 'create' for native tabs
  useEffect(() => {
    if (initialAction === 'create') {
      const parsed = parseMasterTab(initialTab);
      if (['project_types', 'terms_templates', 'units', 'communities', 'currencies', 'taxes', 'calendars'].includes(parsed)) {
        handleOpenModal();
      }
    }
  }, [initialAction, initialTab]);

  const handleTabChange = (key: MasterTab) => {
    setActiveTab(key);
    const slug = masterTabToSlug(key);
    const targetUrl = `masters?tab=${slug}`;
    if (onNavigate) {
      onNavigate(targetUrl);
    } else {
      window.location.hash = `#/${targetUrl}`;
    }
    sessionStorage.setItem('saved_page', targetUrl);
  };

  // Modal States
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formData, setFormData] = useState<any>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isManualCode, setIsManualCode] = useState(false);
  const [togglingId, setTogglingId] = useState<any>(null);

  // View Modal State
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [viewingItem, setViewingItem] = useState<any>(null);

  // State for dropdown options
  const [vendorsList, setVendorsList] = useState<{ vendor_id: number; vendor_name: string; vendor_type: string }[]>([]);
  const [formProjectTypesList, setFormProjectTypesList] = useState<any[]>([]);
  const [formUnitsList, setFormUnitsList] = useState<any[]>([]);
  const [projectsList, setProjectsList] = useState<{ project_id: number; project_name: string; project_code: string }[]>([]);

  useEffect(() => {
    fetchData();
  }, [activeTab]);

  const fetchData = async () => {
    if (activeTab === 'wbs_templates' || activeTab === 'employees' || activeTab === 'labour_types' || activeTab === 'labour_masters' || activeTab === 'materials' || activeTab === 'quotation_format_templates' || activeTab === 'invoice_templates') {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    let endpoint = '';
    if (activeTab === 'project_types') endpoint = '/masters/project-types?all=true';
    if (activeTab === 'allocation_categories') {
      endpoint = '/masters/allocation-categories';
      apiRequest<any[]>('/masters/project-types').then((r) => {
        if (r.success && r.data) setFormProjectTypesList(r.data);
      });
      apiRequest<any[]>('/masters/units').then((r) => {
        if (r.success && r.data) setFormUnitsList(r.data);
      });
    }
    if (activeTab === 'communities') endpoint = '/masters/communities';
    if (activeTab === 'terms_templates') endpoint = '/terms-templates?all=true';
    if (activeTab === 'currencies') endpoint = '/masters/currencies?all=true';
    if (activeTab === 'taxes') endpoint = '/masters/taxes?all=true';
    if (activeTab === 'units') endpoint = '/masters/disciplines?all=true';
    if (activeTab === 'calendars') endpoint = '/masters/calendars';
    if (activeTab === 'equipment') {
      endpoint = '/equipment';
      if (vendorsList.length === 0) {
        apiRequest<any[]>('/vendors').then((res) => {
          if (res.success && res.data) setVendorsList(res.data);
        });
      }
    }
    if (activeTab === 'stores') {
      endpoint = '/procurement/stores?all=true';
      if (projectsList.length === 0) {
        apiRequest<any[]>('/projects').then((res) => {
          if (res.success && res.data) setProjectsList(res.data);
        });
      }
    }

    const res = await apiRequest<any[]>(endpoint);
    if (res.success && res.data) {
      setData(res.data);
    }
    setIsLoading(false);
  };

  const handleOpenModal = (item?: any) => {
    setIsManualCode(!!item); // if editing, preserve existing code without auto-overwriting

    if (activeTab === 'terms_templates') {
      if (item) {
        setFormData({
          ...item,
          items: item.items ? item.items.map((it: any) => ({ ...it, is_mandatory: Boolean(it.is_mandatory) })) : [],
        });
      } else {
        setFormData({
          template_name: '',
          description: '',
          status: 1,
          items: [{ title: '', description: '', is_mandatory: false, sort_order: 1 }],
        });
      }
    } else if (activeTab === 'project_types') {
      setFormData(item ? { ...item } : { type_code: '', type_name: '', description: '', status: 1 });
    } else if (activeTab === 'allocation_categories') {
      setFormData(item ? { ...item } : { category_code: '', category_name: '', project_type_id: '', default_unit_id: '', description: '', status: 'active' });
    } else if (activeTab === 'units') {
      setFormData(item ? { ...item } : { discipline_code: '', discipline_name: '', description: '', status: 1 });
    } else if (activeTab === 'currencies') {
      setFormData(item ? { ...item } : { currency_code: '', currency_name: '', symbol: '', exchange_rate: 1.0, is_base: 0, status: 1 });
    } else if (activeTab === 'taxes') {
      setFormData(item ? { ...item } : { tax_code: '', tax_name: '', tax_type: 'GST', tax_percentage: 18, status: 1 });
    } else if (activeTab === 'communities') {
      setFormData(item ? { ...item } : { community_name: '', state: '' });
    } else if (activeTab === 'calendars') {
      setFormData(item ? { ...item } : { calendar_name: '', working_days_json: '[1,2,3,4,5,6]', working_hours_per_day: 10, status: 1 });
    } else if (activeTab === 'equipment') {
      setFormData(item ? { ...item } : {
        equipment_code: '',
        equipment_name: '',
        ownership_type: 'own',
        vendor_id: '',
        internal_hourly_rate: 0,
        rental_rate: 0,
        rental_rate_unit: 'hour',
        status: 'available'
      });
    } else if (activeTab === 'stores') {
      setFormData(item ? { ...item } : {
        store_code: '',
        store_name: '',
        project_id: '',
        location: '',
        is_active: 1
      });
    } else {
      setFormData(item || {});
    }
    setIsModalOpen(true);
  };

  const handleOpenViewModal = (item: any) => {
    if (activeTab === 'calendars' && item) {
      apiRequest(`/masters/holidays?calendar_id=${item.id}`).then(res => {
        setViewingItem({ ...item, holidays: res.data || [] });
      });
      setViewingItem({ ...item, holidays: [] });
    } else {
      setViewingItem(item);
    }
    setIsViewModalOpen(true);
  };

  const handleToggleStatus = async (item: any) => {
    const currentStatus = item.status !== undefined ? Number(item.status) : 1;
    const newStatus = currentStatus === 1 ? 0 : 1;
    const itemId = item.template_id || item.type_id || item.currency_id || item.tax_id || item.discipline_id || item.id;
    setTogglingId(itemId);

    let res: any;
    if (activeTab === 'terms_templates') {
      res = await apiRequest(`/terms-templates/${item.template_id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: newStatus }),
      });
    } else if (activeTab === 'currencies') {
      res = await apiRequest(`/masters/currencies/${item.currency_id}`, {
        method: 'PUT',
        body: JSON.stringify({ status: newStatus }),
      });
    } else if (activeTab === 'taxes') {
      res = await apiRequest(`/masters/taxes/${item.tax_id}`, {
        method: 'PUT',
        body: JSON.stringify({ status: newStatus }),
      });
    } else if (activeTab === 'project_types') {
      res = await apiRequest(`/masters/project-types/${item.type_id}`, {
        method: 'PUT',
        body: JSON.stringify({ status: newStatus }),
      });
    } else if (activeTab === 'units') {
      res = await apiRequest(`/masters/disciplines/${item.discipline_id}`, {
        method: 'PUT',
        body: JSON.stringify({ status: newStatus }),
      });
    } else if (activeTab === 'calendars') {
      res = await apiRequest(`/masters/calendars/${item.id}`, {
        method: 'PUT',
        body: JSON.stringify({ status: newStatus }),
      });
    } else if (activeTab === 'equipment') {
      const newEqStatus = item.status === 'available' ? 'off_hired' : 'available';
      res = await apiRequest(`/equipment/${item.equipment_id}`, {
        method: 'PUT',
        body: JSON.stringify({ status: newEqStatus }),
      });
    } else if (activeTab === 'stores') {
      const newActive = item.is_active === 1 ? 0 : 1;
      res = await apiRequest(`/procurement/stores/${item.store_id}`, {
        method: 'PUT',
        body: JSON.stringify({ is_active: newActive }),
      });
    }

    setTogglingId(null);
    if (res?.success) {
      showSuccess(`Status updated successfully`);
      fetchData();
    } else {
      showError(res?.message || 'Failed to update status');
    }
  };

  const { confirm } = useConfirm();

  const handleDelete = async (item: any) => {
    const isConfirmed = await confirm({
      title: `Delete ${activeTab.replace('_', ' ')}`,
      message: `Are you sure you want to delete this ${activeTab.replace('_', ' ')}?`,
      confirmText: 'Delete Record',
      type: 'danger',
    });
    if (!isConfirmed) return;

    let endpoint = '';
    if (activeTab === 'terms_templates') endpoint = `/terms-templates/${item.template_id}`;
    if (activeTab === 'allocation_categories') endpoint = `/masters/allocation-categories/${item.id}`;

    if (endpoint) {
      const res = await apiRequest(endpoint, { method: 'DELETE' });
      if (res.success) {
        showSuccess('Record deleted successfully');
        fetchData();
      } else {
        showError(res.message || 'Failed to delete record');
      }
    }
  };

  // Name change handlers with automatic short-form generation
  const handleNameChange = (val: string) => {
    if (activeTab === 'project_types') {
      const updated: any = { ...formData, type_name: val };
      if (!isManualCode) {
        updated.type_code = generateShortCode(val, 'PRJ');
      }
      setFormData(updated);
    } else if (activeTab === 'allocation_categories') {
      const updated: any = { ...formData, category_name: val };
      if (!isManualCode) {
        updated.category_code = generateShortCode(val, 'CAT');
      }
      setFormData(updated);
    } else if (activeTab === 'units') {
      const updated: any = { ...formData, discipline_name: val };
      if (!isManualCode) {
        updated.discipline_code = generateShortCode(val, 'DISC');
      }
      setFormData(updated);
    } else if (activeTab === 'currencies') {
      const updated: any = { ...formData, currency_name: val };
      if (!isManualCode) {
        updated.currency_code = generateShortCode(val, 'CUR');
      }
      setFormData(updated);
    } else if (activeTab === 'taxes') {
      const updated: any = { ...formData, tax_name: val };
      if (!isManualCode) {
        updated.tax_code = generateShortCode(val, 'TAX');
      }
      setFormData(updated);
    } else if (activeTab === 'terms_templates') {
      setFormData({ ...formData, template_name: val });
    } else if (activeTab === 'communities') {
      setFormData({ ...formData, community_name: val });
    } else if (activeTab === 'calendars') {
      setFormData({ ...formData, calendar_name: val });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // Client-side Duplicate Name & Code Validation
    if (activeTab === 'allocation_categories') {
      const trimmedName = (formData.category_name || '').trim().toLowerCase();
      if (!trimmedName) {
        showWarning('Category name cannot be empty');
        return;
      }
      const duplicate = data.find((c) => c.category_name?.trim().toLowerCase() === trimmedName && c.id !== formData.id);
      if (duplicate) {
        showError(`Category "${formData.category_name.trim()}" already exists.`);
        return;
      }
    } else if (activeTab === 'terms_templates') {
      const trimmedName = (formData.template_name || '').trim().toLowerCase();
      if (!trimmedName) {
        showWarning('Template name cannot be empty');
        return;
      }
      const duplicate = data.find(
        (t) => t.template_name.trim().toLowerCase() === trimmedName && t.template_id !== formData.template_id
      );
      if (duplicate) {
        showError(`A Terms & Conditions template named "${formData.template_name.trim()}" already exists. Duplicate templates cannot be created.`);
        return;
      }
    } else if (activeTab === 'project_types') {
      const trimmedName = (formData.type_name || '').trim().toLowerCase();
      const trimmedCode = (formData.type_code || '').trim().toLowerCase();
      const duplicateName = data.find((p) => p.type_name?.trim().toLowerCase() === trimmedName && p.type_id !== formData.type_id);
      if (duplicateName) {
        showError(`A project type named "${formData.type_name.trim()}" already exists.`);
        return;
      }
      const duplicateCode = data.find((p) => p.type_code?.trim().toLowerCase() === trimmedCode && p.type_id !== formData.type_id);
      if (duplicateCode) {
        showError(`A project type with code "${formData.type_code.trim()}" already exists.`);
        return;
      }
    } else if (activeTab === 'units') {
      const trimmedName = (formData.discipline_name || '').trim().toLowerCase();
      const trimmedCode = (formData.discipline_code || '').trim().toLowerCase();
      const duplicateName = data.find((d) => d.discipline_name?.trim().toLowerCase() === trimmedName && d.discipline_id !== formData.discipline_id);
      if (duplicateName) {
        showError(`A discipline named "${formData.discipline_name.trim()}" already exists.`);
        return;
      }
      const duplicateCode = data.find((d) => d.discipline_code?.trim().toLowerCase() === trimmedCode && d.discipline_id !== formData.discipline_id);
      if (duplicateCode) {
        showError(`A discipline with code "${formData.discipline_code.trim()}" already exists.`);
        return;
      }
    } else if (activeTab === 'currencies') {
      const trimmedCode = (formData.currency_code || '').trim().toLowerCase();
      const duplicateCode = data.find((c) => c.currency_code?.trim().toLowerCase() === trimmedCode && c.currency_id !== formData.currency_id);
      if (duplicateCode) {
        showError(`A currency with code "${formData.currency_code.trim()}" already exists.`);
        return;
      }
    } else if (activeTab === 'taxes') {
      const trimmedName = (formData.tax_name || '').trim().toLowerCase();
      const duplicateName = data.find((t) => t.tax_name?.trim().toLowerCase() === trimmedName && t.tax_id !== formData.tax_id);
      if (duplicateName) {
        showError(`A tax named "${formData.tax_name.trim()}" already exists.`);
        return;
      }
    } else if (activeTab === 'communities') {
      const trimmedName = (formData.community_name || '').trim().toLowerCase();
      const duplicateName = data.find((c) => c.community_name?.trim().toLowerCase() === trimmedName && c.community_id !== formData.community_id);
      if (duplicateName) {
        showError(`A community named "${formData.community_name.trim()}" already exists.`);
        return;
      }
    }

    setIsSubmitting(true);

    let endpoint = '';
    let isEdit = false;
    let itemId = '';

    if (activeTab === 'project_types') {
      endpoint = '/masters/project-types';
      isEdit = !!formData.type_id;
      itemId = formData.type_id;
    } else if (activeTab === 'allocation_categories') {
      endpoint = '/masters/allocation-categories';
      isEdit = !!formData.id;
      itemId = formData.id;
    } else if (activeTab === 'communities') {
      endpoint = '/masters/communities';
      isEdit = !!formData.community_id;
      itemId = formData.community_id;
    } else if (activeTab === 'terms_templates') {
      endpoint = '/terms-templates';
      isEdit = !!formData.template_id;
      itemId = formData.template_id;
    } else if (activeTab === 'currencies') {
      endpoint = '/masters/currencies';
      isEdit = !!formData.currency_id;
      itemId = formData.currency_id;
    } else if (activeTab === 'taxes') {
      endpoint = '/masters/taxes';
      isEdit = !!formData.tax_id;
      itemId = formData.tax_id;
    } else if (activeTab === 'units') {
      endpoint = '/masters/disciplines';
      isEdit = !!formData.discipline_id;
      itemId = formData.discipline_id;
    } else if (activeTab === 'calendars') {
      endpoint = '/masters/calendars';
      isEdit = !!formData.id;
      itemId = formData.id;
    } else if (activeTab === 'equipment') {
      endpoint = '/equipment';
      isEdit = !!formData.equipment_id;
      itemId = formData.equipment_id;
    } else if (activeTab === 'stores') {
      endpoint = '/procurement/stores';
      isEdit = !!formData.store_id;
      itemId = formData.store_id;
    }

    const method = isEdit ? 'PUT' : 'POST';
    const submitEndpoint = isEdit ? `${endpoint}/${itemId}` : endpoint;

    const payload = { ...formData };
    if (activeTab === 'terms_templates') {
      payload.items = (formData.items || []).map((it: any, idx: number) => ({
        ...it,
        is_mandatory: it.is_mandatory ? 1 : 0,
        sort_order: idx + 1,
      }));
    }

    const res = await apiRequest(submitEndpoint, {
      method,
      body: JSON.stringify(payload),
    });

    setIsSubmitting(false);

    if (res.success) {
      showSuccess(`${activeTab.replace('_', ' ')} saved successfully`);
      setIsModalOpen(false);
      fetchData();
    } else {
      showError(res.message || 'Failed to save record');
    }
  };

  const getColumns = (): Column<any>[] => {
    if (activeTab === 'project_types') {
      return [
        { header: 'Project Type Name', accessor: 'type_name', sortKey: 'type_name' },
        {
          header: 'Short Code',
          accessor: (r) => (
            <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#38bdf8', background: 'rgba(56,189,248,0.1)', padding: '0.2rem 0.5rem', borderRadius: '4px' }}>
              {r.type_code}
            </span>
          ),
          sortKey: 'type_code'
        },
        { header: 'Description', accessor: (r) => r.description || '—' },
        {
          header: 'Status',
          accessor: (r) => (
            <Badge variant={r.status === 1 ? 'success' : 'secondary'}>
              {r.status === 1 ? 'Active' : 'Inactive'}
            </Badge>
          ),
        },
      ];
    }
    if (activeTab === 'allocation_categories') {
      return [
        { header: 'Category Name', accessor: 'category_name', sortKey: 'category_name' },
        {
          header: 'Code',
          accessor: (r) => (
            <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#818cf8', background: 'rgba(99,102,241,0.12)', padding: '0.2rem 0.5rem', borderRadius: '4px' }}>
              {r.category_code}
            </span>
          ),
          sortKey: 'category_code',
        },
        { header: 'Project Type', accessor: (r) => r.project_type_name || 'All Project Types' },
        { header: 'Default Unit', accessor: (r) => (r.unit_symbol ? `${r.unit_name || ''} (${r.unit_symbol})` : '—') },
        { header: 'Description', accessor: (r) => r.description || '—' },
        {
          header: 'Status',
          accessor: (r) => (
            <Badge variant={r.status === 'active' ? 'success' : 'secondary'}>
              {r.status === 'active' ? 'Active' : 'Inactive'}
            </Badge>
          ),
        },
      ];
    }
    if (activeTab === 'communities') {
      return [
        { header: 'Community Name', accessor: 'community_name', sortKey: 'community_name' },
        { header: 'State/Region', accessor: (r) => r.state || '—' },
      ];
    }
    if (activeTab === 'currencies') {
      return [
        {
          header: 'Code',
          accessor: (r) => (
            <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#10b981', background: 'rgba(16,185,129,0.1)', padding: '0.2rem 0.5rem', borderRadius: '4px' }}>
              {r.currency_code}
            </span>
          ),
          sortKey: 'currency_code'
        },
        { header: 'Currency Name', accessor: 'currency_name', sortKey: 'currency_name' },
        { header: 'Symbol', accessor: 'symbol' },
        { header: 'Exchange Rate', accessor: 'exchange_rate' },
        {
          header: 'Status',
          accessor: (r) => (
            <Badge variant={r.status === 1 ? 'success' : 'secondary'}>
              {r.status === 1 ? 'Active' : 'Inactive'}
            </Badge>
          ),
        },
      ];
    }
    if (activeTab === 'taxes') {
      return [
        { header: 'Tax Name', accessor: 'tax_name', sortKey: 'tax_name' },
        {
          header: 'Tax Code',
          accessor: (r) => (
            <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#f59e0b', background: 'rgba(245,158,11,0.1)', padding: '0.2rem 0.5rem', borderRadius: '4px' }}>
              {r.tax_code || '—'}
            </span>
          )
        },
        { header: 'Percentage', accessor: (r) => `${r.tax_percentage}%`, sortKey: 'tax_percentage' },
        { header: 'Type', accessor: 'tax_type' },
        {
          header: 'Status',
          accessor: (r) => (
            <Badge variant={r.status === 1 ? 'success' : 'secondary'}>
              {r.status === 1 ? 'Active' : 'Inactive'}
            </Badge>
          ),
        },
      ];
    }
    if (activeTab === 'units') {
      return [
        { header: 'Discipline / Unit Name', accessor: 'discipline_name', sortKey: 'discipline_name' },
        {
          header: 'Code',
          accessor: (r) => (
            <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#a855f7', background: 'rgba(168,85,247,0.1)', padding: '0.2rem 0.5rem', borderRadius: '4px' }}>
              {r.discipline_code}
            </span>
          ),
          sortKey: 'discipline_code'
        },
        { header: 'Description', accessor: (r) => r.description || '—' },
        {
          header: 'Status',
          accessor: (r) => (
            <Badge variant={r.status === 1 ? 'success' : 'secondary'}>
              {r.status === 1 ? 'Active' : 'Inactive'}
            </Badge>
          ),
        },
      ];
    }
    if (activeTab === 'labour_types') {
      return [
        { header: 'Labour Name', accessor: 'name', sortKey: 'name' },
        { header: 'Category / Type', accessor: (r) => r.labour_category || r.labour_type || 'Contractor' },
        { header: 'Pay Rate', accessor: (r) => r.hourly_rate ? `₹${r.hourly_rate}/hr` : r.monthly_salary ? `₹${r.monthly_salary}/mo` : r.daily_rate ? `₹${r.daily_rate}/day` : '-' },
        { header: 'Contact', accessor: 'contact_number' },
      ];
    }
    if (activeTab === 'calendars') {
      return [
        { header: 'Calendar Name', accessor: 'calendar_name', sortKey: 'calendar_name' },
        {
          header: 'Working Days', accessor: (r) => {
            try {
              const days = JSON.parse(r.working_days_json);
              const map = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
              return days.map((d: number) => map[d]).join(', ');
            } catch { return '—'; }
          }
        },
        { header: 'Hrs / Day', accessor: 'working_hours_per_day' },
        {
          header: 'Status',
          accessor: (r) => (
            <Badge variant={r.status === 1 ? 'success' : 'secondary'}>
              {r.status === 1 ? 'Active' : 'Inactive'}
            </Badge>
          ),
        },
      ];
    }
    if (activeTab === 'equipment') {
      return [
        {
          header: 'Code',
          accessor: (r) => (
            <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#06b6d4', background: 'rgba(6,182,212,0.1)', padding: '0.2rem 0.5rem', borderRadius: '4px' }}>
              {r.equipment_code}
            </span>
          ),
          sortKey: 'equipment_code'
        },
        { header: 'Equipment Name', accessor: (r) => r.equipment_name || r.name || '-', sortKey: 'equipment_name' },
        {
          header: 'Ownership',
          accessor: (r) => (
            <Badge variant={r.ownership_type === 'own' ? 'success' : 'info'}>
              {r.ownership_type === 'own' ? 'Company Owned' : 'Rented'}
            </Badge>
          ),
          sortKey: 'ownership_type'
        },
        {
          header: 'Rates',
          accessor: (r) => (
            <div style={{ fontSize: '0.82rem' }}>
              {r.ownership_type === 'own' ? (
                <span>₹{Number(r.internal_hourly_rate || 0).toFixed(2)} / hr</span>
              ) : (
                <span>₹{Number(r.rental_rate || 0).toFixed(2)} / {r.rental_rate_unit || 'hr'}</span>
              )}
            </div>
          )
        },
        { header: 'Supplier / Owner', accessor: (r) => r.vendor_name || 'In-House' },
        {
          header: 'Status',
          accessor: (r) => {
            const variantMap: any = { available: 'success', deployed: 'info', breakdown: 'danger', off_hired: 'secondary' };
            return (
              <Badge variant={variantMap[r.status] || 'secondary'}>
                {String(r.status || 'available').toUpperCase()}
              </Badge>
            );
          }
        }
      ];
    }
    if (activeTab === 'stores') {
      return [
        {
          header: 'Store Code',
          accessor: (r) => (
            <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#f97316', background: 'rgba(249,115,22,0.1)', padding: '0.2rem 0.5rem', borderRadius: '4px' }}>
              {r.store_code}
            </span>
          ),
          sortKey: 'store_code'
        },
        { header: 'Store / Warehouse Name', accessor: 'store_name', sortKey: 'store_name' },
        { header: 'Location / Address', accessor: (r) => r.location || '—' },
        {
          header: 'Scope',
          accessor: (r) => (
            <span style={{ fontWeight: 600, color: r.project_id ? '#818cf8' : '#10b981' }}>
              {r.project_name ? `Project: ${r.project_name}` : '🏢 Central Warehouse'}
            </span>
          )
        },
        {
          header: 'Status',
          accessor: (r) => (
            <Badge variant={r.is_active === 1 ? 'success' : 'secondary'}>
              {r.is_active === 1 ? 'Active' : 'Inactive'}
            </Badge>
          )
        }
      ];
    }
    // Terms & Conditions Templates
    return [
      {
        header: 'Template Name',
        accessor: (r) => (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <FileText size={16} color="#818cf8" />
            <span style={{ fontWeight: 600 }}>{r.template_name}</span>
          </div>
        ),
        sortKey: 'template_name'
      },
      { header: 'Description', accessor: (r) => r.description || '—' },
      {
        header: 'Clauses Count',
        accessor: (r) => (
          <span style={{ fontWeight: 600, color: '#818cf8', background: 'rgba(129,140,248,0.1)', padding: '0.2rem 0.6rem', borderRadius: '12px', fontSize: '0.8rem' }}>
            {r.items ? r.items.length : 0} clauses
          </span>
        ),
      },
      {
        header: 'Status',
        accessor: (r) => (
          <Badge variant={r.status === 1 ? 'success' : 'secondary'}>
            {r.status === 1 ? 'Active' : 'Inactive'}
          </Badge>
        ),
      },
    ];
  };

  return (
    <div>
      <div className="page-header" style={{ marginBottom: '1.25rem' }}>
        <div>
          <h1 className="page-title flex items-center gap-2">
            <Sliders size={24} style={{ color: 'var(--accent-primary, #6366f1)' }} />
            Master Management
          </h1>
          <p className="page-subtitle">
            Centralized master repository for project types, Discipline hierarchies, terms & conditions, workforce masters, materials, and enterprise reference configurations.
          </p>
        </div>
      </div>

      {/* Master Tabs Navigation Bar - Clean Responsive Wrap Without Scrolling */}
      <div
        role="tablist"
        aria-label="Master Modules Navigation"
        className="master-tab-bar"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: '0.75rem',
          marginBottom: '1.25rem',
          paddingBottom: '0.75rem',
          borderBottom: '1px solid var(--border-color)',
        }}
      >
        {MASTER_CATEGORIES.map((cat) => {
          const catTabs = visibleTabs.filter((t) => t.category === cat.key);
          if (catTabs.length === 0) return null;
          return (
            <div
              key={cat.key}
              style={{
                background: 'var(--bg-card)',
                border: '1px solid var(--border-color)',
                borderRadius: '10px',
                padding: '0.75rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.45rem',
                minWidth: 0,
              }}
            >
              <div style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-secondary)' }}>
                {cat.label}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                {catTabs.map((tab) => {
                  const isActive = activeTab === tab.key;
                  const Icon = tab.icon;
                  const displayLabel =
                    tab.key === 'quotation_format_templates' && isLabourWorkspace
                      ? 'Labour Quotation Templates'
                      : tab.key === 'quotation_format_templates' && isMaterialsWorkspace
                        ? 'Materials Quotation Templates'
                        : tab.label;
                  return (
                    <button
                      key={tab.key}
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => handleTabChange(tab.key)}
                      style={{
                        width: '100%',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.45rem',
                        padding: '0.42rem 0.65rem',
                        background: isActive ? 'var(--accent-primary, #4f46e5)' : 'var(--bg-secondary, #f8fafc)',
                        border: '1px solid',
                        borderColor: isActive ? 'var(--accent-primary, #4f46e5)' : 'var(--border-color, #e2e8f0)',
                        borderRadius: '7px',
                        color: isActive ? '#ffffff' : 'var(--text-secondary, #64748b)',
                        fontWeight: isActive ? 600 : 500,
                        fontSize: '0.78rem',
                        cursor: 'pointer',
                        textAlign: 'left',
                        whiteSpace: 'normal',
                        wordBreak: 'break-word',
                        transition: 'all 0.15s ease-in-out',
                        outline: 'none',
                      }}
                      title={displayLabel}
                      className={`master-tab-btn ${isActive ? 'active' : ''}`}
                    >
                      <Icon size={14} color={isActive ? '#ffffff' : 'currentColor'} style={{ flexShrink: 0 }} />
                      <span>{displayLabel}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Embedded Master Modules */}
      {activeTab === 'quotation_format_templates' && (
        <QuotationFormatTemplates isEmbedded={true} />
      )}

      {activeTab === 'invoice_templates' && (
        <InvoiceManagement initialTab="templates" isEmbedded={true} />
      )}

      {activeTab === 'wbs_templates' && (
        <WbsTemplates isEmbedded={true} initialAction={initialAction as any} onNavigate={onNavigate} />
      )}

      {activeTab === 'employees' && (
        <Employees isEmbedded={true} initialAction={initialAction as any} onNavigate={onNavigate} />
      )}

      {activeTab === 'labour_types' && (
        <Labours isEmbedded={true} defaultTab="registry" initialAction={initialAction as any} onNavigate={onNavigate} />
      )}

      {activeTab === 'labour_masters' && (
        <LabourMastersPanel />
      )}

      {activeTab === 'labour_discipline_templates' && (
        <LabourDisciplineTemplates isEmbedded={true} />
      )}

      {activeTab === 'materials' && (
        <Materials isMasterOnly={true} onNavigate={onNavigate} />
      )}

      {/* Native Master Modules DataTable */}
      {(activeTab === 'project_types' || activeTab === 'allocation_categories' || activeTab === 'terms_templates' || activeTab === 'units' || activeTab === 'communities' || activeTab === 'currencies' || activeTab === 'taxes' || activeTab === 'calendars' || activeTab === 'equipment' || activeTab === 'stores') && (
        <div className="glass-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.75rem' }}>
            <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              {masterTabDefinitions.find((t) => t.key === activeTab)?.label || 'Master List'}
            </h2>
            <Button variant="primary" onClick={() => handleOpenModal()}>
              <Plus size={16} /> Add New
            </Button>
          </div>
          {isLoading ? (
            <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.75rem' }}>
              <Loader2 size={32} className="spin" color="#6366f1" />
              <span>Loading {activeTab.replace('_', ' ')} data...</span>
            </div>
          ) : (
            <DataTable
              columns={getColumns()}
              data={data}
              searchPlaceholder={`Search ${activeTab.replace('_', ' ')}...`}
              isLoading={false}
              actions={(row) => {
                const rowId = row.template_id || row.type_id || row.currency_id || row.tax_id || row.discipline_id || row.equipment_id || row.store_id;
                const isTogglingThis = togglingId === rowId;

                return (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    {/* View Button */}
                    <Button
                      variant="secondary"
                      onClick={() => handleOpenViewModal(row)}
                      style={{ padding: '0.3rem 0.55rem', fontSize: '0.78rem' }}
                      title="View Details"
                    >
                      <Eye size={13} /> View
                    </Button>

                    {/* Edit Button */}
                    <Button
                      variant="secondary"
                      onClick={() => handleOpenModal(row)}
                      style={{ padding: '0.3rem 0.55rem', fontSize: '0.78rem' }}
                      title="Edit Record"
                    >
                      <Edit size={13} /> Edit
                    </Button>

                    {/* Status Toggle Button */}
                    {(activeTab === 'terms_templates' || activeTab === 'currencies' || activeTab === 'taxes' || activeTab === 'project_types' || activeTab === 'units' || activeTab === 'calendars' || activeTab === 'equipment' || activeTab === 'stores') && (
                      <Button
                        variant="secondary"
                        onClick={() => handleToggleStatus(row)}
                        disabled={isTogglingThis}
                        style={{
                          padding: '0.3rem 0.55rem',
                          fontSize: '0.78rem',
                          color: (row.status === 1 || row.is_active === 1 || row.status === 'available') ? '#10b981' : '#64748b',
                        }}
                        title="Toggle Status"
                      >
                        {isTogglingThis ? <Loader2 size={13} className="spin" /> : <Power size={13} />}
                        {activeTab === 'equipment' ? (row.status === 'available' ? 'Available' : 'Off-Hired') : (row.is_active !== undefined ? (row.is_active === 1 ? 'Active' : 'Inactive') : (row.status === 1 ? 'Active' : 'Inactive'))}
                      </Button>
                    )}

                    {/* Delete Button (Terms templates & Allocation Categories) */}
                    {(activeTab === 'terms_templates' || activeTab === 'allocation_categories') && isAdminOrSuperAdmin && (
                      <Button
                        variant="secondary"
                        onClick={() => handleDelete(row)}
                        style={{ padding: '0.3rem 0.55rem', fontSize: '0.78rem', color: '#ef4444' }}
                        title="Delete Record"
                      >
                        <Trash2 size={13} />
                      </Button>
                    )}
                  </div>
                );
              }}
            />
          )}
        </div>
      )}

      {/* View Modal */}
      {viewingItem && (
        <Modal
          isOpen={isViewModalOpen}
          onClose={() => setIsViewModalOpen(false)}
          title={`View Details — ${activeTab.replace('_', ' ').toUpperCase()}`}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', maxHeight: '75vh', overflowY: 'auto' }}>
            {activeTab === 'terms_templates' && (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <FileText size={20} color="#818cf8" />
                    <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
                      {viewingItem.template_name}
                    </h3>
                  </div>
                  <Badge variant={viewingItem.status === 1 ? 'success' : 'secondary'}>
                    {viewingItem.status === 1 ? 'Active' : 'Inactive'}
                  </Badge>
                </div>
                {viewingItem.description && (
                  <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', margin: 0, background: 'var(--border-color)', padding: '0.65rem', borderRadius: '6px' }}>
                    {viewingItem.description}
                  </p>
                )}

                <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '0.75rem' }}>
                  <h4 style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.75rem' }}>
                    Clauses & Conditions ({viewingItem.items ? viewingItem.items.length : 0})
                  </h4>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    {(viewingItem.items || []).map((it: any, idx: number) => (
                      <div
                        key={idx}
                        style={{
                          padding: '0.75rem 0.95rem',
                          borderRadius: '8px',
                          background: 'var(--border-color)',
                          border: '1px solid var(--border-color)',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                          <span style={{ fontWeight: 600, fontSize: '0.9rem', color: 'var(--text-primary)' }}>
                            {idx + 1}. {it.title}
                          </span>
                          <Badge variant={it.is_mandatory ? 'danger' : 'secondary'}>
                            {it.is_mandatory ? 'Mandatory' : 'Optional'}
                          </Badge>
                        </div>
                        <p style={{ fontSize: '0.83rem', color: 'var(--text-secondary)', margin: 0, whiteSpace: 'pre-line' }}>
                          {it.description || 'No detailed clause description.'}
                        </p>
                      </div>
                    ))}
                    {(!viewingItem.items || viewingItem.items.length === 0) && (
                      <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', textAlign: 'center' }}>No clauses configured in this template.</p>
                    )}
                  </div>
                </div>
              </>
            )}

            {activeTab === 'project_types' && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div><span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Project Type Name:</span> <div style={{ fontWeight: 600 }}>{viewingItem.type_name}</div></div>
                <div><span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Short Code:</span> <div><span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#38bdf8' }}>{viewingItem.type_code}</span></div></div>
                <div style={{ gridColumn: '1 / -1' }}><span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Description:</span> <div>{viewingItem.description || '—'}</div></div>
                <div><span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Status:</span> <div><Badge variant={viewingItem.status === 1 ? 'success' : 'secondary'}>{viewingItem.status === 1 ? 'Active' : 'Inactive'}</Badge></div></div>
              </div>
            )}

            {activeTab === 'allocation_categories' && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div><span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Category Name:</span> <div style={{ fontWeight: 600 }}>{viewingItem.category_name}</div></div>
                <div><span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Category Code:</span> <div><span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#818cf8' }}>{viewingItem.category_code}</span></div></div>
                <div><span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Project Type:</span> <div>{viewingItem.project_type_name || 'All Project Types'}</div></div>
                <div><span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Default Unit:</span> <div>{viewingItem.unit_symbol ? `${viewingItem.unit_name || ''} (${viewingItem.unit_symbol})` : '—'}</div></div>
                <div style={{ gridColumn: '1 / -1' }}><span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Description:</span> <div>{viewingItem.description || '—'}</div></div>
                <div><span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Status:</span> <div><Badge variant={viewingItem.status === 'active' ? 'success' : 'secondary'}>{viewingItem.status}</Badge></div></div>
              </div>
            )}

            {activeTab === 'units' && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div><span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Discipline / Unit Name:</span> <div style={{ fontWeight: 600 }}>{viewingItem.discipline_name}</div></div>
                <div><span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Short Code:</span> <div><span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#a855f7' }}>{viewingItem.discipline_code}</span></div></div>
                <div style={{ gridColumn: '1 / -1' }}><span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Description:</span> <div>{viewingItem.description || '—'}</div></div>
                <div><span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Status:</span> <div><Badge variant={viewingItem.status === 1 ? 'success' : 'secondary'}>{viewingItem.status === 1 ? 'Active' : 'Inactive'}</Badge></div></div>
              </div>
            )}

            {activeTab === 'currencies' && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div><span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Currency Code:</span> <div><span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#10b981' }}>{viewingItem.currency_code}</span></div></div>
                <div><span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Currency Name:</span> <div style={{ fontWeight: 600 }}>{viewingItem.currency_name}</div></div>
                <div><span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Symbol:</span> <div style={{ fontWeight: 600 }}>{viewingItem.symbol}</div></div>
                <div><span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Exchange Rate:</span> <div style={{ fontWeight: 600 }}>{viewingItem.exchange_rate}</div></div>
                <div><span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Status:</span> <div><Badge variant={viewingItem.status === 1 ? 'success' : 'secondary'}>{viewingItem.status === 1 ? 'Active' : 'Inactive'}</Badge></div></div>
              </div>
            )}

            {activeTab === 'taxes' && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div><span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Tax Name:</span> <div style={{ fontWeight: 600 }}>{viewingItem.tax_name}</div></div>
                <div><span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Tax Code:</span> <div><span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#f59e0b' }}>{viewingItem.tax_code || '—'}</span></div></div>
                <div><span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Type:</span> <div>{viewingItem.tax_type || '—'}</div></div>
                <div><span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Percentage:</span> <div style={{ fontWeight: 600 }}>{viewingItem.tax_percentage}%</div></div>
                <div><span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Status:</span> <div><Badge variant={viewingItem.status === 1 ? 'success' : 'secondary'}>{viewingItem.status === 1 ? 'Active' : 'Inactive'}</Badge></div></div>
              </div>
            )}

            {activeTab === 'allocation_categories' && (
              <>
                <FormInput
                  label="Category Name (e.g. 2 BHK Suite, Plot, Phase, Software Module)"
                  type="text"
                  value={formData.category_name || ''}
                  onChange={(e) => handleNameChange(e.target.value)}
                  placeholder="e.g. Residential Unit, Commercial Retail, Consulting Package"
                  required
                />
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.25rem' }}>
                    <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                      Category Code <span style={{ color: '#ef4444' }}>*</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setIsManualCode(false);
                        setFormData({ ...formData, category_code: generateShortCode(formData.category_name, 'CAT') });
                      }}
                      style={{ background: 'none', border: 'none', color: '#6366f1', fontSize: '0.75rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.25rem' }}
                    >
                      <Sparkles size={12} /> Auto Generate
                    </button>
                  </div>
                  <input
                    type="text"
                    value={formData.category_code || ''}
                    onChange={(e) => {
                      setIsManualCode(true);
                      setFormData({ ...formData, category_code: e.target.value.toUpperCase() });
                    }}
                    placeholder="e.g. UNIT, PLOT, PKG"
                    required
                    style={{
                      width: '100%',
                      padding: '0.6rem 0.8rem',
                      borderRadius: '6px',
                      border: '1px solid var(--border-color)',
                      background: 'var(--input-bg)',
                      color: 'var(--text-primary)',
                      fontFamily: 'monospace',
                      fontWeight: 700,
                      fontSize: '0.9rem',
                    }}
                  />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                  <FormSelect
                    label="Applicable Project Type"
                    value={formData.project_type_id ? String(formData.project_type_id) : ''}
                    onChange={(e) => setFormData({ ...formData, project_type_id: e.target.value ? Number(e.target.value) : null })}
                    options={[
                      { value: '', label: 'All Project Types (Universal)' },
                      ...formProjectTypesList.map((pt: any) => ({ value: String(pt.type_id), label: pt.type_name })),
                    ]}
                  />
                  <FormSelect
                    label="Default Measurement Unit"
                    value={formData.default_unit_id ? String(formData.default_unit_id) : ''}
                    onChange={(e) => setFormData({ ...formData, default_unit_id: e.target.value ? Number(e.target.value) : null })}
                    options={[
                      { value: '', label: 'Select Default Unit (Optional)...' },
                      ...formUnitsList.map((u: any) => ({ value: String(u.unit_id), label: `${u.unit_name} (${u.symbol || u.unit_code})` })),
                    ]}
                  />
                </div>
                <FormInput
                  label="Description"
                  type="text"
                  value={formData.description || ''}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Describe this allocation category"
                />
                <FormSelect
                  label="Status"
                  value={formData.status || 'active'}
                  onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                  options={[{ value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive' }]}
                />
              </>
            )}

            {activeTab === 'communities' && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div><span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Community Name:</span> <div style={{ fontWeight: 600 }}>{viewingItem.community_name}</div></div>
                <div><span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>State / Region:</span> <div>{viewingItem.state || '—'}</div></div>
              </div>
            )}

            {activeTab === 'calendars' && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div><span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Calendar Name:</span> <div style={{ fontWeight: 600 }}>{viewingItem.calendar_name}</div></div>
                <div><span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Working Hours/Day:</span> <div>{viewingItem.working_hours_per_day}</div></div>
                <div style={{ gridColumn: '1 / -1' }}><span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Working Days:</span> <div>{
                  (() => {
                    try {
                      const days = JSON.parse(viewingItem.working_days_json);
                      const map = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
                      return days.map((d: number) => map[d]).join(', ');
                    } catch { return '—'; }
                  })()
                }</div></div>
                <div><span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Status:</span> <div><Badge variant={viewingItem.status === 1 ? 'success' : 'secondary'}>{viewingItem.status === 1 ? 'Active' : 'Inactive'}</Badge></div></div>

                {viewingItem.holidays && viewingItem.holidays.length > 0 && (
                  <div style={{ gridColumn: '1 / -1', marginTop: '1rem', borderTop: '1px solid var(--border-color)', paddingTop: '1rem' }}>
                    <div style={{ fontSize: '0.9rem', fontWeight: 600, marginBottom: '0.5rem' }}>Holidays ({viewingItem.holidays.length})</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                      {viewingItem.holidays.map((h: any, idx: number) => (
                        <div key={idx} style={{ padding: '0.5rem', background: 'var(--border-color)', borderRadius: '6px', fontSize: '0.85rem' }}>
                          <span style={{ fontWeight: 600, color: '#f87171' }}>{h.holiday_date ? h.holiday_date.split('T')[0] : ''}</span>
                          {' - '} {h.description || 'No description'}
                          <span style={{ color: 'var(--text-secondary)', marginLeft: '0.5rem' }}>({h.type.replace('_', ' ')})</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'equipment' && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div><span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Equipment Code:</span> <div><span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#06b6d4' }}>{viewingItem.equipment_code}</span></div></div>
                <div><span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Equipment Name:</span> <div style={{ fontWeight: 600 }}>{viewingItem.equipment_name}</div></div>
                <div><span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Ownership:</span> <div><Badge variant={viewingItem.ownership_type === 'own' ? 'success' : 'info'}>{viewingItem.ownership_type === 'own' ? 'Company Owned' : 'Rented'}</Badge></div></div>
                <div><span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Supplier / Vendor:</span> <div>{viewingItem.vendor_name || 'In-House'}</div></div>
                <div><span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Internal Rate:</span> <div style={{ fontWeight: 600 }}>₹{Number(viewingItem.internal_hourly_rate || 0).toFixed(2)} / hr</div></div>
                <div><span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Rental Rate:</span> <div style={{ fontWeight: 600 }}>₹{Number(viewingItem.rental_rate || 0).toFixed(2)} / {viewingItem.rental_rate_unit || 'hr'}</div></div>
                <div><span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Status:</span> <div><Badge variant="info">{String(viewingItem.status || 'available').toUpperCase()}</Badge></div></div>
              </div>
            )}

            {activeTab === 'stores' && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div><span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Store Code:</span> <div><span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#f97316' }}>{viewingItem.store_code}</span></div></div>
                <div><span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Store Name:</span> <div style={{ fontWeight: 600 }}>{viewingItem.store_name}</div></div>
                <div><span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Location / Address:</span> <div>{viewingItem.location || '—'}</div></div>
                <div><span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Scope:</span> <div>{viewingItem.project_name ? `Project: ${viewingItem.project_name}` : '🏢 Central Warehouse'}</div></div>
                <div><span style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>Status:</span> <div><Badge variant={viewingItem.is_active === 1 ? 'success' : 'secondary'}>{viewingItem.is_active === 1 ? 'Active' : 'Inactive'}</Badge></div></div>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1rem' }}>
              <Button variant="secondary" onClick={() => setIsViewModalOpen(false)}>Close</Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Create / Edit Modal */}
      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title={`Manage ${activeTab.replace('_', ' ').toUpperCase()}`}>
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {activeTab === 'project_types' && (
            <>
              <FormInput
                label="Project Type Name"
                type="text"
                value={formData.type_name || ''}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="e.g. Residential Villa, Commercial Tower"
                required
              />
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.25rem' }}>
                  <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                    Type Short Code <span style={{ color: '#ef4444' }}>*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setIsManualCode(false);
                      setFormData({ ...formData, type_code: generateShortCode(formData.type_name, 'PRJ') });
                    }}
                    style={{ background: 'none', border: 'none', color: '#6366f1', fontSize: '0.75rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.25rem' }}
                  >
                    <Sparkles size={12} /> Auto Generate
                  </button>
                </div>
                <input
                  type="text"
                  value={formData.type_code || ''}
                  onChange={(e) => {
                    setIsManualCode(true);
                    setFormData({ ...formData, type_code: e.target.value.toUpperCase() });
                  }}
                  placeholder="e.g. RV, COM-TWR"
                  style={{
                    width: '100%',
                    padding: '0.6rem 0.8rem',
                    borderRadius: '6px',
                    border: '1px solid var(--border-color)',
                    background: 'var(--bg-input)',
                    color: 'var(--text-primary)',
                    fontFamily: 'monospace',
                    fontWeight: 600,
                  }}
                  required
                />
                <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Auto-generated short code from name. You can manually edit it.</span>
              </div>
              <FormInput label="Description" type="text" value={formData.description || ''} onChange={(e) => setFormData({ ...formData, description: e.target.value })} placeholder="Optional description..." />
              <FormSelect
                label="Status"
                value={formData.status !== undefined ? String(formData.status) : '1'}
                onChange={(e) => setFormData({ ...formData, status: Number(e.target.value) })}
                options={[{ value: '1', label: 'Active' }, { value: '0', label: 'Inactive' }]}
              />
            </>
          )}

          {activeTab === 'units' && (
            <>
              <FormInput
                label="Discipline / Unit Name"
                type="text"
                value={formData.discipline_name || ''}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="e.g. Civil Works, Electrical Engineering"
                required
              />
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.25rem' }}>
                  <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                    Discipline Short Code <span style={{ color: '#ef4444' }}>*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setIsManualCode(false);
                      setFormData({ ...formData, discipline_code: generateShortCode(formData.discipline_name, 'DISC') });
                    }}
                    style={{ background: 'none', border: 'none', color: '#6366f1', fontSize: '0.75rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.25rem' }}
                  >
                    <Sparkles size={12} /> Auto Generate
                  </button>
                </div>
                <input
                  type="text"
                  value={formData.discipline_code || ''}
                  onChange={(e) => {
                    setIsManualCode(true);
                    setFormData({ ...formData, discipline_code: e.target.value.toUpperCase() });
                  }}
                  placeholder="e.g. CW, ELEC"
                  style={{
                    width: '100%',
                    padding: '0.6rem 0.8rem',
                    borderRadius: '6px',
                    border: '1px solid var(--border-color)',
                    background: 'var(--bg-input)',
                    color: 'var(--text-primary)',
                    fontFamily: 'monospace',
                    fontWeight: 600,
                  }}
                  required
                />
                <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Auto-generated short code from discipline name.</span>
              </div>
              <FormInput label="Description" type="text" value={formData.description || ''} onChange={(e) => setFormData({ ...formData, description: e.target.value })} />
              <FormSelect
                label="Status"
                value={formData.status !== undefined ? String(formData.status) : '1'}
                onChange={(e) => setFormData({ ...formData, status: Number(e.target.value) })}
                options={[{ value: '1', label: 'Active' }, { value: '0', label: 'Inactive' }]}
              />
            </>
          )}

          {activeTab === 'allocation_categories' && (
            <>
              <FormInput
                label="Category Name (e.g. 2 BHK Suite, Plot, Phase, Software Module)"
                type="text"
                value={formData.category_name || ''}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="e.g. Residential Unit, Commercial Retail, Consulting Package"
                required
              />
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.25rem' }}>
                  <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                    Category Code <span style={{ color: '#ef4444' }}>*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setIsManualCode(false);
                      setFormData({ ...formData, category_code: generateShortCode(formData.category_name, 'CAT') });
                    }}
                    style={{ background: 'none', border: 'none', color: '#6366f1', fontSize: '0.75rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.25rem' }}
                  >
                    <Sparkles size={12} /> Auto Generate
                  </button>
                </div>
                <input
                  type="text"
                  value={formData.category_code || ''}
                  onChange={(e) => {
                    setIsManualCode(true);
                    setFormData({ ...formData, category_code: e.target.value.toUpperCase() });
                  }}
                  placeholder="e.g. UNIT, PLOT, PKG"
                  required
                  style={{
                    width: '100%',
                    padding: '0.6rem 0.8rem',
                    borderRadius: '6px',
                    border: '1px solid var(--border-color)',
                    background: 'var(--input-bg)',
                    color: 'var(--text-primary)',
                    fontFamily: 'monospace',
                    fontWeight: 700,
                    fontSize: '0.9rem',
                  }}
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <FormSelect
                  label="Applicable Project Type"
                  value={formData.project_type_id ? String(formData.project_type_id) : ''}
                  onChange={(e) => setFormData({ ...formData, project_type_id: e.target.value ? Number(e.target.value) : null })}
                  options={[
                    { value: '', label: 'All Project Types (Universal)' },
                    ...formProjectTypesList.map((pt: any) => ({ value: String(pt.type_id), label: pt.type_name })),
                  ]}
                />
                <FormSelect
                  label="Default Measurement Unit"
                  value={formData.default_unit_id ? String(formData.default_unit_id) : ''}
                  onChange={(e) => setFormData({ ...formData, default_unit_id: e.target.value ? Number(e.target.value) : null })}
                  options={[
                    { value: '', label: 'Select Default Unit (Optional)...' },
                    ...formUnitsList.map((u: any) => ({ value: String(u.unit_id), label: `${u.unit_name} (${u.symbol || u.unit_code})` })),
                  ]}
                />
              </div>
              <FormInput
                label="Description"
                type="text"
                value={formData.description || ''}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="Describe this allocation category"
              />
              <FormSelect
                label="Status"
                value={formData.status || 'active'}
                onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                options={[{ value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive' }]}
              />
            </>
          )}

          {activeTab === 'communities' && (
            <>
              <FormInput
                label="Community Name"
                type="text"
                value={formData.community_name || ''}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="e.g. Downtown Dubai, Business Bay"
                required
              />
              <FormInput label="State/Region" type="text" value={formData.state || ''} onChange={(e) => setFormData({ ...formData, state: e.target.value })} placeholder="e.g. Dubai, Abu Dhabi" />
            </>
          )}

          {activeTab === 'currencies' && (
            <>
              <FormInput
                label="Currency Name"
                type="text"
                value={formData.currency_name || ''}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="e.g. UAE Dirham, US Dollar, Indian Rupee"
                required
              />
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.25rem' }}>
                  <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                    Currency Code (e.g. AED, USD, INR) <span style={{ color: '#ef4444' }}>*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setIsManualCode(false);
                      setFormData({ ...formData, currency_code: generateShortCode(formData.currency_name, 'CUR') });
                    }}
                    style={{ background: 'none', border: 'none', color: '#6366f1', fontSize: '0.75rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.25rem' }}
                  >
                    <Sparkles size={12} /> Auto Generate
                  </button>
                </div>
                <input
                  type="text"
                  value={formData.currency_code || ''}
                  onChange={(e) => {
                    setIsManualCode(true);
                    setFormData({ ...formData, currency_code: e.target.value.toUpperCase() });
                  }}
                  placeholder="e.g. AED, USD, EUR"
                  style={{
                    width: '100%',
                    padding: '0.6rem 0.8rem',
                    borderRadius: '6px',
                    border: '1px solid var(--border-color)',
                    background: 'var(--bg-input)',
                    color: 'var(--text-primary)',
                    fontFamily: 'monospace',
                    fontWeight: 600,
                  }}
                  required
                />
              </div>
              <FormInput label="Currency Symbol (e.g. AED, $, ₹)" type="text" value={formData.symbol || ''} onChange={(e) => setFormData({ ...formData, symbol: e.target.value })} required />
              <FormInput label="Exchange Rate (relative to base currency)" type="number" step="0.000001" value={formData.exchange_rate || 1.0} onChange={(e) => setFormData({ ...formData, exchange_rate: parseFloat(e.target.value) })} required />
              <FormSelect
                label="Status"
                value={formData.status !== undefined ? String(formData.status) : '1'}
                onChange={(e) => setFormData({ ...formData, status: Number(e.target.value) })}
                options={[{ value: '1', label: 'Active' }, { value: '0', label: 'Inactive' }]}
              />
            </>
          )}

          {activeTab === 'taxes' && (
            <>
              <FormInput
                label="Tax Name"
                type="text"
                value={formData.tax_name || ''}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="e.g. Value Added Tax 5%, GST 18%"
                required
              />
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.25rem' }}>
                  <label style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                    Tax Short Code
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setIsManualCode(false);
                      setFormData({ ...formData, tax_code: generateShortCode(formData.tax_name, 'TAX') });
                    }}
                    style={{ background: 'none', border: 'none', color: '#6366f1', fontSize: '0.75rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.25rem' }}
                  >
                    <Sparkles size={12} /> Auto Generate
                  </button>
                </div>
                <input
                  type="text"
                  value={formData.tax_code || ''}
                  onChange={(e) => {
                    setIsManualCode(true);
                    setFormData({ ...formData, tax_code: e.target.value.toUpperCase() });
                  }}
                  placeholder="e.g. VAT-5, GST-18"
                  style={{
                    width: '100%',
                    padding: '0.6rem 0.8rem',
                    borderRadius: '6px',
                    border: '1px solid var(--border-color)',
                    background: 'var(--bg-input)',
                    color: 'var(--text-primary)',
                    fontFamily: 'monospace',
                    fontWeight: 600,
                  }}
                />
              </div>
              <FormSelect
                label="Tax Type"
                value={formData.tax_type || 'VAT'}
                onChange={(e) => setFormData({ ...formData, tax_type: e.target.value })}
                options={[
                  { value: 'VAT', label: 'VAT (Value Added Tax)' },
                  { value: 'GST', label: 'GST (Goods & Services Tax)' },
                  { value: 'CGST_SGST', label: 'CGST / SGST' },
                  { value: 'IGST', label: 'IGST' },
                  { value: 'SALES_TAX', label: 'Sales Tax' },
                  { value: 'OTHER', label: 'Other' },
                ]}
              />
              <FormInput label="Tax Percentage (%)" type="number" step="0.01" value={formData.tax_percentage !== undefined ? formData.tax_percentage : 5} onChange={(e) => setFormData({ ...formData, tax_percentage: parseFloat(e.target.value) })} required />
              <FormSelect
                label="Status"
                value={formData.status !== undefined ? String(formData.status) : '1'}
                onChange={(e) => setFormData({ ...formData, status: Number(e.target.value) })}
                options={[{ value: '1', label: 'Active' }, { value: '0', label: 'Inactive' }]}
              />
            </>
          )}

          {activeTab === 'terms_templates' && (
            <>
              <FormInput
                label="Template Name"
                type="text"
                value={formData.template_name || ''}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="e.g. Standard Construction Terms, Turnkey Fitout Terms"
                required
              />
              <FormInput
                label="Description / Scope"
                type="text"
                value={formData.description || ''}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="Brief summary of where this template applies..."
              />
              <FormSelect
                label="Status"
                value={formData.status !== undefined ? String(formData.status) : '1'}
                onChange={(e) => setFormData({ ...formData, status: Number(e.target.value) })}
                options={[{ value: '1', label: 'Active' }, { value: '0', label: 'Inactive' }]}
              />

              <div style={{ marginTop: '0.5rem', borderTop: '1px solid var(--border-color)', paddingTop: '0.75rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                  <h4 style={{ fontSize: '0.9rem', fontWeight: 600 }}>Clauses / Conditions</h4>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      const currentItems = formData.items || [];
                      setFormData({
                        ...formData,
                        items: [...currentItems, { title: '', description: '', is_mandatory: false, sort_order: currentItems.length + 1 }],
                      });
                    }}
                    style={{ padding: '0.25rem 0.5rem', fontSize: '0.8rem' }}
                  >
                    <Plus size={12} /> Add Condition
                  </Button>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', maxHeight: '300px', overflowY: 'auto' }}>
                  {(formData.items || []).map((item: any, idx: number) => (
                    <div
                      key={idx}
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.4rem',
                        padding: '0.65rem',
                        background: 'var(--border-color)',
                        borderRadius: '8px',
                        border: '1px solid var(--border-color)',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div style={{ fontSize: '0.85rem', fontWeight: 600 }}>Clause #{idx + 1}</div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                          <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.8rem', cursor: 'pointer' }}>
                            <input
                              type="checkbox"
                              checked={Boolean(item.is_mandatory)}
                              onChange={(e) => {
                                const newItems = [...formData.items];
                                newItems[idx].is_mandatory = e.target.checked;
                                setFormData({ ...formData, items: newItems });
                              }}
                            />
                            <span style={{ color: item.is_mandatory ? '#ef4444' : 'var(--text-secondary)', fontWeight: item.is_mandatory ? 600 : 400 }}>
                              Mandatory
                            </span>
                          </label>

                          <Button
                            type="button"
                            variant="secondary"
                            onClick={() => {
                              const newItems = formData.items.filter((_: any, i: number) => i !== idx);
                              setFormData({ ...formData, items: newItems });
                            }}
                            style={{ padding: '0.15rem 0.4rem', color: '#ef4444', height: 'auto', minHeight: 'auto', fontSize: '0.75rem' }}
                          >
                            Remove
                          </Button>
                        </div>
                      </div>

                      <input
                        type="text"
                        value={item.title}
                        onChange={(e) => {
                          const newItems = [...formData.items];
                          newItems[idx].title = e.target.value;
                          setFormData({ ...formData, items: newItems });
                        }}
                        style={{
                          padding: '0.45rem',
                          borderRadius: '6px',
                          border: '1px solid var(--border-color)',
                          background: 'var(--bg-input)',
                          color: 'var(--text-primary)',
                          fontSize: '0.85rem',
                        }}
                        placeholder="Condition Title (e.g. Payment Schedule, Site Handover, Retention)"
                        required
                      />
                      <textarea
                        value={item.description}
                        onChange={(e) => {
                          const newItems = [...formData.items];
                          newItems[idx].description = e.target.value;
                          setFormData({ ...formData, items: newItems });
                        }}
                        style={{
                          padding: '0.45rem',
                          borderRadius: '6px',
                          border: '1px solid var(--border-color)',
                          background: 'var(--bg-input)',
                          color: 'var(--text-primary)',
                          minHeight: '50px',
                          fontSize: '0.83rem',
                          fontFamily: 'inherit',
                        }}
                        placeholder="Detailed clause text..."
                      />
                    </div>
                  ))}
                  {(!formData.items || formData.items.length === 0) && (
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', textAlign: 'center', padding: '1rem' }}>
                      No clauses added. Click "Add Condition" above.
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          {activeTab === 'calendars' && (
            <>
              <FormInput
                label="Calendar Name"
                type="text"
                value={formData.calendar_name || ''}
                onChange={(e) => setFormData({ ...formData, calendar_name: e.target.value })}
                placeholder="e.g. standard_5_day, 6_day_week"
                required
              />
              <FormInput
                label="Working Days (JSON Array [0=Sun...6=Sat])"
                type="text"
                value={formData.working_days_json || ''}
                onChange={(e) => setFormData({ ...formData, working_days_json: e.target.value })}
                placeholder="e.g. [1,2,3,4,5,6]"
                required
              />
              <FormInput
                label="Working Hours per Day"
                type="number"
                step="0.5"
                value={formData.working_hours_per_day || 10}
                onChange={(e) => setFormData({ ...formData, working_hours_per_day: parseFloat(e.target.value) })}
                required
              />
              <FormSelect
                label="Status"
                value={formData.status !== undefined ? String(formData.status) : '1'}
                onChange={(e) => setFormData({ ...formData, status: Number(e.target.value) })}
                options={[{ value: '1', label: 'Active' }, { value: '0', label: 'Inactive' }]}
              />

              <div style={{ marginTop: '0.5rem', borderTop: '1px solid var(--border-color)', paddingTop: '0.75rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                  <h4 style={{ fontSize: '0.9rem', fontWeight: 600 }}>Holidays / Exceptions</h4>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      const current = formData.holidays || [];
                      setFormData({
                        ...formData,
                        holidays: [...current, { holiday_date: '', description: '', type: 'public_holiday' }],
                      });
                    }}
                    style={{ padding: '0.25rem 0.5rem', fontSize: '0.8rem' }}
                  >
                    <Plus size={12} /> Add Holiday
                  </Button>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', maxHeight: '300px', overflowY: 'auto' }}>
                  {(formData.holidays || []).map((h: any, idx: number) => (
                    <div
                      key={idx}
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.4rem',
                        padding: '0.65rem',
                        background: 'var(--border-color)',
                        borderRadius: '8px',
                        border: '1px solid var(--border-color)',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flex: 1 }}>
                          <input
                            type="date"
                            value={h.holiday_date ? h.holiday_date.split('T')[0] : ''}
                            onChange={(e) => {
                              const newH = [...formData.holidays];
                              newH[idx].holiday_date = e.target.value;
                              setFormData({ ...formData, holidays: newH });
                            }}
                            style={{
                              padding: '0.45rem',
                              borderRadius: '6px',
                              border: '1px solid var(--border-color)',
                              background: 'var(--bg-input)',
                              color: 'var(--text-primary)',
                              fontSize: '0.85rem',
                            }}
                            required
                          />
                          <select
                            value={h.type || 'public_holiday'}
                            onChange={(e) => {
                              const newH = [...formData.holidays];
                              newH[idx].type = e.target.value;
                              setFormData({ ...formData, holidays: newH });
                            }}
                            style={{
                              padding: '0.45rem',
                              borderRadius: '6px',
                              border: '1px solid var(--border-color)',
                              background: 'var(--bg-input)',
                              color: 'var(--text-primary)',
                              fontSize: '0.85rem',
                            }}
                          >
                            <option value="public_holiday">Public Holiday</option>
                            <option value="site_shutdown">Site Shutdown</option>
                            <option value="unavailable">Unavailable</option>
                          </select>
                        </div>
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={() => {
                            const newH = formData.holidays.filter((_: any, i: number) => i !== idx);
                            setFormData({ ...formData, holidays: newH });
                          }}
                          style={{ padding: '0.15rem 0.4rem', color: '#ef4444', height: 'auto', minHeight: 'auto', fontSize: '0.75rem' }}
                        >
                          Remove
                        </Button>
                      </div>
                      <input
                        type="text"
                        value={h.description || ''}
                        onChange={(e) => {
                          const newH = [...formData.holidays];
                          newH[idx].description = e.target.value;
                          setFormData({ ...formData, holidays: newH });
                        }}
                        style={{
                          padding: '0.45rem',
                          borderRadius: '6px',
                          border: '1px solid var(--border-color)',
                          background: 'var(--bg-input)',
                          color: 'var(--text-primary)',
                          fontSize: '0.85rem',
                        }}
                        placeholder="Description (e.g. Diwali, Independence Day)"
                      />
                    </div>
                  ))}
                  {(!formData.holidays || formData.holidays.length === 0) && (
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', textAlign: 'center', padding: '1rem' }}>
                      No holidays added. Click "Add Holiday" above.
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          {activeTab === 'equipment' && (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <FormInput
                  label="Equipment Code (Auto if blank)"
                  value={formData.equipment_code || ''}
                  onChange={(e) => setFormData({ ...formData, equipment_code: e.target.value.toUpperCase() })}
                  required
                />
                <FormInput
                  label="Equipment / Plant Name *"
                  value={formData.equipment_name || ''}
                  onChange={(e) => setFormData({ ...formData, equipment_name: e.target.value })}
                  placeholder="e.g. JCB 3DX Backhoe Loader, 50T Mobile Crane"
                  required
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <FormSelect
                  label="Ownership Type *"
                  value={formData.ownership_type || 'own'}
                  onChange={(e) => setFormData({ ...formData, ownership_type: e.target.value })}
                  options={[
                    { value: 'own', label: 'Company Owned (Internal Plant)' },
                    { value: 'rented', label: 'Rented / Hired from Vendor' }
                  ]}
                />
                <FormSelect
                  label="Equipment Status"
                  value={formData.status || 'available'}
                  onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                  options={[
                    { value: 'available', label: 'Available / Active' },
                    { value: 'deployed', label: 'Deployed on Site' },
                    { value: 'breakdown', label: 'Breakdown / Maintenance' },
                    { value: 'off_hired', label: 'Off-Hired / Inactive' }
                  ]}
                />
              </div>

              {formData.ownership_type === 'own' ? (
                <FormInput
                  label="Internal Hourly Charging Rate (₹ / hr)"
                  type="number"
                  value={formData.internal_hourly_rate || 0}
                  onChange={(e) => setFormData({ ...formData, internal_hourly_rate: parseFloat(e.target.value) || 0 })}
                  placeholder="e.g. 1200"
                />
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '1rem' }}>
                  <FormSelect
                    label="Rental Supplier / Vendor"
                    value={formData.vendor_id || ''}
                    onChange={(e) => setFormData({ ...formData, vendor_id: e.target.value ? Number(e.target.value) : null })}
                    options={[
                      { value: '', label: '-- Select Vendor --' },
                      ...vendorsList.map((v) => ({ value: String(v.vendor_id), label: `${v.vendor_name} (${v.vendor_type})` }))
                    ]}
                  />
                  <FormInput
                    label="Rental Rate (₹)"
                    type="number"
                    value={formData.rental_rate || 0}
                    onChange={(e) => setFormData({ ...formData, rental_rate: parseFloat(e.target.value) || 0 })}
                  />
                  <FormSelect
                    label="Rate Unit"
                    value={formData.rental_rate_unit || 'hour'}
                    onChange={(e) => setFormData({ ...formData, rental_rate_unit: e.target.value })}
                    options={[
                      { value: 'hour', label: 'Per Hour' },
                      { value: 'day', label: 'Per Day' },
                      { value: 'month', label: 'Per Month' }
                    ]}
                  />
                </div>
              )}
            </>
          )}

          {activeTab === 'stores' && (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <FormInput
                  label="Store Code (Auto if blank)"
                  value={formData.store_code || ''}
                  onChange={(e) => setFormData({ ...formData, store_code: e.target.value.toUpperCase() })}
                  placeholder="e.g. STR-MAIN, STR-SITE-01"
                  required
                />
                <FormInput
                  label="Store / Warehouse Name *"
                  value={formData.store_name || ''}
                  onChange={(e) => setFormData({ ...formData, store_name: e.target.value })}
                  placeholder="e.g. Central Warehouse, Azure Site Store"
                  required
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <FormSelect
                  label="Associated Scope / Project"
                  value={formData.project_id ? String(formData.project_id) : ''}
                  onChange={(e) => setFormData({ ...formData, project_id: e.target.value ? Number(e.target.value) : null })}
                  options={[
                    { value: '', label: '🏢 Central Warehouse (Universal / All Projects)' },
                    ...projectsList.map((p) => ({ value: String(p.project_id), label: `${p.project_code} - ${p.project_name}` }))
                  ]}
                />
                <FormSelect
                  label="Status"
                  value={formData.is_active !== undefined ? String(formData.is_active) : '1'}
                  onChange={(e) => setFormData({ ...formData, is_active: Number(e.target.value) })}
                  options={[
                    { value: '1', label: 'Active' },
                    { value: '0', label: 'Inactive' }
                  ]}
                />
              </div>

              <FormInput
                label="Physical Location / Site Address"
                value={formData.location || ''}
                onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                placeholder="e.g. Plot 42, Sector 18, Industrial Area"
              />
            </>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1rem' }}>
            <Button type="button" variant="secondary" onClick={() => setIsModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={isSubmitting}>
              {isSubmitting ? (
                <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <Loader2 size={14} className="spin" /> Saving...
                </span>
              ) : 'Save'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default Masters;


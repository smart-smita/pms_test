import React, { useState, useEffect, useMemo } from 'react';
import {
  X, Save, Copy, Plus, Trash2, Eye, ChevronUp, ChevronDown,
  GripVertical, Layers, FileText, CheckCircle2, DollarSign, Building2,
  Calendar, Check, AlignLeft, AlignCenter, AlignRight, AlignJustify,
  Sliders, ArrowRight, Layout, Sun, Moon, Sparkles, ZoomIn, ZoomOut,
  Palette, UserCheck, ShieldAlert
} from 'lucide-react';
import { Button } from '../common/Button';
import { Badge } from '../common/Badge';
import { showSuccess, showError, showWarning } from '../../utils/toast';
import { apiRequest } from '../../services/api';

export type DesignPresetType = 'modern_geometric' | 'curved_wave' | 'card_split' | 'classic_clean';

export interface SectionStyles {
  headerBg?: string;
  headerColor?: string;
  paddingBottom?: number;
  fontSize?: number;
  widthMode?: 'half' | 'full' | 'split_60_40' | 'split_40_60';
  divArrangement?: 'left_right' | 'right_left' | 'top_bottom' | 'bottom_top';
  divAlignment?: 'left' | 'center' | 'right';
  cardStyle?: 'flat' | 'bordered' | 'shaded';
  yourDetailsTitle?: string;
  clientDetailsTitle?: string;
  showFromToPrefix?: boolean;
  showTaxNumber?: boolean;
  showContactInfo?: boolean;
  showQuoteMetaInline?: boolean;
  showAmountInWords?: boolean;
  showDiscount?: boolean;
  showTaxBreakdown?: boolean;
  tableStyle?: 'modern_accent' | 'striped' | 'minimal' | 'compact';
  signatureLayout?: 'dual' | 'company_only' | 'client_only';
  signatureOrder?: 'company_left_client_right' | 'client_left_company_right';
}

export interface TemplateSection {
  id: string;
  type:
    | 'company_header'
    | 'meta_grid'
    | 'custom_text'
    | 'discipline_items'
    | 'totals_summary'
    | 'payment_milestones'
    | 'terms_conditions'
    | 'bank_details'
    | 'signatures'
    | 'page_break';
  title: string;
  visible: boolean;
  page?: number;
  alignment?: 'left' | 'center' | 'right' | 'justify';
  content?: string;
  table_columns?: string[];
  styles?: SectionStyles;
}

export interface PaymentSlabItem {
  id: string;
  slab_name: string;
  percentage: number;
  description: string;
}

export interface TermsItem {
  id: string;
  title: string;
  description: string;
}

export interface BrandingInfo {
  companyName: string;
  taglineOrTrade: string;
  address: string;
  taxNumber: string;
  panNumber: string;
  email: string;
  phone: string;
  logoText: string;
}

export interface DisciplineMasterItem {
  discipline_id: number;
  discipline_code?: string;
  discipline_name: string;
  description?: string | null;
  status?: number;
}

export const DEFAULT_DISCIPLINE_MASTER_FALLBACK: DisciplineMasterItem[] = [
  { discipline_id: 1, discipline_code: 'ARCH', discipline_name: 'Architectural Design', description: 'Architectural planning, drawings, elevations and interior-exterior design coordination' },
  { discipline_id: 2, discipline_code: 'STRUCT', discipline_name: 'Structural Design', description: 'Structural drawings, calculations, reinforcement detailing and load analysis' },
  { discipline_id: 3, discipline_code: 'CIVIL', discipline_name: 'Civil Works', description: 'Civil construction, masonry, foundation, PCC/RCC and structural execution' },
  { discipline_id: 4, discipline_code: 'ELEC', discipline_name: 'Electrical Works', description: 'Electrical planning, conduits, wiring, switchgear, distribution and testing' },
  { discipline_id: 5, discipline_code: 'PLUMB', discipline_name: 'Plumbing & Sanitary Works', description: 'Water supply, drainage piping, sanitary fixtures and storm water systems' },
  { discipline_id: 6, discipline_code: 'HVAC', discipline_name: 'HVAC Works', description: 'Air conditioning, ventilation, ducting, VRF units and thermal balancing' },
  { discipline_id: 7, discipline_code: 'FIRE', discipline_name: 'Fire Fighting Systems', description: 'Fire alarms, hydrants, sprinkler piping, suppression and safety compliance' },
  { discipline_id: 8, discipline_code: 'INTERIOR', discipline_name: 'Interior Works', description: 'False ceilings, partition walls, flooring, wall finishes and joinery fitout' },
  { discipline_id: 9, discipline_code: 'LANDSCAPE', discipline_name: 'Landscaping & Development', description: 'Horticulture, paving, outdoor lighting and site development' },
  { discipline_id: 10, discipline_code: 'EXT', discipline_name: 'External Development', description: 'Boundary walls, road works, paving, storm drainage and gatehouse' },
];

export type LabourPaymentBasis = 'hourly' | 'daily' | 'contractor' | 'project';

export interface TemplateDisciplineItem {
  id: string;
  discipline_id?: number | null;
  discipline_code?: string;
  discipline_name: string;
  labour_id?: number | null;
  labour_type?: string;
  payment_basis?: LabourPaymentBasis;
  material_id?: number | null;
  purchase_rate?: number;
  tax_percentage?: number;
  item_name: string;
  description: string;
  quantity: number;
  unit: string;
  rate: number;
  amount: number;
  is_included?: boolean;
}

const DEFAULT_MATERIAL_ITEMS: TemplateDisciplineItem[] = [
  {
    id: 'mat_1',
    discipline_name: 'Civil Construction Materials',
    item_name: 'OPC 53 Grade Cement (50 Kg Bags)',
    description: 'Standard civil construction cement supply & site delivery',
    quantity: 200,
    unit: 'Bags',
    purchase_rate: 360,
    rate: 420,
    tax_percentage: 18,
    amount: 84000,
    is_included: true,
  },
  {
    id: 'mat_2',
    discipline_name: 'Electrical Materials',
    item_name: 'FR Copper Armoured Cable 4C x 16 Sqmm',
    description: 'IS-certified fire-retardant electrical supply cable',
    quantity: 300,
    unit: 'Mtr',
    purchase_rate: 280,
    rate: 340,
    tax_percentage: 18,
    amount: 102000,
    is_included: true,
  },
];

const DEFAULT_LABOUR_ITEMS: TemplateDisciplineItem[] = [
  {
    id: 'lab_1',
    discipline_name: 'Skilled Mason Crew',
    labour_type: 'direct_labour',
    payment_basis: 'hourly',
    item_name: 'Temporary Hourly Masonry Support',
    description: 'Hourly temporary skilled mason deployment for site execution',
    quantity: 80,
    unit: 'Hours',
    rate: 250,
    amount: 20000,
    is_included: true,
  },
  {
    id: 'lab_2',
    discipline_name: 'Helper / General Workforce',
    labour_type: 'direct_labour',
    payment_basis: 'daily',
    item_name: 'Daily Wage Site Helpers',
    description: 'Daily payment basis site assistance, material shifting & cleanup',
    quantity: 20,
    unit: 'Days',
    rate: 800,
    amount: 16000,
    is_included: true,
  },
  {
    id: 'lab_3',
    discipline_name: 'Electrical Sub-Contractor',
    labour_type: 'contractor',
    payment_basis: 'contractor',
    item_name: 'Contractor-Based Electrical Wiring Crew',
    description: 'Contractor crew package including supervision & testing',
    quantity: 1,
    unit: 'Lot',
    rate: 45000,
    amount: 45000,
    is_included: true,
  },
  {
    id: 'lab_4',
    discipline_name: 'Turnkey Finishing Gang',
    labour_type: 'contractor',
    payment_basis: 'project',
    item_name: 'Project-Basis Complete Finishing Works',
    description: 'Fixed project-basis labour contract until final handover',
    quantity: 1,
    unit: 'Project',
    rate: 75000,
    amount: 75000,
    is_included: true,
  },
];

const PAYMENT_BASIS_OPTIONS: { value: LabourPaymentBasis; label: string; defaultUnit: string }[] = [
  { value: 'hourly', label: 'Hourly / Temporary', defaultUnit: 'Hours' },
  { value: 'daily', label: 'Daily Payment', defaultUnit: 'Days' },
  { value: 'contractor', label: 'Contractor Based', defaultUnit: 'Lot' },
  { value: 'project', label: 'Project Basis', defaultUnit: 'Project' },
];

const DEFAULT_DISCIPLINE_ITEMS: TemplateDisciplineItem[] = [
  {
    id: 'di_1',
    discipline_id: 1,
    discipline_code: 'ARCH',
    discipline_name: 'Architectural Design',
    item_name: 'Architectural Drawings & 3D Visuals',
    description: 'Comprehensive architectural layouts, elevations, sections and design coordination',
    quantity: 1,
    unit: 'Sets',
    rate: 45000,
    amount: 45000,
    is_included: true,
  },
  {
    id: 'di_2',
    discipline_id: 2,
    discipline_code: 'STRUCT',
    discipline_name: 'Structural Design',
    item_name: 'Structural Calculations & CAD Drawings',
    description: 'Foundation design, column beam schedules, reinforcement and structural safety checks',
    quantity: 1,
    unit: 'Sets',
    rate: 55000,
    amount: 55000,
    is_included: true,
  },
  {
    id: 'di_3',
    discipline_id: 3,
    discipline_code: 'CIVIL',
    discipline_name: 'Civil Works',
    item_name: 'Turnkey Civil Execution & Masonry',
    description: 'Substructure, superstructure, brickwork, plastering and waterproofing execution',
    quantity: 1,
    unit: 'Lot',
    rate: 450000,
    amount: 450000,
    is_included: true,
  },
  {
    id: 'di_4',
    discipline_id: 4,
    discipline_code: 'ELEC',
    discipline_name: 'Electrical Works',
    item_name: 'Commercial Electrical Fitout',
    description: 'Distribution boards, conduit laying, cabling, LED illumination and testing signoff',
    quantity: 1,
    unit: 'Lot',
    rate: 180000,
    amount: 180000,
    is_included: true,
  },
  {
    id: 'di_5',
    discipline_id: 6,
    discipline_code: 'HVAC',
    discipline_name: 'HVAC Works',
    item_name: 'HVAC & Mechanical Ducting',
    description: 'Turnkey supply & commissioning of VRF systems, insulated ducting and diffusers',
    quantity: 500,
    unit: 'R.Mtr',
    rate: 1200,
    amount: 600000,
    is_included: true,
  },
];

export interface QuotationMetaInfo {
  documentTitle: string;
  documentSubtitle: string;
  quotationNo: string;
  quotationDate: string;
  validUntil: string;
  clientName: string;
  clientAddress: string;
  clientTaxNumber: string;
  placeOfSupply: string;
  currencySymbol: string;
  signatoryName: string;
  signatoryTitle: string;
  clientSignatoryTitle: string;
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  templateId?: number | null;
  onSaved: () => void;
  projectTypes: { type_id: number; type_name: string }[];
  moduleContext?: 'discipline' | 'labour' | 'materials';
}

const DEFAULT_SECTIONS: TemplateSection[] = [
  { id: 'sec_1', type: 'company_header', title: 'Company Header & Brand', visible: true, page: 1, alignment: 'left' },
  {
    id: 'sec_2',
    type: 'meta_grid',
    title: 'Customer & Quotation Meta Details',
    visible: true,
    page: 1,
    alignment: 'left',
    styles: {
      widthMode: 'full',
      divArrangement: 'left_right',
      cardStyle: 'flat',
      yourDetailsTitle: 'Your Details',
      clientDetailsTitle: "Client's Details",
      showFromToPrefix: true,
      showTaxNumber: true,
      showContactInfo: true,
      showQuoteMetaInline: true,
    },
  },
  { id: 'sec_3', type: 'custom_text', title: 'Introduction & Scope Overview', visible: true, page: 1, alignment: 'left', content: 'We are pleased to submit our commercial proposal for the turnkey engineering works outlined below. All items are quoted on turn-key supply and installation basis.' },
  { id: 'sec_4', type: 'discipline_items', title: 'Turnkey Disciplines & Scope Breakdown', visible: true, page: 1, table_columns: ['sr_no', 'discipline', 'item_name', 'qty', 'unit', 'rate', 'amount'] },
  { id: 'sec_5', type: 'totals_summary', title: 'Subtotal & Tax Calculation Box', visible: true, page: 1, alignment: 'right', styles: { divAlignment: 'right', showDiscount: true, showTaxBreakdown: true, showAmountInWords: true } },
  { id: 'sec_6', type: 'payment_milestones', title: 'Payment Schedule & Milestone Slabs', visible: true, page: 2 },
  { id: 'sec_7', type: 'terms_conditions', title: 'General Terms & Conditions', visible: true, page: 2 },
  { id: 'sec_8', type: 'bank_details', title: 'Bank & Remittance Details', visible: true, page: 2, styles: { widthMode: 'half', divAlignment: 'left', cardStyle: 'bordered' } },
  { id: 'sec_9', type: 'signatures', title: 'Authorized Signatory & Client Acceptance', visible: true, page: 2, styles: { signatureLayout: 'dual', signatureOrder: 'client_left_company_right' } },
];

const DEFAULT_PAYMENT_SLABS: PaymentSlabItem[] = [
  { id: 'ps_1', slab_name: 'Advance Mobilization', percentage: 20, description: 'Upon quotation acceptance & project mobilization' },
  { id: 'ps_2', slab_name: '1st Milestone Execution', percentage: 30, description: 'Upon completion of 50% primary structural trade' },
  { id: 'ps_3', slab_name: '2nd Milestone Installation', percentage: 30, description: 'Upon 100% turnkey equipment installation' },
  { id: 'ps_4', slab_name: 'Final Testing & Handover', percentage: 20, description: 'Upon final client handover and completion signoff' },
];

const DEFAULT_TERMS: TermsItem[] = [
  { id: 'tm_1', title: 'Scope Boundary', description: 'Civil foundation work, municipal permissions, and external power connections are excluded unless expressly itemized.' },
  { id: 'tm_2', title: 'Payment Terms', description: 'Invoices must be settled within 15 calendar days from the date of milestone certificate issuance.' },
  { id: 'tm_3', title: 'Execution Timeline', description: 'Works shall commence within 7 working days following receipt of the agreed advance payment.' },
  { id: 'tm_4', title: 'Validity Period', description: 'Rates quoted are firm and valid for 30 calendar days from the date of this quotation.' },
  { id: 'tm_5', title: 'Warranty & Guarantee', description: '12 months comprehensive warranty on all turnkey equipment and installation workmanship.' },
];

export const QuotationTemplateBuilderModal: React.FC<Props> = ({
  isOpen,
  onClose,
  templateId,
  onSaved,
  projectTypes,
  moduleContext = 'discipline',
}) => {
  const [templateName, setTemplateName] = useState('');
  const [projectTypeId, setProjectTypeId] = useState<number | ''>('');
  const [description, setDescription] = useState('');
  const [sections, setSections] = useState<TemplateSection[]>(DEFAULT_SECTIONS);
  const [paymentSlabs, setPaymentSlabs] = useState<PaymentSlabItem[]>(DEFAULT_PAYMENT_SLABS);
  const [terms, setTerms] = useState<TermsItem[]>(DEFAULT_TERMS);
  const [footerNote, setFooterNote] = useState('Thank you for your business!');

  // Reference Design Formats
  const [designPreset, setDesignPreset] = useState<DesignPresetType>('modern_geometric');
  const [accentColor, setAccentColor] = useState<string>('#0284c7');

  // Dynamic Editable Branding Information (NO HARDCODED STRINGS)
  const [branding, setBranding] = useState<BrandingInfo>({
    companyName: 'Azure Buildcon Private Limited',
    taglineOrTrade: 'Turnkey Engineering & Contracting Division',
    address: 'Plot 45, Prime Commercial Hub, Andheri East, Mumbai 400069',
    taxNumber: 'GSTIN: 27AABCA9999P1Z5',
    panNumber: 'PAN: AABCA9999P',
    email: 'contact@azurebuildcon.com',
    phone: '+91 22 2850 1234',
    logoText: 'AZURE',
  });

  // Dynamic Editable Quotation & Client Meta
  const [meta, setMeta] = useState<QuotationMetaInfo>({
    documentTitle: 'QUOTATION',
    documentSubtitle: 'OFFICIAL PROPOSAL',
    quotationNo: 'QT-2026-0042',
    quotationDate: '18 Nov, 2026',
    validUntil: '18 Dec, 2026',
    clientName: 'Emaar Development LLC',
    clientAddress: 'Downtown Commercial District, Level 14',
    clientTaxNumber: 'TRN: 100293847500003',
    placeOfSupply: 'Maharashtra, India',
    currencySymbol: '₹',
    signatoryName: 'Jon Smithe',
    signatoryTitle: 'Authorized Project Director',
    clientSignatoryTitle: 'Client Acceptance Signature',
  });

  const [bankInfo, setBankInfo] = useState({
    bankName: 'Emirates NBD Bank / State Bank of India',
    accountName: 'Azure Buildcon Private Limited',
    accountNumber: '98765432100012',
    ifscOrIban: 'AE290260000009876543210',
    branch: 'Downtown Financial Centre',
  });

  // UI state
  const [selectedSectionId, setSelectedSectionId] = useState<string>('sec_4');
  const [canvasViewMode, setCanvasViewMode] = useState<'visual_drag' | 'compact_flow' | 'preview_clean'>('visual_drag');
  const [paperTheme, setPaperTheme] = useState<'white_paper' | 'dark_paper'>('white_paper');
  const [zoomLevel, setZoomLevel] = useState<number>(0.85); // 85% default fits standard screens without horizontal overflow
  const [activeInspectorTab, setActiveInspectorTab] = useState<'branding' | 'meta' | 'items' | 'format' | 'slabs' | 'letterhead'>('items');
  const [isLeftPanelOpen, setIsLeftPanelOpen] = useState<boolean>(true);
  const [isRightPanelOpen, setIsRightPanelOpen] = useState<boolean>(true);

  // Print Layout & Letterhead Spacing State
  const [printLayoutType, setPrintLayoutType] = useState<'with_header_footer' | 'without_header_footer'>('with_header_footer');
  const [reserveHeaderSpace, setReserveHeaderSpace] = useState<boolean>(true);
  const [reserveFooterSpace, setReserveFooterSpace] = useState<boolean>(true);
  const [headerSpaceMm, setHeaderSpaceMm] = useState<number>(45);
  const [footerSpaceMm, setFooterSpaceMm] = useState<number>(30);
  const [leftMarginMm, setLeftMarginMm] = useState<number>(15);
  const [rightMarginMm, setRightMarginMm] = useState<number>(15);
  const [spacingPreset, setSpacingPreset] = useState<'both' | 'header_only' | 'footer_only' | 'none'>('both');

  const handleSelectSpacingPreset = (preset: 'both' | 'header_only' | 'footer_only' | 'none') => {
    setSpacingPreset(preset);
    if (preset === 'both') {
      setReserveHeaderSpace(true);
      setReserveFooterSpace(true);
    } else if (preset === 'header_only') {
      setReserveHeaderSpace(true);
      setReserveFooterSpace(false);
    } else if (preset === 'footer_only') {
      setReserveHeaderSpace(false);
      setReserveFooterSpace(true);
    } else {
      setReserveHeaderSpace(false);
      setReserveFooterSpace(false);
    }
  };

  // Discipline / Labour / Materials Master Integration State
  const isLabourMode = moduleContext === 'labour';
  const isMaterialsMode = moduleContext === 'materials';
  const [disciplineMasterList, setDisciplineMasterList] = useState<DisciplineMasterItem[]>(DEFAULT_DISCIPLINE_MASTER_FALLBACK);
  const [labourMasterList, setLabourMasterList] = useState<any[]>([]);
  const [materialMasterList, setMaterialMasterList] = useState<any[]>([]);
  const [selectedMasterId, setSelectedMasterId] = useState<string>('');

  // Dynamic Discipline / Labour / Material Table Rows (Fully Editable by User & Dynamic from Master)
  const [disciplineItems, setDisciplineItems] = useState<TemplateDisciplineItem[]>(
    isLabourMode ? DEFAULT_LABOUR_ITEMS : isMaterialsMode ? DEFAULT_MATERIAL_ITEMS : DEFAULT_DISCIPLINE_ITEMS
  );

  // Real-time Dynamic Calculations from Discipline Items Table
  const activeDisciplineItems = useMemo(() => {
    return disciplineItems.filter((it) => it.is_included !== false);
  }, [disciplineItems]);

  const subtotalAmount = useMemo(() => {
    return activeDisciplineItems.reduce((acc, it) => acc + (Number(it.quantity || 0) * Number(it.rate || 0)), 0);
  }, [activeDisciplineItems]);

  const discountAmount = useMemo(() => {
    return Math.round(subtotalAmount * 0.05);
  }, [subtotalAmount]);

  const taxableAmount = Math.max(0, subtotalAmount - discountAmount);

  const taxAmount = useMemo(() => {
    return Math.round(taxableAmount * 0.18);
  }, [taxableAmount]);

  const grandTotalAmount = taxableAmount + taxAmount;

  const handleUpdateDisciplineItem = (id: string, field: keyof TemplateDisciplineItem, val: any) => {
    setDisciplineItems((prev) =>
      prev.map((it) => {
        if (it.id !== id) return it;
        const updated = { ...it, [field]: val };
        if (field === 'quantity' || field === 'rate') {
          const q = field === 'quantity' ? Number(val || 0) : Number(it.quantity || 0);
          const r = field === 'rate' ? Number(val || 0) : Number(it.rate || 0);
          updated.amount = q * r;
        }
        return updated;
      })
    );
  };

  const handleAddFromMaster = (masterIdToUse?: string) => {
    const idToFind = masterIdToUse || selectedMasterId;
    if (isMaterialsMode) {
      if (!idToFind) {
        showWarning('Please select a material from the Material Master dropdown');
        return;
      }
      const mat = materialMasterList.find((m) => String(m.material_id) === String(idToFind));
      if (!mat) return;
      const qty = 10;
      const pRate = Math.max(0, Number(mat.purchase_rate || mat.rate || 0));
      const bRate = Math.max(0, Number(mat.billing_rate || mat.rate || pRate || 0));
      const newItem: TemplateDisciplineItem = {
        id: `mat_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        material_id: mat.material_id,
        discipline_name: mat.category || 'General Materials',
        item_name: mat.material_name,
        description: mat.description || mat.brand_spec || `${mat.material_name} (${mat.material_code || ''})`,
        quantity: qty,
        unit: mat.unit || 'NOS',
        purchase_rate: pRate,
        rate: bRate,
        tax_percentage: Number(mat.tax_percentage ?? 18),
        amount: qty * bRate,
        is_included: true,
      };
      setDisciplineItems((prev) => [...prev, newItem]);
      setSelectedMasterId('');
      showSuccess(`Added "${mat.material_name}" to materials template`);
      return;
    }
    if (isLabourMode) {
      if (!idToFind) {
        showWarning('Please select a labour or contractor from the Labour Master dropdown');
        return;
      }
      const lab = labourMasterList.find((m) => String(m.labour_id) === String(idToFind));
      if (!lab) return;
      const rawBasis = String(lab.payment_type || '').toLowerCase();
      const basis: LabourPaymentBasis =
        rawBasis.includes('hour') || rawBasis.includes('temp')
          ? 'hourly'
          : rawBasis.includes('day') || rawBasis.includes('daily')
            ? 'daily'
            : rawBasis.includes('project')
              ? 'project'
              : lab.labour_type === 'contractor'
                ? 'contractor'
                : 'hourly';
      const defaultUnit = basis === 'hourly' ? 'Hours' : basis === 'daily' ? 'Days' : basis === 'project' ? 'Project' : 'Lot';
      const defaultQty = basis === 'hourly' ? 8 : basis === 'daily' ? 1 : 1;
      const defaultRate = Math.max(0, Number(lab.standard_rate || lab.hourly_rate || 500));
      const newItem: TemplateDisciplineItem = {
        id: `lab_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        labour_id: lab.labour_id,
        labour_type: lab.labour_type || 'direct_labour',
        payment_basis: basis,
        discipline_name: lab.name,
        item_name: lab.contractor_type || lab.category_name || `${lab.name} (${lab.labour_type === 'contractor' ? 'Contractor' : 'Direct Labour'})`,
        description: lab.payment_terms || `${basis.toUpperCase()} basis workforce deployment for ${lab.name}`,
        quantity: defaultQty,
        unit: defaultUnit,
        rate: defaultRate,
        amount: defaultQty * defaultRate,
        is_included: true,
      };
      setDisciplineItems((prev) => [...prev, newItem]);
      setSelectedMasterId('');
      showSuccess(`Added "${lab.name}" to labour template`);
      return;
    }
    if (!idToFind) {
      showWarning('Please select a discipline from the Discipline Master dropdown');
      return;
    }
    const master = disciplineMasterList.find((m) => String(m.discipline_id) === String(idToFind));
    if (!master) return;
    const newItem: TemplateDisciplineItem = {
      id: `di_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      discipline_id: master.discipline_id,
      discipline_code: master.discipline_code || '',
      discipline_name: master.discipline_name,
      item_name: master.description ? master.description.slice(0, 48) : `${master.discipline_name} Turnkey Works`,
      description: master.description || `Turnkey design, supply, execution and commissioning for ${master.discipline_name}`,
      quantity: 1,
      unit: 'Lot',
      rate: 50000,
      amount: 50000,
      is_included: true,
    };
    setDisciplineItems((prev) => [...prev, newItem]);
    setSelectedMasterId('');
    showSuccess(`Added "${master.discipline_name}" to template`);
  };

  const handleAddScopeUnderDiscipline = (discName: string, discId?: number | null) => {
    const newItem: TemplateDisciplineItem = {
      id: `di_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      discipline_id: discId || null,
      discipline_name: discName,
      item_name: 'Scope / Work Package Item',
      description: 'Detailed specifications, deliverables, and installation parameters',
      quantity: 1,
      unit: 'Nos',
      rate: 10000,
      amount: 10000,
      is_included: true,
    };
    setDisciplineItems((prev) => [...prev, newItem]);
    showSuccess(`Added scope deliverable under "${discName}"`);
  };

  const handleAddCustomDiscipline = () => {
    const newItem: TemplateDisciplineItem = isLabourMode
      ? {
          id: `lab_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
          discipline_id: null,
          labour_id: null,
          labour_type: 'direct_labour',
          payment_basis: 'hourly',
          discipline_name: 'Custom Labour / Crew',
          item_name: 'Temporary / Hourly Crew Deployment',
          description: 'Custom labour or contractor scope with payment basis & rate',
          quantity: 8,
          unit: 'Hours',
          rate: 250,
          amount: 2000,
          is_included: true,
        }
      : {
          id: `di_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
          discipline_id: null,
          discipline_name: 'Custom Turnkey Discipline',
          item_name: 'Detailed Scope of Work',
          description: 'Specification breakdown and turnkey site execution deliverables',
          quantity: 1,
          unit: 'Lot',
          rate: 25000,
          amount: 25000,
          is_included: true,
        };
    setDisciplineItems((prev) => [...prev, newItem]);
    showSuccess(isLabourMode ? 'Added custom labour item' : 'Added custom discipline item');
  };

  const handleDeleteDisciplineItem = (id: string) => {
    if (disciplineItems.length <= 1) {
      showWarning('The discipline table must contain at least one item');
      return;
    }
    setDisciplineItems((prev) => prev.filter((it) => it.id !== id));
  };

  const handleMoveDisciplineItem = (index: number, direction: 'up' | 'down') => {
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= disciplineItems.length) return;
    setDisciplineItems((prev) => {
      const next = [...prev];
      const temp = next[index];
      next[index] = next[targetIdx];
      next[targetIdx] = temp;
      return next;
    });
  };

  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  // Fetch company defaults, discipline master list, and load template
  useEffect(() => {
    if (!isOpen) return;

    // Fetch active Discipline, Labour, or Material Master records dynamically from database
    if (isMaterialsMode) {
      apiRequest<any>('/materials/master')
        .then((res) => {
          if (res.success && Array.isArray(res.data)) {
            setMaterialMasterList(res.data.filter((m: any) => m.status !== 'inactive'));
          }
        })
        .catch(() => {});
    } else if (isLabourMode) {
      apiRequest<any>('/labours')
        .then((res) => {
          if (res.success && Array.isArray(res.data)) {
            setLabourMasterList(res.data.filter((l: any) => l.status !== 'inactive'));
          }
        })
        .catch(() => {});
    } else {
      apiRequest<any>('/masters/disciplines?all=true')
        .then((res) => {
          if (res.success && Array.isArray(res.data) && res.data.length > 0) {
            const activeList = res.data.filter((d: any) => d.status !== 0);
            if (activeList.length > 0) {
              setDisciplineMasterList(activeList);
            }
          }
        })
        .catch(() => {});
    }

    // First fetch company profile settings to have real system defaults
    apiRequest<any>('/settings/company')
      .then((res) => {
        if (res.success && res.data) {
          const c = res.data;
          setBranding((prev) => ({
            ...prev,
            companyName: c.company_name || prev.companyName,
            address: c.address ? `${c.address}${c.city ? ', ' + c.city : ''}${c.pincode ? ' ' + c.pincode : ''}` : prev.address,
            taxNumber: c.gst_number ? `GSTIN: ${c.gst_number}` : prev.taxNumber,
            panNumber: c.pan_number ? `PAN: ${c.pan_number}` : prev.panNumber,
            email: c.email || prev.email,
            phone: c.phone || prev.phone,
            logoText: (c.company_name || 'PMS').split(' ')[0].toUpperCase(),
          }));
          if (c.currency_code) {
            setMeta((prev) => ({
              ...prev,
              currencySymbol: c.currency_code === 'INR' ? '₹' : c.currency_code === 'AED' ? 'AED' : c.currency_code === 'USD' ? '$' : c.currency_code,
            }));
          }
        }
      })
      .catch(() => {});

    if (templateId) {
      setIsLoading(true);
      apiRequest<any>(`/quotation-format-templates/${templateId}`)
        .then((res) => {
          if (res.success && res.data) {
            const d = res.data;
            setTemplateName(d.template_name || '');
            setProjectTypeId(d.project_type_id || '');
            setDescription(d.description || '');
            setFooterNote(d.footer_text || d.footer_note || 'Thank you for your business!');

            const isNoHdr = d.print_layout_type === 'without_header_footer' || d.show_header === 0;
            setPrintLayoutType(isNoHdr ? 'without_header_footer' : 'with_header_footer');
            const resH = d.reserve_header_space !== undefined ? Boolean(d.reserve_header_space) : isNoHdr;
            const resF = d.reserve_footer_space !== undefined ? Boolean(d.reserve_footer_space) : isNoHdr;
            setReserveHeaderSpace(resH);
            setReserveFooterSpace(resF);
            setHeaderSpaceMm(Number(d.header_space_mm ?? 45));
            setFooterSpaceMm(Number(d.footer_space_mm ?? 30));
            setLeftMarginMm(Number(d.left_margin_mm ?? 15));
            setRightMarginMm(Number(d.right_margin_mm ?? 15));
            if (resH && resF) setSpacingPreset('both');
            else if (resH) setSpacingPreset('header_only');
            else if (resF) setSpacingPreset('footer_only');
            else setSpacingPreset('none');

            if (d.page_settings) {
              const ps = typeof d.page_settings === 'string' ? JSON.parse(d.page_settings) : d.page_settings;
              if (ps.designPreset) setDesignPreset(ps.designPreset);
              if (ps.accentColor) setAccentColor(ps.accentColor);
              if (ps.bankInfo) setBankInfo(ps.bankInfo);
              if (ps.branding) setBranding((prev) => ({ ...prev, ...ps.branding }));
              if (ps.meta) setMeta((prev) => ({ ...prev, ...ps.meta }));
              if (isMaterialsMode && ps.materialItems && Array.isArray(ps.materialItems) && ps.materialItems.length > 0) {
                setDisciplineItems(ps.materialItems);
              } else if (isLabourMode && ps.labourItems && Array.isArray(ps.labourItems) && ps.labourItems.length > 0) {
                setDisciplineItems(ps.labourItems);
              } else if (ps.disciplineItems && Array.isArray(ps.disciplineItems) && ps.disciplineItems.length > 0) {
                setDisciplineItems(ps.disciplineItems);
              } else {
                setDisciplineItems(isLabourMode ? DEFAULT_LABOUR_ITEMS : isMaterialsMode ? DEFAULT_MATERIAL_ITEMS : DEFAULT_DISCIPLINE_ITEMS);
              }
            } else if (d.layout_type) {
              if (d.layout_type === 'modern' || d.layout_type === 'modern_geometric') {
                setDesignPreset('modern_geometric');
                setAccentColor('#0284c7');
              } else if (d.layout_type === 'detailed' || d.layout_type === 'curved_wave') {
                setDesignPreset('curved_wave');
                setAccentColor('#ea580c');
              } else if (d.layout_type === 'card_split') {
                setDesignPreset('card_split');
                setAccentColor('#ea580c');
              } else {
                setDesignPreset('classic_clean');
                setAccentColor('#4f46e5');
              }
            }

            if (d.sections_config && Array.isArray(d.sections_config) && d.sections_config.length > 0) {
              setSections(d.sections_config);
              setSelectedSectionId(d.sections_config[0].id);
            } else {
              setSections(DEFAULT_SECTIONS);
              setSelectedSectionId('sec_4');
            }

            if (d.payment_cycle_config && Array.isArray(d.payment_cycle_config) && d.payment_cycle_config.length > 0) {
              setPaymentSlabs(d.payment_cycle_config);
            } else {
              setPaymentSlabs(DEFAULT_PAYMENT_SLABS);
            }

            if (d.default_terms && Array.isArray(d.default_terms) && d.default_terms.length > 0) {
              setTerms(d.default_terms);
            } else {
              setTerms(DEFAULT_TERMS);
            }
          }
        })
        .catch((err) => {
          showError('Failed to load template: ' + err.message);
        })
        .finally(() => {
          setIsLoading(false);
        });
    } else {
      setTemplateName('');
      setProjectTypeId('');
      setDescription('');
      setSections(DEFAULT_SECTIONS);
      setPaymentSlabs(DEFAULT_PAYMENT_SLABS);
      setTerms(DEFAULT_TERMS);
      setDisciplineItems(DEFAULT_DISCIPLINE_ITEMS);
      setSelectedSectionId('sec_4');
      setDesignPreset('modern_geometric');
      setAccentColor('#0284c7');
      setFooterNote('Thank you for your business!');
      setCanvasViewMode('visual_drag');
      setPaperTheme('white_paper');
    }
  }, [isOpen, templateId]);

  const selectedSection = useMemo(() => {
    return sections.find((s) => s.id === selectedSectionId) || sections[0] || null;
  }, [sections, selectedSectionId]);

  const totalSlabPercentage = useMemo(() => {
    return paymentSlabs.reduce((sum, s) => sum + Number(s.percentage || 0), 0);
  }, [paymentSlabs]);

  const handlePresetChange = (preset: DesignPresetType) => {
    setDesignPreset(preset);
    if (preset === 'modern_geometric') setAccentColor('#0284c7');
    else if (preset === 'curved_wave') setAccentColor('#ea580c');
    else if (preset === 'card_split') setAccentColor('#ea580c');
    else if (preset === 'classic_clean') setAccentColor('#4f46e5');
  };

  // Drag and drop handlers
  const handleDragStart = (idx: number, e: React.DragEvent) => {
    setDraggedIndex(idx);
    e.dataTransfer.setData('text/plain', String(idx));
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: React.DragEvent, idx: number) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverIndex !== idx) {
      setDragOverIndex(idx);
    }
  };

  const handleDragLeave = () => {
    setDragOverIndex(null);
  };

  const handleDrop = (dropIndex: number) => {
    if (draggedIndex === null || draggedIndex === dropIndex) {
      setDraggedIndex(null);
      setDragOverIndex(null);
      return;
    }
    const updated = [...sections];
    const [moved] = updated.splice(draggedIndex, 1);
    updated.splice(dropIndex, 0, moved);
    setSections(updated);
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  const handleMoveUp = (idx: number) => {
    if (idx === 0) return;
    const updated = [...sections];
    const temp = updated[idx - 1];
    updated[idx - 1] = updated[idx];
    updated[idx] = temp;
    setSections(updated);
  };

  const handleMoveDown = (idx: number) => {
    if (idx === sections.length - 1) return;
    const updated = [...sections];
    const temp = updated[idx + 1];
    updated[idx + 1] = updated[idx];
    updated[idx] = temp;
    setSections(updated);
  };

  const handleToggleVisibility = (id: string) => {
    setSections((prev) =>
      prev.map((s) => (s.id === id ? { ...s, visible: !s.visible } : s))
    );
  };

  const handleUpdateSectionStyles = (sectionId: string, styleUpdates: Partial<SectionStyles>) => {
    setSections((prev) =>
      prev.map((s) => {
        if (s.id !== sectionId) return s;
        return {
          ...s,
          styles: {
            ...(s.styles || {}),
            ...styleUpdates,
          },
        };
      })
    );
  };

  const handleToggleWidthMode = (sectionId: string) => {
    setSections((prev) =>
      prev.map((s) => {
        if (s.id !== sectionId) return s;
        const currentMode = s.styles?.widthMode || (s.styles?.divAlignment === 'left' || s.styles?.divAlignment === 'right' ? 'half' : 'full');
        const nextMode = currentMode === 'full' ? 'half' : 'full';
        return {
          ...s,
          styles: {
            ...(s.styles || {}),
            widthMode: nextMode,
            divAlignment: nextMode === 'half' ? (s.styles?.divAlignment || 'left') : 'center',
          },
        };
      })
    );
  };

  const handleToggleDivArrangement = (sectionId: string) => {
    setSections((prev) =>
      prev.map((s) => {
        if (s.id !== sectionId) return s;
        const current = s.styles?.divArrangement || 'left_right';
        let next: 'left_right' | 'right_left' | 'top_bottom' | 'bottom_top' = 'right_left';
        if (current === 'left_right') next = 'right_left';
        else if (current === 'right_left') next = 'top_bottom';
        else if (current === 'top_bottom') next = 'bottom_top';
        else next = 'left_right';
        return {
          ...s,
          styles: {
            ...(s.styles || {}),
            divArrangement: next,
          },
        };
      })
    );
  };

  const estimateSectionHeight = (sec: TemplateSection): number => {
    switch (sec.type) {
      case 'company_header':
        return 125;
      case 'meta_grid':
        return sec.styles?.widthMode === 'half' ? 120 : 180;
      case 'custom_text':
        return (sec.content && sec.content.length > 200) ? 110 : 75;
      case 'discipline_items':
        return 65 + (disciplineItems.length * 42);
      case 'totals_summary':
        return 155;
      case 'payment_milestones':
        return 60 + (paymentSlabs.length * 32);
      case 'terms_conditions':
        return 50 + (terms.length * 28);
      case 'bank_details':
        return sec.styles?.widthMode === 'half' ? 95 : 125;
      case 'signatures':
        return 130;
      case 'page_break':
        return 0;
      default:
        return 85;
    }
  };

  const handleToggleSectionPage = (id: string) => {
    const totalPages = Math.max(2, paginatedSections.length);
    setSections((prev) =>
      prev.map((s) => {
        if (s.id !== id) return s;
        const currentP = s.page || 1;
        const nextP = currentP >= totalPages ? 1 : currentP + 1;
        return { ...s, page: nextP };
      })
    );
  };

  const paginatedSections = useMemo(() => {
    // 1. Explicit page_break
    const hasExplicitPageBreak = sections.some((s) => s.type === 'page_break');
    if (hasExplicitPageBreak) {
      const result: { pageNum: number; sections: TemplateSection[] }[] = [];
      let pNum = 1;
      let curList: TemplateSection[] = [];
      for (const s of sections) {
        if (s.type === 'page_break') {
          if (curList.length > 0) {
            result.push({ pageNum: pNum, sections: curList });
            curList = [];
            pNum += 1;
          }
        } else {
          curList.push(s);
        }
      }
      if (curList.length > 0) {
        result.push({ pageNum: pNum, sections: curList });
      }
      return result;
    }

    // 2. Dynamic Responsive Budgeting with user page hints:
    // A4 printable budget is ~820px.
    // Automatically splits across Page 1, Page 2, Page 3 etc. whenever boundary is crossed!
    const pages: { pageNum: number; sections: TemplateSection[] }[] = [];
    let curPageNum = 1;
    let curSections: TemplateSection[] = [];
    let curHeight = 0;
    const PAGE_BUDGET = 820;

    for (const sec of sections) {
      if (!sec.visible && canvasViewMode === 'preview_clean') continue;

      const estimatedH = estimateSectionHeight(sec);
      const requestedPage = sec.page || 1;

      // If user explicitly pinned this section to a higher page, jump to that page
      if (requestedPage > curPageNum && curSections.length > 0) {
        pages.push({ pageNum: curPageNum, sections: curSections });
        curSections = [sec];
        curPageNum = requestedPage;
        curHeight = estimatedH;
        continue;
      }

      // If adding this section crosses the A4 printable boundary, cleanly start next page!
      if (curSections.length > 0 && curHeight + estimatedH > PAGE_BUDGET) {
        pages.push({ pageNum: curPageNum, sections: curSections });
        curSections = [sec];
        curPageNum += 1;
        curHeight = estimatedH;
      } else {
        curSections.push(sec);
        curHeight += estimatedH;
      }
    }

    if (curSections.length > 0) {
      pages.push({ pageNum: curPageNum, sections: curSections });
    }

    return pages.length > 0 ? pages : [{ pageNum: 1, sections }];
  }, [sections, canvasViewMode, paymentSlabs.length, terms.length, disciplineItems.length]);

  const handleDeleteSection = (id: string) => {
    if (sections.length <= 1) {
      showWarning('A template must have at least one section');
      return;
    }
    setSections((prev) => prev.filter((s) => s.id !== id));
    if (selectedSectionId === id) {
      const remaining = sections.filter((s) => s.id !== id);
      if (remaining.length > 0) setSelectedSectionId(remaining[0].id);
    }
  };

  const handleAddSection = (type: TemplateSection['type']) => {
    const newId = `sec_${Date.now()}`;
    const titlesMap: Record<TemplateSection['type'], string> = {
      company_header: 'Company Header & Brand',
      meta_grid: 'Quotation & Customer Details',
      custom_text: 'Custom Text / Scope Notes',
      discipline_items: 'Discipline Items Table',
      totals_summary: 'Subtotal & Grand Total',
      payment_milestones: 'Payment Schedule & Milestones',
      terms_conditions: 'Terms & Conditions Clauses',
      bank_details: 'Bank Remittance Details',
      signatures: 'Signature & Acceptance Block',
      page_break: 'Page Break (A4 Split)',
    };

    const newSec: TemplateSection = {
      id: newId,
      type,
      title: titlesMap[type] || 'New Section',
      visible: true,
      alignment: type === 'totals_summary' ? 'right' : 'left',
      page: type === 'payment_milestones' || type === 'terms_conditions' ? 2 : 1,
      styles: type === 'discipline_items' ? { headerBg: accentColor, headerColor: '#ffffff' } : undefined,
    };

    setSections((prev) => [...prev, newSec]);
    setSelectedSectionId(newId);
    showSuccess(`Added section: ${newSec.title}`);
  };

  const handleSave = async () => {
    if (!templateName.trim()) {
      showError('Template Name is required');
      return;
    }

    if (totalSlabPercentage !== 100) {
      showWarning(`Payment milestone percentages total ${totalSlabPercentage}%. Recommended total is 100%.`);
    }

    try {
      setIsSaving(true);
      const sectionsWithResolvedPages = sections.map((sec) => {
        const foundPageGroup = paginatedSections.find((p) => p.sections.some((s) => s.id === sec.id));
        return {
          ...sec,
          page: foundPageGroup ? foundPageGroup.pageNum : sec.page || 1,
        };
      });

      const termsSec = sectionsWithResolvedPages.find((s) => s.type === 'terms_conditions');
      const showTermsConditions = Boolean(termsSec && termsSec.visible !== false && terms && terms.length > 0);

      const slabsSec = sectionsWithResolvedPages.find((s) => s.type === 'payment_milestones');
      const showPaymentSlabs = Boolean(slabsSec && slabsSec.visible !== false && paymentSlabs && paymentSlabs.length > 0);

      const discSec = sectionsWithResolvedPages.find((s) => s.type === 'discipline_items');
      const showDisciplineSummary = Boolean(discSec && discSec.visible !== false);

      const totalSlabPct = paymentSlabs.reduce((sum, s) => sum + Number(s.percentage || 0), 0);
      if (paymentSlabs.some((s) => Number(s.percentage) < 0 || Number(s.percentage) > 100)) {
        showWarning('Each payment slab percentage must be between 0 and 100.');
        return;
      }
      if (totalSlabPct > 100.01) {
        showWarning(`Total payment slab percentage (${totalSlabPct.toFixed(1)}%) cannot exceed 100%.`);
        return;
      }
      if (disciplineItems.some((it) => Number(it.quantity) < 0 || Number(it.rate) < 0)) {
        showWarning('Quantities, hours, and rates cannot be negative.');
        return;
      }

      const payload = {
        template_name: templateName.trim(),
        project_type_id: projectTypeId !== '' ? Number(projectTypeId) : null,
        description: description.trim() || null,
        layout_type: designPreset,
        costing_mode: isLabourMode ? 'labour_only' : isMaterialsMode ? 'materials_only' : 'turnkey',
        print_layout_type: printLayoutType,
        show_header: printLayoutType === 'without_header_footer' ? 0 : 1,
        show_footer: printLayoutType === 'without_header_footer' ? 0 : 1,
        reserve_header_space: reserveHeaderSpace ? 1 : 0,
        reserve_footer_space: reserveFooterSpace ? 1 : 0,
        header_space_mm: Number(headerSpaceMm || 45),
        footer_space_mm: Number(footerSpaceMm || 30),
        left_margin_mm: Number(leftMarginMm || 15),
        right_margin_mm: Number(rightMarginMm || 15),
        sections_config: sectionsWithResolvedPages,
        payment_cycle_config: paymentSlabs,
        default_terms: terms,
        show_terms_conditions: showTermsConditions ? 1 : 0,
        show_payment_slabs: showPaymentSlabs ? 1 : 0,
        show_discipline_summary: showDisciplineSummary ? 1 : 0,
        show_itemized_breakdown: showDisciplineSummary ? 1 : 0,
        footer_text: footerNote.trim() || null,
        page_settings: {
          designPreset,
          accentColor,
          branding,
          meta,
          bankInfo,
          disciplineItems,
          ...(isLabourMode ? { labourItems: disciplineItems } : {}),
          ...(isMaterialsMode ? { materialItems: disciplineItems } : {}),
          print_layout_type: printLayoutType,
          header_space_mm: Number(headerSpaceMm || 45),
          footer_space_mm: Number(footerSpaceMm || 30),
          left_margin_mm: Number(leftMarginMm || 15),
          right_margin_mm: Number(rightMarginMm || 15),
          reserve_header_space: reserveHeaderSpace,
          reserve_footer_space: reserveFooterSpace,
        },
        module_context: moduleContext,
      };

      if (templateId) {
        await apiRequest(`/quotation-format-templates/${templateId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showSuccess('Quotation template updated successfully!');
      } else {
        await apiRequest('/quotation-format-templates', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showSuccess('Quotation template created successfully!');
      }

      onSaved();
      onClose();
    } catch (err: any) {
      showError(err.message || 'Failed to save template');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDuplicate = async () => {
    if (!templateId) return;
    try {
      setIsSaving(true);
      await apiRequest(`/quotation-format-templates/${templateId}/duplicate`, { method: 'POST' });
      showSuccess('Template duplicated successfully!');
      onSaved();
      onClose();
    } catch (err: any) {
      showError(err.message || 'Failed to duplicate template');
    } finally {
      setIsSaving(false);
    }
  };

  if (!isOpen) return null;

  // Paper palette depending on paperTheme
  const isDarkPaper = paperTheme === 'dark_paper';
  const paperBg = isDarkPaper ? '#0f172a' : '#ffffff';
  const paperText = isDarkPaper ? '#f8fafc' : '#0f172a';
  const paperSubtext = isDarkPaper ? '#94a3b8' : '#64748b';
  const paperBorder = isDarkPaper ? 'rgba(255, 255, 255, 0.12)' : '#e2e8f0';
  const paperRowAlt = isDarkPaper ? 'rgba(255, 255, 255, 0.03)' : 'rgba(2, 132, 199, 0.03)';
  const paperCardBg = isDarkPaper ? 'rgba(255, 255, 255, 0.05)' : '#fff7ed';
  const paperCardBorder = isDarkPaper ? 'rgba(255, 255, 255, 0.1)' : '#ffedd5';

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        background: 'rgba(0, 0, 0, 0.75)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        flexDirection: 'column',
        height: '100vh',
        width: '100vw',
        overflow: 'hidden',
      }}
    >
      {/* ── TOP HEADER TOOLBAR ─────────────────────────────────── */}
      <div
        style={{
          background: 'var(--bg-card)',
          borderBottom: '1px solid var(--border-color)',
          padding: '0.6rem 1.25rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.75rem',
          flexWrap: 'wrap',
          flexShrink: 0,
          boxShadow: 'var(--shadow-sm)',
        }}
      >
        {/* Left: Template Name */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <div
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '8px',
              background: accentColor,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff',
              boxShadow: '0 2px 8px rgba(0,0,0,0.2)',
            }}
          >
            <Sliders size={18} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <input
                type="text"
                value={templateName}
                onChange={(e) => setTemplateName(e.target.value)}
                placeholder="Template Name (e.g. Modern Turnkey Proposal)"
                style={{
                  fontSize: '1rem',
                  fontWeight: 700,
                  color: 'var(--text-primary)',
                  background: 'transparent',
                  border: 'none',
                  borderBottom: `2px dashed ${accentColor}`,
                  padding: '0.15rem 0.35rem',
                  outline: 'none',
                  minWidth: '240px',
                }}
              />
              <Badge variant="info">Editable Builder</Badge>
            </div>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>
              100% Configurable Content • Zero Hardcoded Fields • Drag & Drop
            </div>
          </div>
        </div>

        {/* Center: Reference Formats & Zoom */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
          {/* Format Selector Pills */}
          <div style={{ display: 'flex', background: 'var(--bg-secondary)', padding: '0.2rem', borderRadius: '8px', border: '1px solid var(--border-color)', gap: '0.2rem' }}>
            {[
              { id: 'modern_geometric', label: 'Ref 1: Geometric', icon: '🔷' },
              { id: 'curved_wave', label: 'Ref 2: Wave', icon: '🌊' },
              { id: 'card_split', label: 'Ref 3: Dual Card', icon: '📑' },
              { id: 'classic_clean', label: 'Ref 4: Classic', icon: '🏛️' },
            ].map((fmt) => {
              const isActive = designPreset === fmt.id;
              return (
                <button
                  key={fmt.id}
                  type="button"
                  onClick={() => handlePresetChange(fmt.id as DesignPresetType)}
                  style={{
                    padding: '0.25rem 0.55rem',
                    borderRadius: '6px',
                    fontSize: '0.74rem',
                    fontWeight: isActive ? 700 : 500,
                    background: isActive ? accentColor : 'transparent',
                    color: isActive ? '#ffffff' : 'var(--text-secondary)',
                    border: 'none',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.25rem',
                  }}
                  title={fmt.label}
                >
                  <span>{fmt.icon}</span>
                  <span>{fmt.label}</span>
                </button>
              );
            })}
          </div>

          {/* Color Palette Swatches */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', padding: '0.2rem 0.4rem', background: 'var(--bg-secondary)', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
            {['#0284c7', '#ea580c', '#f97316', '#4f46e5', '#059669', '#0f172a'].map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setAccentColor(c)}
                style={{
                  width: '18px',
                  height: '18px',
                  borderRadius: '50%',
                  background: c,
                  border: accentColor === c ? '2px solid #ffffff' : '1px solid var(--border-color)',
                  boxShadow: accentColor === c ? `0 0 0 2px ${accentColor}` : 'none',
                  cursor: 'pointer',
                  padding: 0,
                }}
              />
            ))}
          </div>

          {/* Panel Toggles & Zoom Selector */}
          <button
            type="button"
            onClick={() => setIsLeftPanelOpen(!isLeftPanelOpen)}
            style={{
              padding: '0.25rem 0.5rem',
              borderRadius: '6px',
              fontSize: '0.7rem',
              fontWeight: 600,
              background: isLeftPanelOpen ? 'var(--bg-secondary)' : 'rgba(2, 132, 199, 0.12)',
              color: isLeftPanelOpen ? 'var(--text-secondary)' : accentColor,
              border: `1px solid ${isLeftPanelOpen ? 'var(--border-color)' : accentColor}`,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.25rem',
            }}
            title={isLeftPanelOpen ? 'Collapse Sections Library' : 'Expand Sections Library'}
          >
            <Layers size={12} />
            <span>{isLeftPanelOpen ? '◀ Library' : '▶ Library'}</span>
          </button>

          {/* Zoom Level Selector to prevent small screen clipping */}
          <div style={{ display: 'flex', alignItems: 'center', background: 'var(--bg-secondary)', borderRadius: '6px', border: '1px solid var(--border-color)', padding: '0.1rem 0.4rem', gap: '0.25rem' }}>
            <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Zoom:</span>
            <select
              value={zoomLevel}
              onChange={(e) => setZoomLevel(parseFloat(e.target.value))}
              style={{
                fontSize: '0.72rem',
                background: 'transparent',
                color: 'var(--text-primary)',
                border: 'none',
                outline: 'none',
                cursor: 'pointer',
                fontWeight: 600,
              }}
            >
              <option value={0.5}>50% (Small Screen)</option>
              <option value={0.65}>65% (Laptop)</option>
              <option value={0.75}>75% (Medium)</option>
              <option value={0.85}>85% (Fit)</option>
              <option value={1.0}>100% (Actual)</option>
              <option value={1.15}>115% (Large)</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => setIsRightPanelOpen(!isRightPanelOpen)}
            style={{
              padding: '0.25rem 0.5rem',
              borderRadius: '6px',
              fontSize: '0.7rem',
              fontWeight: 600,
              background: isRightPanelOpen ? 'var(--bg-secondary)' : 'rgba(2, 132, 199, 0.12)',
              color: isRightPanelOpen ? 'var(--text-secondary)' : accentColor,
              border: `1px solid ${isRightPanelOpen ? 'var(--border-color)' : accentColor}`,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.25rem',
            }}
            title={isRightPanelOpen ? 'Collapse Inspector Panel' : 'Expand Inspector Panel'}
          >
            <Sliders size={12} />
            <span>{isRightPanelOpen ? 'Inspector ▶' : '◀ Inspector'}</span>
          </button>
        </div>

        {/* Right: Print Layout Toggle, View Mode Toggle & Save */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
          {/* Quick Print Layout Switcher */}
          <button
            type="button"
            onClick={() => {
              const next = printLayoutType === 'with_header_footer' ? 'without_header_footer' : 'with_header_footer';
              setPrintLayoutType(next);
              setActiveInspectorTab('letterhead');
            }}
            title="Toggle between Complete Digital and Pre-Printed Letterhead Stationery"
            style={{
              padding: '0.25rem 0.55rem',
              borderRadius: '6px',
              fontSize: '0.72rem',
              fontWeight: 700,
              background: printLayoutType === 'without_header_footer' ? 'rgba(234, 88, 12, 0.15)' : 'rgba(59, 130, 246, 0.12)',
              color: printLayoutType === 'without_header_footer' ? '#ea580c' : '#2563eb',
              border: `1px solid ${printLayoutType === 'without_header_footer' ? '#ea580c' : '#2563eb'}`,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.3rem',
            }}
          >
            <Layout size={13} />
            <span>{printLayoutType === 'without_header_footer' ? '📄 Pre-Printed Letterhead' : '🖨️ Digital Complete'}</span>
          </button>

          <div style={{ display: 'flex', background: 'var(--bg-secondary)', padding: '0.15rem', borderRadius: '6px', border: '1px solid var(--border-color)' }}>
            <button
              type="button"
              onClick={() => setCanvasViewMode('visual_drag')}
              style={{
                padding: '0.25rem 0.5rem',
                borderRadius: '4px',
                fontSize: '0.72rem',
                fontWeight: 600,
                background: canvasViewMode === 'visual_drag' ? 'var(--primary-color)' : 'transparent',
                color: canvasViewMode === 'visual_drag' ? '#ffffff' : 'var(--text-secondary)',
                border: 'none',
                cursor: 'pointer',
              }}
            >
              Visual A4
            </button>
            <button
              type="button"
              onClick={() => setCanvasViewMode('compact_flow')}
              style={{
                padding: '0.25rem 0.5rem',
                borderRadius: '4px',
                fontSize: '0.72rem',
                fontWeight: 600,
                background: canvasViewMode === 'compact_flow' ? 'var(--primary-color)' : 'transparent',
                color: canvasViewMode === 'compact_flow' ? '#ffffff' : 'var(--text-secondary)',
                border: 'none',
                cursor: 'pointer',
              }}
            >
              Section Flow
            </button>
            <button
              type="button"
              onClick={() => setCanvasViewMode('preview_clean')}
              style={{
                padding: '0.25rem 0.5rem',
                borderRadius: '4px',
                fontSize: '0.72rem',
                fontWeight: 600,
                background: canvasViewMode === 'preview_clean' ? 'var(--primary-color)' : 'transparent',
                color: canvasViewMode === 'preview_clean' ? '#ffffff' : 'var(--text-secondary)',
                border: 'none',
                cursor: 'pointer',
              }}
            >
              Clean PDF
            </button>
          </div>

          <button
            type="button"
            onClick={() => setPaperTheme(isDarkPaper ? 'white_paper' : 'dark_paper')}
            style={{
              padding: '0.35rem 0.5rem',
              borderRadius: '6px',
              fontSize: '0.72rem',
              background: 'var(--bg-secondary)',
              color: 'var(--text-secondary)',
              border: '1px solid var(--border-color)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.25rem',
            }}
            title={isDarkPaper ? 'Switch to White Paper' : 'Switch to Dark Sheet Canvas'}
          >
            {isDarkPaper ? <Sun size={13} /> : <Moon size={13} />}
          </button>

          {templateId && (
            <Button variant="secondary" size="sm" onClick={handleDuplicate} title="Duplicate Template">
              <Copy size={13} /> <span>Duplicate</span>
            </Button>
          )}

          <Button variant="primary" size="sm" onClick={handleSave} disabled={isSaving}>
            <Save size={13} /> <span>{isSaving ? 'Saving...' : 'Save Template'}</span>
          </Button>

          <button
            onClick={onClose}
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--text-secondary)',
              cursor: 'pointer',
              padding: '0.35rem',
              display: 'flex',
              alignItems: 'center',
              borderRadius: '4px',
            }}
            title="Close"
          >
            <X size={18} />
          </button>
        </div>
      </div>

      {/* ── 3-PANEL RESPONSIVE BODY ────────────────────────────────────────── */}
      <div style={{ flex: 1, display: 'flex', minHeight: 0, overflow: 'hidden' }}>
        {/* 1. LEFT TOOLBOX: AVAILABLE SECTIONS */}
        <div
          style={{
            width: isLeftPanelOpen ? '230px' : '0px',
            background: 'var(--bg-card)',
            borderRight: isLeftPanelOpen ? '1px solid var(--border-color)' : 'none',
            display: 'flex',
            flexDirection: 'column',
            overflowY: 'auto',
            overflowX: 'hidden',
            flexShrink: 0,
            transition: 'width 0.2s ease',
          }}
        >
          <div style={{ padding: '0.75rem 1rem', borderBottom: '1px solid var(--border-color)' }}>
            <h4 style={{ fontSize: '0.78rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-secondary)', margin: 0 }}>
              Sections Library
            </h4>
            <p style={{ fontSize: '0.68rem', color: 'var(--text-muted)', margin: '0.15rem 0 0 0' }}>
              Click to insert into layout.
            </p>
          </div>

          <div style={{ padding: '0.6rem', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
            {[
              { type: 'company_header', label: 'Company Header', icon: Building2, desc: 'Logo, Company Details, Accent Banner' },
              { type: 'meta_grid', label: 'Quotation Meta Details', icon: Calendar, desc: 'Client, Project, Dates, Summary Boxes' },
              { type: 'custom_text', label: 'Introduction Scope Note', icon: FileText, desc: 'Preamble or work description text' },
              { type: 'discipline_items', label: 'Discipline Items Table', icon: Layers, desc: 'Dynamic BOQ & Itemized Scopes' },
              { type: 'totals_summary', label: 'Subtotal & Tax Summary', icon: DollarSign, desc: 'Subtotal, discount, taxes, grand total' },
              { type: 'payment_milestones', label: 'Payment Schedule', icon: CheckCircle2, desc: 'Advance, milestones, completion %' },
              { type: 'terms_conditions', label: 'Terms & Conditions', icon: Sparkles, desc: 'Clauses, warranty, exclusions' },
              { type: 'bank_details', label: 'Bank Remittance', icon: Building2, desc: 'Bank account, remittance coordinates' },
              { type: 'signatures', label: 'Signatures & Signoff', icon: Check, desc: 'Authorized signatory & client acceptance' },
              { type: 'page_break', label: 'Page Break', icon: ArrowRight, desc: 'Splits onto a new A4 print page' },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.type}
                  type="button"
                  onClick={() => handleAddSection(item.type as any)}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '0.55rem',
                    padding: '0.5rem 0.65rem',
                    borderRadius: '6px',
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--border-color)',
                    color: 'var(--text-primary)',
                    textAlign: 'left',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.borderColor = accentColor;
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = 'var(--border-color)';
                  }}
                >
                  <div style={{ marginTop: '0.1rem', color: accentColor }}>
                    <Icon size={14} />
                  </div>
                  <div>
                    <div style={{ fontSize: '0.78rem', fontWeight: 600 }}>{item.label}</div>
                    <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>{item.desc}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. CENTER CANVAS: RESPONSIVE A4 DOCUMENT PREVIEW & DRAG-AND-DROP */}
        <div
          style={{
            flex: 1,
            background: 'var(--bg-primary)',
            overflowY: 'auto',
            overflowX: 'auto',
            padding: '1.25rem',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            minHeight: 0,
            height: '100%',
          }}
        >
          {isLoading ? (
            <div style={{ color: 'var(--text-muted)', textAlign: 'center', marginTop: '4rem' }}>Loading template...</div>
          ) : canvasViewMode === 'compact_flow' ? (
            /* COMPACT FLOW LIST (FOR RAPID REORDERING) */
            <div style={{ width: '100%', maxWidth: '680px', display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.76rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-secondary)' }}>
                  QUOTATION SECTION FLOW ({sections.length} Sections)
                </span>
                <span style={{ fontSize: '0.7rem', color: accentColor, display: 'flex', alignItems: 'center', gap: '0.25rem', fontWeight: 600 }}>
                  <GripVertical size={13} /> Drag handles to reorder sections
                </span>
              </div>

              {sections.map((sec, idx) => {
                const isSelected = sec.id === selectedSectionId;
                const isDisciplineSec = sec.type === 'discipline_items';
                const isPageBreak = sec.type === 'page_break';

                return (
                  <div
                    key={sec.id}
                    draggable
                    onDragStart={(e) => handleDragStart(idx, e)}
                    onDragOver={(e) => handleDragOver(e, idx)}
                    onDragLeave={handleDragLeave}
                    onDrop={() => handleDrop(idx)}
                    onClick={() => {
                      setSelectedSectionId(sec.id);
                      if (sec.type === 'discipline_items') {
                        setActiveInspectorTab('items');
                      } else if (sec.type === 'payment_milestones' || sec.type === 'terms_conditions') {
                        setActiveInspectorTab('slabs');
                      } else if (sec.type === 'company_header') {
                        setActiveInspectorTab('branding');
                      } else if (sec.type === 'meta_grid') {
                        setActiveInspectorTab('meta');
                      } else {
                        setActiveInspectorTab('format');
                      }
                    }}
                    style={{
                      padding: isPageBreak ? '0.6rem 0.85rem' : '0.75rem 1rem',
                      borderRadius: '8px',
                      background: isPageBreak ? 'var(--bg-secondary)' : isSelected ? 'rgba(79, 70, 229, 0.1)' : 'var(--bg-card)',
                      border: isSelected ? `2px solid ${accentColor}` : dragOverIndex === idx ? `2px dashed ${accentColor}` : '1px solid var(--border-color)',
                      borderLeft: isDisciplineSec || isSelected ? `4px solid ${accentColor}` : undefined,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.75rem',
                      opacity: sec.visible ? 1 : 0.45,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                      <div style={{ cursor: 'grab', color: 'var(--text-muted)' }}>
                        <GripVertical size={16} />
                      </div>
                      <span style={{ fontSize: '0.76rem', fontWeight: 700, color: accentColor }}>#{idx + 1}</span>
                      <div>
                        <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)' }}>{sec.title}</div>
                        <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>Type: {sec.type}</div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }} onClick={(e) => e.stopPropagation()}>
                      <button type="button" onClick={() => handleMoveUp(idx)} disabled={idx === 0} style={{ background: 'transparent', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}><ChevronUp size={15} /></button>
                      <button type="button" onClick={() => handleMoveDown(idx)} disabled={idx === sections.length - 1} style={{ background: 'transparent', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}><ChevronDown size={15} /></button>
                      <button type="button" onClick={() => handleToggleVisibility(sec.id)} style={{ background: 'transparent', border: 'none', color: sec.visible ? '#10b981' : 'var(--text-muted)', cursor: 'pointer' }}>{sec.visible ? <Eye size={15} /> : <X size={15} />}</button>
                      <button type="button" onClick={() => handleDeleteSection(sec.id)} style={{ background: 'transparent', border: 'none', color: 'var(--danger)', cursor: 'pointer' }}><Trash2 size={14} /></button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* MULTI-PAGE RESPONSIVE A4 DOCUMENT PREVIEW */
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '1.5rem',
                transformOrigin: 'top center',
                transform: `scale(${zoomLevel})`,
                transition: 'transform 0.15s ease',
                width: '100%',
                maxWidth: '794px',
                marginBottom: '4rem',
              }}
            >
              {paginatedSections.map((pageGroup, pIdx) => {
                const isFirstPage = pIdx === 0;
                const isLastPage = pIdx === paginatedSections.length - 1;

                return (
                  <React.Fragment key={pageGroup.pageNum}>
                    {/* Visual Page Break Separator Between Pages */}
                    {pIdx > 0 && (
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.75rem',
                          width: '100%',
                          margin: '1.25rem 0',
                        }}
                      >
                        <div style={{ flex: 1, borderTop: '2px dashed var(--border-color)' }} />
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.45rem',
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            padding: '0.35rem 1.1rem',
                            borderRadius: '999px',
                            background: 'var(--bg-card)',
                            border: `1px solid ${accentColor}`,
                            color: accentColor,
                            boxShadow: 'var(--shadow-md)',
                          }}
                        >
                          <span>📄 A4 Page Break • Sheet {pageGroup.pageNum} of {paginatedSections.length}</span>
                          <span style={{ color: 'var(--text-muted)' }}>• Clean Page Boundary</span>
                        </div>
                        <div style={{ flex: 1, borderTop: '2px dashed var(--border-color)' }} />
                      </div>
                    )}

                    {/* Discrete A4 Sheet */}
                    <div
                      style={{
                        width: '794px',
                        minHeight: '1123px',
                        height: 'auto',
                        background: paperBg,
                        color: paperText,
                        boxShadow: isDarkPaper ? '0 12px 40px rgba(0, 0, 0, 0.6)' : '0 10px 35px rgba(0, 0, 0, 0.12)',
                        borderRadius: '6px',
                        border: `1px solid ${paperBorder}`,
                        padding: printLayoutType === 'without_header_footer'
                          ? `28px ${Math.max(20, leftMarginMm * 3.78)}px 28px ${Math.max(20, rightMarginMm * 3.78)}px`
                          : '40px 40px 32px 40px',
                        fontFamily: 'Inter, Helvetica, Arial, sans-serif',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.85rem',
                        position: 'relative',
                        boxSizing: 'border-box',
                        flexShrink: 0,
                      }}
                    >
                      {/* Top Pre-Printed Reserved Space Guide (In Without Header & Footer mode) */}
                      {printLayoutType === 'without_header_footer' && reserveHeaderSpace && (
                        <div
                          style={{
                            height: `${Math.max(42, headerSpaceMm * 3.78)}px`,
                            width: '100%',
                            border: '2px dashed #ea580c',
                            background: isDarkPaper ? 'rgba(234, 88, 12, 0.08)' : 'rgba(234, 88, 12, 0.04)',
                            borderRadius: '4px',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'center',
                            padding: '0.4rem 1rem',
                            boxSizing: 'border-box',
                            marginBottom: '0.4rem',
                            flexShrink: 0,
                            userSelect: 'none',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#ea580c', fontWeight: 800, fontSize: '0.76rem', textTransform: 'uppercase' }}>
                            <Layout size={14} />
                            <span>Reserved Pre-Printed Letterhead Space ({headerSpaceMm} mm)</span>
                          </div>
                          <div style={{ fontSize: '0.66rem', color: paperSubtext, marginTop: '0.15rem', textAlign: 'center' }}>
                            Physical stationery paper already contains company header & logo. Printable content starts below this line.
                          </div>
                        </div>
                      )}

                      {/* Continuation Header on Page 2+ (Hidden in without_header_footer mode) */}
                      {!isFirstPage && printLayoutType !== 'without_header_footer' && (
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            borderBottom: `1px solid ${paperBorder}`,
                            paddingBottom: '0.45rem',
                            marginBottom: '0.35rem',
                            fontSize: '0.72rem',
                            color: paperSubtext,
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                            <strong style={{ color: accentColor, fontSize: '0.76rem' }}>{branding.companyName}</strong>
                            <span>• Turnkey Commercial Proposal</span>
                          </div>
                          <div style={{ fontWeight: 600 }}>
                            Ref: QT-2026-0042 • Page {pageGroup.pageNum} of {paginatedSections.length}
                          </div>
                        </div>
                      )}

                      {/* Sections on this page */}
                      {pageGroup.sections.map((sec) => {
                        const idx = sections.findIndex((s) => s.id === sec.id);
                        const isSelected = sec.id === selectedSectionId;
                        const isDraggingThis = draggedIndex === idx;
                        const isDropTarget = dragOverIndex === idx;
                        const showInteractiveControls = canvasViewMode === 'visual_drag';

                        if (!sec.visible && canvasViewMode === 'preview_clean') {
                          return null;
                        }

                        return (
                          <div
                            key={sec.id}
                            draggable={showInteractiveControls}
                            onDragStart={(e) => showInteractiveControls && handleDragStart(idx, e)}
                            onDragOver={(e) => showInteractiveControls && handleDragOver(e, idx)}
                            onDragLeave={handleDragLeave}
                            onDrop={() => showInteractiveControls && handleDrop(idx)}
                            onClick={() => {
                              setSelectedSectionId(sec.id);
                              if (sec.type === 'discipline_items') {
                                setActiveInspectorTab('items');
                              } else if (sec.type === 'payment_milestones' || sec.type === 'terms_conditions') {
                                setActiveInspectorTab('slabs');
                              } else if (sec.type === 'company_header') {
                                setActiveInspectorTab('branding');
                              } else if (sec.type === 'meta_grid') {
                                setActiveInspectorTab('meta');
                              } else {
                                setActiveInspectorTab('format');
                              }
                            }}
                            style={{
                              position: 'relative',
                              borderRadius: '4px',
                              padding: showInteractiveControls ? '0.35rem' : '0',
                              border: showInteractiveControls
                                ? isSelected
                                  ? `2px solid ${accentColor}`
                                  : isDropTarget
                                  ? `2px dashed ${accentColor}`
                                  : '1px dashed transparent'
                                : 'none',
                              background: showInteractiveControls && isSelected
                                ? isDarkPaper ? 'rgba(255, 255, 255, 0.03)' : 'rgba(2, 132, 199, 0.02)'
                                : 'transparent',
                              opacity: isDraggingThis ? 0.35 : sec.visible ? 1 : 0.45,
                              transition: 'all 0.15s ease',
                              cursor: showInteractiveControls ? 'pointer' : 'default',
                            }}
                          >
                            {/* Floating Controls Bar (in visual_drag mode) */}
                            {showInteractiveControls && (
                              <div
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  marginBottom: '0.35rem',
                                  background: isDarkPaper ? '#1e293b' : '#f1f5f9',
                                  padding: '0.2rem 0.5rem',
                                  borderRadius: '4px',
                                  border: `1px solid ${isSelected ? accentColor : paperBorder}`,
                                  fontSize: '0.68rem',
                                  color: paperSubtext,
                                  flexWrap: 'wrap',
                                  gap: '0.3rem',
                                }}
                              >
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                                  <span style={{ cursor: 'grab', color: accentColor }}>
                                    <GripVertical size={13} />
                                  </span>
                                  <span style={{ fontWeight: 700, color: accentColor }}>#{idx + 1}</span>
                                  <span style={{ fontWeight: 600, color: paperText }}>{sec.title}</span>
                                  {!sec.visible && <span style={{ color: 'var(--danger)', fontWeight: 700 }}>(Hidden)</span>}
                                </div>

                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', flexWrap: 'wrap' }} onClick={(e) => e.stopPropagation()}>
                                    {/* Page Placement Toggle Button */}
                                    <button
                                      type="button"
                                      onClick={() => handleToggleSectionPage(sec.id)}
                                      title={`Currently on Page ${pageGroup.pageNum}. Click to move page.`}
                                      style={{
                                        background: 'rgba(79, 70, 229, 0.08)',
                                        border: `1px solid ${accentColor}`,
                                        color: accentColor,
                                        cursor: 'pointer',
                                        padding: '0.12rem 0.35rem',
                                        borderRadius: '3px',
                                        fontSize: '0.62rem',
                                        fontWeight: 700,
                                      }}
                                    >
                                      📄 P{pageGroup.pageNum}
                                    </button>

                                    {/* Half Div vs Full Div Width Toggle */}
                                    <button
                                      type="button"
                                      onClick={() => handleToggleWidthMode(sec.id)}
                                      title={`Toggle Half/Full Div (Current: ${sec.styles?.widthMode === 'half' ? 'Half 50%' : 'Full 100%'})`}
                                      style={{
                                        background: sec.styles?.widthMode === 'half' ? 'rgba(79, 70, 229, 0.15)' : 'transparent',
                                        border: `1px solid ${sec.styles?.widthMode === 'half' ? accentColor : paperBorder}`,
                                        color: sec.styles?.widthMode === 'half' ? accentColor : paperSubtext,
                                        cursor: 'pointer',
                                        padding: '0.12rem 0.35rem',
                                        borderRadius: '3px',
                                        fontSize: '0.62rem',
                                        fontWeight: 700,
                                      }}
                                    >
                                      {sec.styles?.widthMode === 'half' ? '½ Half Div' : '100% Full'}
                                    </button>

                                    {/* Card Alignment Move Left/Right */}
                                    {sec.styles?.widthMode === 'half' && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const cur = sec.styles?.divAlignment || 'left';
                                          const next = cur === 'left' ? 'right' : cur === 'right' ? 'center' : 'left';
                                          handleUpdateSectionStyles(sec.id, { divAlignment: next });
                                        }}
                                        title="Move Card Left / Right / Center"
                                        style={{
                                          background: 'rgba(2, 132, 199, 0.1)',
                                          border: `1px solid ${accentColor}`,
                                          color: accentColor,
                                          cursor: 'pointer',
                                          padding: '0.12rem 0.35rem',
                                          borderRadius: '3px',
                                          fontSize: '0.62rem',
                                          fontWeight: 700,
                                        }}
                                      >
                                        {sec.styles?.divAlignment === 'right' ? '➡ Card Right' : sec.styles?.divAlignment === 'center' ? '↔ Center' : '⬅ Card Left'}
                                      </button>
                                    )}

                                    {/* Sub-Div Movement & Swap (for meta_grid) */}
                                    {sec.type === 'meta_grid' && (
                                      <button
                                        type="button"
                                        onClick={() => handleToggleDivArrangement(sec.id)}
                                        title="Rearrange Sub-Divs (Move Left/Right/Top/Bottom)"
                                        style={{
                                          background: 'rgba(2, 132, 199, 0.1)',
                                          border: `1px solid ${accentColor}`,
                                          color: accentColor,
                                          cursor: 'pointer',
                                          padding: '0.12rem 0.35rem',
                                          borderRadius: '3px',
                                          fontSize: '0.62rem',
                                          fontWeight: 700,
                                        }}
                                      >
                                        {sec.styles?.divArrangement === 'right_left'
                                          ? 'Client ⇄ Company'
                                          : sec.styles?.divArrangement === 'top_bottom'
                                          ? 'Top ↕ Bottom'
                                          : sec.styles?.divArrangement === 'bottom_top'
                                          ? 'Bottom ↕ Top'
                                          : 'Company ⇄ Client'}
                                      </button>
                                    )}

                                    {/* Align Toggle for totals_summary */}
                                    {sec.type === 'totals_summary' && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const cur = sec.styles?.divAlignment || 'right';
                                          const next = cur === 'right' ? 'left' : cur === 'left' ? 'center' : 'right';
                                          handleUpdateSectionStyles(sec.id, { divAlignment: next });
                                        }}
                                        title="Toggle Total Box Position (Left / Right / Full)"
                                        style={{
                                          background: 'transparent',
                                          border: `1px solid ${paperBorder}`,
                                          color: paperSubtext,
                                          cursor: 'pointer',
                                          padding: '0.12rem 0.35rem',
                                          borderRadius: '3px',
                                          fontSize: '0.62rem',
                                          fontWeight: 700,
                                        }}
                                      >
                                        {sec.styles?.divAlignment === 'left' ? 'Align Left' : sec.styles?.divAlignment === 'center' ? 'Full Width' : 'Align Right'}
                                      </button>
                                    )}

                                    {/* Move Section Up */}
                                    <button
                                      type="button"
                                      onClick={() => handleMoveUp(idx)}
                                      disabled={idx === 0}
                                      title="Move Section Up in Layout"
                                      style={{
                                        background: 'var(--bg-card)',
                                        border: `1px solid ${idx === 0 ? paperBorder : accentColor}`,
                                        color: idx === 0 ? paperSubtext : accentColor,
                                        cursor: idx === 0 ? 'default' : 'pointer',
                                        padding: '0.12rem 0.35rem',
                                        borderRadius: '3px',
                                        fontSize: '0.62rem',
                                        fontWeight: 700,
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '0.15rem',
                                      }}
                                    >
                                      <ChevronUp size={12} />
                                      <span>Up</span>
                                    </button>

                                    {/* Move Section Down */}
                                    <button
                                      type="button"
                                      onClick={() => handleMoveDown(idx)}
                                      disabled={idx === sections.length - 1}
                                      title="Move Section Down in Layout"
                                      style={{
                                        background: 'var(--bg-card)',
                                        border: `1px solid ${idx === sections.length - 1 ? paperBorder : accentColor}`,
                                        color: idx === sections.length - 1 ? paperSubtext : accentColor,
                                        cursor: idx === sections.length - 1 ? 'default' : 'pointer',
                                        padding: '0.12rem 0.35rem',
                                        borderRadius: '3px',
                                        fontSize: '0.62rem',
                                        fontWeight: 700,
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '0.15rem',
                                      }}
                                    >
                                      <ChevronDown size={12} />
                                      <span>Down</span>
                                    </button>

                                    <button type="button" onClick={() => handleToggleVisibility(sec.id)} title={sec.visible ? 'Hide Section' : 'Show Section'} style={{ background: 'transparent', border: 'none', color: sec.visible ? '#10b981' : paperSubtext, cursor: 'pointer', padding: '0.1rem' }}>{sec.visible ? <Eye size={12} /> : <X size={12} />}</button>
                                    <button type="button" onClick={() => handleDeleteSection(sec.id)} title="Delete Section" style={{ background: 'transparent', border: 'none', color: 'var(--danger)', cursor: 'pointer', padding: '0.1rem' }}><Trash2 size={12} /></button>
                                  </div>
                              </div>
                            )}

                    {/* ──────────────────────────────────────────────────────────────────
                        INDIVIDUAL SECTION RENDERING (ALL DETAILS FULLY EDITABLE)
                        ────────────────────────────────────────────────────────────────── */}
                    {sec.type === 'page_break' && (
                      <div style={{ margin: '0.5rem 0', borderTop: `2px dashed ${paperSubtext}`, padding: '0.3rem 0', textAlign: 'center', fontSize: '0.7rem', color: paperSubtext, fontWeight: 600 }}>
                        ── A4 Page Break ──
                      </div>
                    )}

                    {sec.type === 'company_header' && (
                      printLayoutType === 'without_header_footer' ? (
                        showInteractiveControls ? (
                          <div
                            style={{
                              padding: '0.45rem 0.65rem',
                              borderRadius: '4px',
                              background: isDarkPaper ? 'rgba(234, 88, 12, 0.08)' : '#fff7ed',
                              border: '1px dashed #ea580c',
                              color: '#ea580c',
                              fontSize: '0.7rem',
                              fontWeight: 600,
                              textAlign: 'center',
                              margin: '0.2rem 0',
                            }}
                          >
                            Digital Company Header is hidden because <strong>Without Header & Footer (Pre-Printed Letterhead)</strong> is active.
                          </div>
                        ) : null
                      ) : (
                      <div>
                        {designPreset === 'modern_geometric' ? (
                          /* REF 1: ANGULAR GEOMETRIC ACCENT BANNER (FULLY EDITABLE) */
                          <div style={{ width: '100%', position: 'relative' }}>
                            <div
                              style={{
                                minHeight: '95px',
                                background: accentColor,
                                clipPath: 'polygon(0 0, 100% 0, 100% 75%, 45% 100%, 0 75%)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                padding: '15px 30px 25px 30px',
                                color: '#ffffff',
                              }}
                            >
                              <div style={{ maxWidth: '60%' }}>
                                <div style={{ fontSize: '1.15rem', fontWeight: 900, letterSpacing: '0.5px', textTransform: 'uppercase' }}>
                                  {branding.companyName || 'YOUR COMPANY NAME'}
                                </div>
                                <div style={{ fontSize: '0.74rem', opacity: 0.9, marginTop: '0.15rem' }}>
                                  {branding.taglineOrTrade || 'Turnkey Contracting & Engineering Solutions'}
                                </div>
                              </div>
                              <div style={{ textAlign: 'right' }}>
                                <div style={{ fontSize: '1.5rem', fontWeight: 900, letterSpacing: '1px' }}>
                                  {meta.documentTitle || 'QUOTATION'}
                                </div>
                                <div style={{ fontSize: '0.7rem', opacity: 0.85 }}>
                                  {meta.documentSubtitle || 'OFFICIAL PROPOSAL'}
                                </div>
                              </div>
                            </div>
                          </div>
                        ) : designPreset === 'curved_wave' ? (
                          /* REF 2: CURVED ORGANIC WAVE HEADER (HIGH RESOLUTION, POLISHED ALIGNMENT) */
                          <div style={{ width: '100%', position: 'relative', overflow: 'hidden', borderRadius: '4px', minHeight: '105px' }}>
                            <svg viewBox="0 0 600 110" preserveAspectRatio="none" style={{ width: '100%', height: '105px', display: 'block' }}>
                              <defs>
                                <linearGradient id="waveHeaderGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                                  <stop offset="0%" stopColor={accentColor} stopOpacity={1} />
                                  <stop offset="100%" stopColor={accentColor} stopOpacity={0.9} />
                                </linearGradient>
                              </defs>
                              {/* Dark background contrast wave */}
                              <path d="M0,0 L600,0 L600,78 C480,106 350,78 220,98 C130,110 50,92 0,105 Z" fill="#0f172a" opacity="0.8" />
                              {/* Main vibrant accent wave */}
                              <path d="M0,0 L600,0 L600,68 C460,98 320,68 180,88 C100,100 40,82 0,94 Z" fill="url(#waveHeaderGradient)" />
                              {/* Decorative top sheen */}
                              <path d="M0,0 L320,0 C220,38 100,42 0,28 Z" fill="#ffffff" opacity="0.12" />
                            </svg>
                            <div style={{ position: 'absolute', top: '16px', left: '28px', right: '28px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', color: '#ffffff', zIndex: 2 }}>
                              <div style={{ maxWidth: '65%' }}>
                                <div style={{ fontSize: '1.25rem', fontWeight: 800, letterSpacing: '-0.01em', lineHeight: 1.25, textShadow: '0 1px 3px rgba(0,0,0,0.35)' }}>
                                  {branding.companyName || 'YOUR COMPANY NAME'}
                                </div>
                                <div style={{ fontSize: '0.76rem', opacity: 0.95, marginTop: '4px', lineHeight: 1.3, textShadow: '0 1px 2px rgba(0,0,0,0.25)' }}>
                                  {branding.taglineOrTrade || 'Turnkey Engineering & Contracting Solutions'}
                                </div>
                              </div>
                              <div style={{ textAlign: 'right', flexShrink: 0 }}>
                                <div style={{ fontSize: '1.5rem', fontWeight: 900, letterSpacing: '1px', textShadow: '0 1px 3px rgba(0,0,0,0.35)' }}>
                                  {meta.documentTitle || 'QUOTATION'}
                                </div>
                                <div style={{ fontSize: '0.72rem', opacity: 0.9, letterSpacing: '0.5px', marginTop: '2px', textShadow: '0 1px 2px rgba(0,0,0,0.2)' }}>
                                  {meta.documentSubtitle || 'OFFICIAL PROPOSAL'}
                                </div>
                              </div>
                            </div>
                          </div>
                        ) : designPreset === 'card_split' ? (
                          /* REF 3: DUAL CARD SPLIT HEADER (FULLY EDITABLE) */
                          <div style={{ borderBottom: `2px solid ${accentColor}`, paddingBottom: '0.75rem', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                            <div>
                              <div style={{ display: 'inline-block', padding: '0.25rem 0.65rem', background: '#0f172a', color: '#ffffff', fontWeight: 900, borderRadius: '4px', fontSize: '1rem', letterSpacing: '1px', marginBottom: '0.25rem' }}>
                                {branding.logoText || 'BRAND'}
                              </div>
                              <div style={{ fontWeight: 800, fontSize: '0.88rem', color: paperText }}>{branding.companyName}</div>
                              <div style={{ fontSize: '0.74rem', color: paperSubtext }}>{branding.address}</div>
                              <div style={{ fontSize: '0.7rem', color: paperSubtext }}>{branding.taxNumber} {branding.panNumber ? `• ${branding.panNumber}` : ''}</div>
                            </div>
                            <div style={{ textAlign: 'right' }}>
                              <h1 style={{ fontSize: '1.5rem', fontWeight: 900, margin: 0, color: accentColor }}>{meta.documentTitle || 'Quotation'}</h1>
                              <div style={{ fontSize: '0.74rem', color: paperText, marginTop: '0.2rem' }}>
                                <strong>Quotation #:</strong> {meta.quotationNo}
                              </div>
                              <div style={{ fontSize: '0.74rem', color: paperText }}>
                                <strong>Date:</strong> {meta.quotationDate}
                              </div>
                            </div>
                          </div>
                        ) : (
                          /* REF 4: CLASSIC CLEAN (FULLY EDITABLE) */
                          <div style={{ borderBottom: `3px solid ${accentColor}`, paddingBottom: '0.75rem', display: 'flex', justifyContent: 'space-between' }}>
                            <div>
                              <h2 style={{ fontSize: '1.15rem', fontWeight: 800, margin: 0, color: paperText }}>
                                {branding.companyName}
                              </h2>
                              <div style={{ fontSize: '0.74rem', color: paperSubtext }}>{branding.taglineOrTrade}</div>
                              <div style={{ fontSize: '0.7rem', color: paperSubtext }}>{branding.address}</div>
                            </div>
                            <div style={{ textAlign: 'right' }}>
                              <h1 style={{ fontSize: '1.35rem', fontWeight: 900, margin: 0, color: accentColor }}>{meta.documentTitle}</h1>
                              <div style={{ fontSize: '0.74rem', color: paperSubtext }}>Ref: {meta.quotationNo}</div>
                            </div>
                          </div>
                        )}
                      </div>
                      )
                    )}

                    {sec.type === 'meta_grid' && (() => {
                      const arrangement = sec.styles?.divArrangement || (designPreset === 'card_split' ? 'left_right' : 'left_right');
                      const cardStyle = sec.styles?.cardStyle || (designPreset === 'card_split' ? 'bordered' : designPreset === 'curved_wave' ? 'flat' : 'flat');
                      const isStacked = arrangement === 'top_bottom' || arrangement === 'bottom_top';
                      
                      let gridCols = '1fr 1fr';
                      if (sec.styles?.widthMode === 'split_60_40') gridCols = '6fr 4fr';
                      else if (sec.styles?.widthMode === 'split_40_60') gridCols = '4fr 6fr';

                      const yourBox = (
                        <div
                          style={{
                            padding: cardStyle !== 'flat' ? '0.75rem' : '0.2rem 0',
                            background: cardStyle === 'shaded' ? paperCardBg : 'transparent',
                            border: cardStyle !== 'flat' ? `1px solid ${paperCardBorder}` : 'none',
                            borderRadius: '6px',
                            flex: 1,
                          }}
                        >
                          <div style={{ fontSize: '0.8rem', fontWeight: 800, color: accentColor, marginBottom: '0.2rem' }}>
                            {sec.styles?.yourDetailsTitle || (designPreset === 'card_split' ? 'Quotation by' : 'Your Details')}
                          </div>
                          {sec.styles?.showFromToPrefix !== false && (
                            <div style={{ fontSize: '0.7rem', color: paperSubtext, marginBottom: '0.1rem' }}>From:</div>
                          )}
                          <div style={{ fontSize: '0.84rem', fontWeight: 700, color: paperText }}>{branding.companyName}</div>
                          <div style={{ fontSize: '0.74rem', color: paperText, marginTop: '0.1rem' }}>{branding.address}</div>
                          {sec.styles?.showContactInfo !== false && (
                            <div style={{ fontSize: '0.72rem', color: paperSubtext, marginTop: '0.15rem' }}>
                              {branding.email} {branding.phone ? `• ${branding.phone}` : ''}
                            </div>
                          )}
                          {sec.styles?.showTaxNumber !== false && branding.taxNumber && (
                            <div style={{ fontSize: '0.7rem', color: paperSubtext, marginTop: '0.15rem' }}>
                              {branding.taxNumber} {branding.panNumber ? `• ${branding.panNumber}` : ''}
                            </div>
                          )}
                          {sec.styles?.showQuoteMetaInline !== false && meta.quotationNo && (
                            <div style={{ marginTop: '0.35rem', fontSize: '0.76rem', paddingTop: '0.2rem', borderTop: `1px dashed ${paperBorder}` }}>
                              <strong style={{ color: accentColor }}>Quotation No:</strong> {meta.quotationNo}
                            </div>
                          )}
                        </div>
                      );

                      const clientBox = (
                        <div
                          style={{
                            padding: cardStyle !== 'flat' ? '0.75rem' : '0.2rem 0',
                            background: cardStyle === 'shaded' ? paperCardBg : 'transparent',
                            border: cardStyle !== 'flat' ? `1px solid ${paperCardBorder}` : 'none',
                            borderRadius: '6px',
                            flex: 1,
                          }}
                        >
                          <div style={{ fontSize: '0.8rem', fontWeight: 800, color: accentColor, marginBottom: '0.2rem' }}>
                            {sec.styles?.clientDetailsTitle || (designPreset === 'card_split' ? 'Quotation to' : "Client's Details")}
                          </div>
                          {sec.styles?.showFromToPrefix !== false && (
                            <div style={{ fontSize: '0.7rem', color: paperSubtext, marginBottom: '0.1rem' }}>To:</div>
                          )}
                          <div style={{ fontSize: '0.84rem', fontWeight: 700, color: paperText }}>{meta.clientName}</div>
                          <div style={{ fontSize: '0.74rem', color: paperText, marginTop: '0.1rem' }}>{meta.clientAddress}</div>
                          {sec.styles?.showTaxNumber !== false && meta.clientTaxNumber && (
                            <div style={{ fontSize: '0.72rem', color: paperSubtext, marginTop: '0.15rem' }}>
                              {meta.clientTaxNumber}
                            </div>
                          )}
                          {sec.styles?.showQuoteMetaInline !== false && meta.quotationDate && (
                            <div style={{ marginTop: '0.35rem', fontSize: '0.76rem', paddingTop: '0.2rem', borderTop: `1px dashed ${paperBorder}` }}>
                              <strong style={{ color: accentColor }}>Quotation Date:</strong> {meta.quotationDate}
                            </div>
                          )}
                        </div>
                      );

                      return (
                        <div style={{ width: sec.styles?.widthMode === 'half' ? '50%' : '100%' }}>
                          {isStacked ? (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', width: '100%' }}>
                              {arrangement === 'bottom_top' ? (
                                <>
                                  {clientBox}
                                  {yourBox}
                                </>
                              ) : (
                                <>
                                  {yourBox}
                                  {clientBox}
                                </>
                              )}
                            </div>
                          ) : (
                            <div style={{ display: 'grid', gridTemplateColumns: gridCols, gap: '1.25rem', width: '100%' }}>
                              {arrangement === 'right_left' ? (
                                <>
                                  {clientBox}
                                  {yourBox}
                                </>
                              ) : (
                                <>
                                  {yourBox}
                                  {clientBox}
                                </>
                              )}
                            </div>
                          )}

                          {designPreset === 'curved_wave' && (
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.6rem', marginTop: '0.75rem' }}>
                              <div style={{ background: paperCardBg, border: `1px solid ${paperCardBorder}`, padding: '0.5rem 0.65rem', borderRadius: '4px', textAlign: 'center' }}>
                                <div style={{ fontSize: '0.66rem', color: accentColor, fontWeight: 700 }}>QUOTATION NO</div>
                                <div style={{ fontSize: '0.85rem', fontWeight: 800, color: paperText }}>#{meta.quotationNo}</div>
                              </div>
                              <div style={{ background: paperCardBg, border: `1px solid ${paperCardBorder}`, padding: '0.5rem 0.65rem', borderRadius: '4px', textAlign: 'center' }}>
                                <div style={{ fontSize: '0.66rem', color: accentColor, fontWeight: 700 }}>VALID UNTIL</div>
                                <div style={{ fontSize: '0.85rem', fontWeight: 800, color: paperText }}>{meta.validUntil}</div>
                              </div>
                              <div style={{ background: paperCardBg, border: `1px solid ${paperCardBorder}`, padding: '0.5rem 0.65rem', borderRadius: '4px', textAlign: 'center' }}>
                                <div style={{ fontSize: '0.66rem', color: accentColor, fontWeight: 700 }}>TOTAL AMOUNT</div>
                                <div style={{ fontSize: '0.85rem', fontWeight: 800, color: accentColor }}>{meta.currencySymbol}1,345,200</div>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {sec.type === 'custom_text' && (
                      <div style={{ fontSize: '0.78rem', color: paperText, lineHeight: 1.5, textAlign: sec.alignment || 'left' }}>
                        {sec.content || 'We are pleased to submit our commercial proposal for the turnkey engineering works outlined below.'}
                      </div>
                    )}

                    {sec.type === 'discipline_items' && (
                      <div style={{ width: '100%' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.45rem', flexWrap: 'wrap', gap: '0.4rem' }}>
                          <div style={{ fontSize: '0.84rem', fontWeight: 800, color: paperText }}>
                            {sec.title || 'Turnkey Disciplines & Scope Breakdown'}
                          </div>
                          {canvasViewMode === 'visual_drag' && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                              <select
                                value={selectedMasterId}
                                onChange={(e) => setSelectedMasterId(e.target.value)}
                                style={{
                                  padding: '0.2rem 0.45rem',
                                  borderRadius: '4px',
                                  border: `1px solid ${paperBorder}`,
                                  background: isDarkPaper ? 'rgba(255,255,255,0.06)' : '#ffffff',
                                  color: paperText,
                                  fontSize: '0.7rem',
                                  maxWidth: '190px',
                                }}
                              >
                                <option value="">-- Discipline Master --</option>
                                {disciplineMasterList.map((m) => (
                                  <option key={m.discipline_id} value={String(m.discipline_id)}>
                                    {m.discipline_code ? `[${m.discipline_code}] ` : ''}{m.discipline_name}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                onClick={() => handleAddFromMaster()}
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '0.2rem',
                                  padding: '0.2rem 0.5rem',
                                  borderRadius: '4px',
                                  background: accentColor,
                                  border: 'none',
                                  color: '#ffffff',
                                  fontSize: '0.68rem',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                }}
                              >
                                <Plus size={11} />
                                <span>+ Add from Master</span>
                              </button>
                              <button
                                type="button"
                                onClick={handleAddCustomDiscipline}
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '0.2rem',
                                  padding: '0.2rem 0.5rem',
                                  borderRadius: '4px',
                                  background: isDarkPaper ? 'rgba(255,255,255,0.08)' : '#f1f5f9',
                                  border: `1px solid ${paperBorder}`,
                                  color: paperText,
                                  fontSize: '0.68rem',
                                  fontWeight: 600,
                                  cursor: 'pointer',
                                }}
                              >
                                <Plus size={11} />
                                <span>+ Custom Item</span>
                              </button>
                            </div>
                          )}
                        </div>

                        <div style={{ width: '100%', overflowX: 'auto' }}>
                          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.74rem' }}>
                            <thead>
                              <tr style={{ background: accentColor, color: '#ffffff' }}>
                                <th style={{ padding: '0.45rem', textAlign: 'left', width: '28px' }}>#</th>
                                <th style={{ padding: '0.45rem', textAlign: 'left', minWidth: '140px' }}>Discipline & Trade</th>
                                <th style={{ padding: '0.45rem', textAlign: 'left', minWidth: '200px' }}>Scope & Work Description</th>
                                <th style={{ padding: '0.45rem', textAlign: 'right', width: '55px' }}>Qty</th>
                                <th style={{ padding: '0.45rem', textAlign: 'center', width: '55px' }}>Unit</th>
                                <th style={{ padding: '0.45rem', textAlign: 'right', width: '85px' }}>Rate</th>
                                <th style={{ padding: '0.45rem', textAlign: 'right', width: '100px' }}>Amount ({meta.currencySymbol})</th>
                                {canvasViewMode === 'visual_drag' && (
                                  <th style={{ padding: '0.45rem', textAlign: 'center', width: '70px' }}>Actions</th>
                                )}
                              </tr>
                            </thead>
                            <tbody>
                              {disciplineItems.map((item, dIdx) => {
                                const isAlt = dIdx % 2 === 1;
                                const isVisual = canvasViewMode === 'visual_drag';

                                return (
                                  <tr
                                    key={item.id}
                                    style={{
                                      borderBottom: `1px solid ${paperBorder}`,
                                      background: isAlt ? paperRowAlt : 'transparent',
                                      opacity: item.is_included === false ? 0.45 : 1,
                                    }}
                                  >
                                    <td style={{ padding: '0.4rem', verticalAlign: 'middle', color: paperSubtext, fontWeight: 700 }}>
                                      {dIdx + 1}
                                    </td>

                                    {/* Discipline Name */}
                                    <td style={{ padding: '0.4rem', verticalAlign: 'top' }}>
                                      {isVisual ? (
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                                          <input
                                            type="text"
                                            value={item.discipline_name}
                                            onChange={(e) => handleUpdateDisciplineItem(item.id, 'discipline_name', e.target.value)}
                                            placeholder="e.g. Architectural Design"
                                            style={{
                                              width: '100%',
                                              padding: '0.2rem 0.35rem',
                                              borderRadius: '3px',
                                              border: `1px solid ${paperBorder}`,
                                              background: isDarkPaper ? 'rgba(255,255,255,0.05)' : '#ffffff',
                                              color: paperText,
                                              fontWeight: 700,
                                              fontSize: '0.74rem',
                                            }}
                                          />
                                          <select
                                            value={item.discipline_id ? String(item.discipline_id) : ''}
                                            onChange={(e) => {
                                              const selectedId = e.target.value;
                                              if (selectedId) {
                                                const found = disciplineMasterList.find((m) => String(m.discipline_id) === selectedId);
                                                if (found) {
                                                  handleUpdateDisciplineItem(item.id, 'discipline_name', found.discipline_name);
                                                  handleUpdateDisciplineItem(item.id, 'discipline_id', found.discipline_id);
                                                  handleUpdateDisciplineItem(item.id, 'discipline_code', found.discipline_code || '');
                                                }
                                              }
                                            }}
                                            style={{
                                              width: '100%',
                                              padding: '0.15rem 0.25rem',
                                              borderRadius: '3px',
                                              border: `1px dashed ${paperBorder}`,
                                              background: 'transparent',
                                              color: paperSubtext,
                                              fontSize: '0.64rem',
                                            }}
                                          >
                                            <option value="">Link to Master Discipline ▾</option>
                                            {disciplineMasterList.map((m) => (
                                              <option key={m.discipline_id} value={String(m.discipline_id)}>
                                                {m.discipline_name}
                                              </option>
                                            ))}
                                          </select>
                                        </div>
                                      ) : (
                                        <strong style={{ color: paperText, display: 'block' }}>{item.discipline_name}</strong>
                                      )}
                                    </td>

                                    {/* Scope Title & Description */}
                                    <td style={{ padding: '0.4rem', verticalAlign: 'top' }}>
                                      {isVisual ? (
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                                          <input
                                            type="text"
                                            value={item.item_name}
                                            onChange={(e) => handleUpdateDisciplineItem(item.id, 'item_name', e.target.value)}
                                            placeholder="Scope / Deliverable Title"
                                            style={{
                                              width: '100%',
                                              padding: '0.18rem 0.35rem',
                                              borderRadius: '3px',
                                              border: `1px solid ${paperBorder}`,
                                              background: isDarkPaper ? 'rgba(255,255,255,0.05)' : '#ffffff',
                                              color: paperText,
                                              fontSize: '0.72rem',
                                              fontWeight: 600,
                                            }}
                                          />
                                          <input
                                            type="text"
                                            value={item.description}
                                            onChange={(e) => handleUpdateDisciplineItem(item.id, 'description', e.target.value)}
                                            placeholder="Scope specifications & turnkey deliverables"
                                            style={{
                                              width: '100%',
                                              padding: '0.15rem 0.35rem',
                                              borderRadius: '3px',
                                              border: `1px dashed ${paperBorder}`,
                                              background: 'transparent',
                                              color: paperSubtext,
                                              fontSize: '0.67rem',
                                            }}
                                          />
                                        </div>
                                      ) : (
                                        <div>
                                          <strong style={{ color: paperText, display: 'block', fontSize: '0.74rem' }}>{item.item_name}</strong>
                                          {item.description && (
                                            <span style={{ fontSize: '0.68rem', color: paperSubtext }}>{item.description}</span>
                                          )}
                                        </div>
                                      )}
                                    </td>

                                    {/* Quantity */}
                                    <td style={{ padding: '0.4rem', verticalAlign: 'top', textAlign: 'right' }}>
                                      {isVisual ? (
                                        <input
                                          type="number"
                                          min={0}
                                          step="any"
                                          value={item.quantity}
                                          onChange={(e) => handleUpdateDisciplineItem(item.id, 'quantity', parseFloat(e.target.value) || 0)}
                                          style={{
                                            width: '50px',
                                            textAlign: 'right',
                                            padding: '0.2rem 0.25rem',
                                            borderRadius: '3px',
                                            border: `1px solid ${paperBorder}`,
                                            background: isDarkPaper ? 'rgba(255,255,255,0.05)' : '#ffffff',
                                            color: paperText,
                                            fontSize: '0.72rem',
                                            fontWeight: 600,
                                          }}
                                        />
                                      ) : (
                                        <span>{Number(item.quantity).toFixed(2)}</span>
                                      )}
                                    </td>

                                    {/* Unit */}
                                    <td style={{ padding: '0.4rem', verticalAlign: 'top', textAlign: 'center' }}>
                                      {isVisual ? (
                                        <input
                                          type="text"
                                          value={item.unit}
                                          onChange={(e) => handleUpdateDisciplineItem(item.id, 'unit', e.target.value)}
                                          style={{
                                            width: '45px',
                                            textAlign: 'center',
                                            padding: '0.2rem 0.2rem',
                                            borderRadius: '3px',
                                            border: `1px solid ${paperBorder}`,
                                            background: isDarkPaper ? 'rgba(255,255,255,0.05)' : '#ffffff',
                                            color: paperText,
                                            fontSize: '0.7rem',
                                          }}
                                        />
                                      ) : (
                                        <span>{item.unit || 'Nos'}</span>
                                      )}
                                    </td>

                                    {/* Rate */}
                                    <td style={{ padding: '0.4rem', verticalAlign: 'top', textAlign: 'right' }}>
                                      {isVisual ? (
                                        <input
                                          type="number"
                                          min={0}
                                          step="any"
                                          value={item.rate}
                                          onChange={(e) => handleUpdateDisciplineItem(item.id, 'rate', parseFloat(e.target.value) || 0)}
                                          style={{
                                            width: '75px',
                                            textAlign: 'right',
                                            padding: '0.2rem 0.25rem',
                                            borderRadius: '3px',
                                            border: `1px solid ${paperBorder}`,
                                            background: isDarkPaper ? 'rgba(255,255,255,0.05)' : '#ffffff',
                                            color: paperText,
                                            fontSize: '0.72rem',
                                            fontWeight: 600,
                                          }}
                                        />
                                      ) : (
                                        <span>{Number(item.rate).toFixed(2)}</span>
                                      )}
                                    </td>

                                    {/* Amount */}
                                    <td style={{ padding: '0.4rem', verticalAlign: 'top', textAlign: 'right', fontWeight: 700, color: paperText }}>
                                      {meta.currencySymbol}{Number(item.amount || item.quantity * item.rate).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    </td>

                                    {/* Actions */}
                                    {isVisual && (
                                      <td style={{ padding: '0.4rem', verticalAlign: 'middle', textAlign: 'center' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.15rem' }}>
                                          <button
                                            type="button"
                                            onClick={() => handleAddScopeUnderDiscipline(item.discipline_name, item.discipline_id)}
                                            title={`Add another scope item under ${item.discipline_name}`}
                                            style={{ background: 'transparent', border: 'none', color: accentColor, cursor: 'pointer', padding: '0.1rem' }}
                                          >
                                            <Plus size={12} />
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => handleMoveDisciplineItem(dIdx, 'up')}
                                            disabled={dIdx === 0}
                                            title="Move Item Up"
                                            style={{ background: 'transparent', border: 'none', color: dIdx === 0 ? paperSubtext : accentColor, cursor: dIdx === 0 ? 'default' : 'pointer', padding: '0.1rem' }}
                                          >
                                            <ChevronUp size={12} />
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => handleMoveDisciplineItem(dIdx, 'down')}
                                            disabled={dIdx === disciplineItems.length - 1}
                                            title="Move Item Down"
                                            style={{ background: 'transparent', border: 'none', color: dIdx === disciplineItems.length - 1 ? paperSubtext : accentColor, cursor: dIdx === disciplineItems.length - 1 ? 'default' : 'pointer', padding: '0.1rem' }}
                                          >
                                            <ChevronDown size={12} />
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => handleDeleteDisciplineItem(item.id)}
                                            title="Delete Item"
                                            style={{ background: 'transparent', border: 'none', color: 'var(--danger)', cursor: 'pointer', padding: '0.1rem' }}
                                          >
                                            <Trash2 size={12} />
                                          </button>
                                        </div>
                                      </td>
                                    )}
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>

                        {canvasViewMode === 'visual_drag' && (
                          <div style={{ marginTop: '0.45rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.4rem' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                              <button
                                type="button"
                                onClick={() => handleAddFromMaster()}
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '0.35rem',
                                  padding: '0.3rem 0.75rem',
                                  borderRadius: '4px',
                                  background: accentColor,
                                  border: 'none',
                                  color: '#ffffff',
                                  fontSize: '0.72rem',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                }}
                              >
                                <Plus size={13} />
                                <span>{isLabourMode ? '+ Add from Labour Master' : '+ Add from Discipline Master'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={handleAddCustomDiscipline}
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '0.35rem',
                                  padding: '0.3rem 0.65rem',
                                  borderRadius: '4px',
                                  background: isDarkPaper ? 'rgba(255,255,255,0.06)' : '#f1f5f9',
                                  border: `1px solid ${paperBorder}`,
                                  color: paperText,
                                  fontSize: '0.72rem',
                                  fontWeight: 600,
                                  cursor: 'pointer',
                                }}
                              >
                                <span>+ Custom Row</span>
                              </button>
                            </div>
                            <span style={{ fontSize: '0.68rem', color: paperSubtext }}>
                              {disciplineItems.length} {isLabourMode ? 'Labour' : 'Scope'} Item{disciplineItems.length !== 1 ? 's' : ''} • Fully Editable • Dynamic Master Linked
                            </span>
                          </div>
                        )}
                      </div>
                    )}

                    {sec.type === 'totals_summary' && (() => {
                      const align = sec.styles?.divAlignment || 'right';
                      const widthMode = sec.styles?.widthMode || 'half';
                      const showDisc = sec.styles?.showDiscount !== false;
                      const showTax = sec.styles?.showTaxBreakdown !== false;
                      const showWords = sec.styles?.showAmountInWords !== false;
                      const justify = align === 'left' ? 'flex-start' : align === 'center' ? 'center' : 'flex-end';
                      const boxWidth = widthMode === 'full' ? '100%' : '300px';

                      return (
                        <div style={{ display: 'flex', justifyContent: justify, marginTop: '0.35rem', width: '100%' }}>
                          <div style={{ width: boxWidth, maxWidth: '100%', fontSize: '0.76rem', display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', color: paperText }}>
                              <span>{isLabourMode ? 'Labour & Workforce Subtotal:' : 'Discipline Subtotal:'}</span>
                              <strong>{meta.currencySymbol}{subtotalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
                            </div>
                            {showDisc && (
                              <div style={{ display: 'flex', justifyContent: 'space-between', color: '#16a34a' }}>
                                <span>Discount (5%):</span>
                                <span>- {meta.currencySymbol}{discountAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                              </div>
                            )}
                            {showTax && (
                              <div style={{ display: 'flex', justifyContent: 'space-between', color: paperSubtext }}>
                                <span>GST / Tax (18%):</span>
                                <span>{meta.currencySymbol}{taxAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                              </div>
                            )}
                            <div
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                padding: '0.45rem 0.65rem',
                                background: accentColor,
                                color: '#ffffff',
                                borderRadius: '4px',
                                fontWeight: 900,
                                fontSize: '0.88rem',
                                marginTop: '0.15rem',
                              }}
                            >
                              <span>Grand Total:</span>
                              <span>{meta.currencySymbol}{grandTotalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                            </div>
                            {showWords && (
                              <div style={{ fontSize: '0.64rem', color: paperSubtext, fontStyle: 'italic', marginTop: '0.1rem', textAlign: align === 'left' ? 'left' : 'right' }}>
                                Total: {meta.currencySymbol}{grandTotalAmount.toLocaleString('en-IN')} Only
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })()}

                    {sec.type === 'payment_milestones' && (
                      <div>
                        <div style={{ fontSize: '0.8rem', fontWeight: 800, color: paperText, marginBottom: '0.3rem' }}>
                          {sec.title} ({totalSlabPercentage}%)
                        </div>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.72rem' }}>
                          <thead>
                            <tr style={{ background: isDarkPaper ? 'rgba(255,255,255,0.08)' : '#f1f5f9', color: paperText, borderBottom: `2px solid ${paperBorder}` }}>
                              <th style={{ padding: '0.35rem', textAlign: 'left', width: '25px' }}>#</th>
                              <th style={{ padding: '0.35rem', textAlign: 'left' }}>Milestone / Stage</th>
                              <th style={{ padding: '0.35rem', textAlign: 'right', width: '60px' }}>% Slabs</th>
                              <th style={{ padding: '0.35rem', textAlign: 'left' }}>Delivery Terms</th>
                            </tr>
                          </thead>
                          <tbody>
                            {paymentSlabs.map((slab, i) => (
                              <tr key={slab.id} style={{ borderBottom: `1px solid ${paperBorder}` }}>
                                <td style={{ padding: '0.35rem' }}>{i + 1}</td>
                                <td style={{ padding: '0.35rem', fontWeight: 700 }}>{slab.slab_name}</td>
                                <td style={{ padding: '0.35rem', textAlign: 'right', fontWeight: 700, color: accentColor }}>{slab.percentage}%</td>
                                <td style={{ padding: '0.35rem', color: paperSubtext }}>{slab.description}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {sec.type === 'terms_conditions' && (
                      <div>
                        <div style={{ fontSize: '0.8rem', fontWeight: 800, color: accentColor, marginBottom: '0.25rem' }}>
                          Terms & Conditions
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem', fontSize: '0.7rem', color: paperText, lineHeight: 1.4 }}>
                          {terms.map((t, i) => (
                            <div key={t.id}>
                              <strong>{i + 1}. {t.title}:</strong> {t.description}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {sec.type === 'bank_details' && (() => {
                      const bankAlign = sec.styles?.divAlignment || 'left';
                      const isHalf = sec.styles?.widthMode === 'half';
                      const bankWidth = isHalf ? '49%' : '100%';
                      const justify = bankAlign === 'right' ? 'flex-end' : bankAlign === 'center' ? 'center' : 'flex-start';
                      const cardStyle = sec.styles?.cardStyle || 'bordered';

                      return (
                        <div style={{ display: 'flex', justifyContent: justify, width: '100%' }}>
                          <div
                            style={{
                              background: cardStyle === 'shaded' ? (isDarkPaper ? 'rgba(255,255,255,0.06)' : '#f1f5f9') : (isDarkPaper ? 'rgba(255, 255, 255, 0.04)' : '#f8fafc'),
                              padding: '0.6rem 0.8rem',
                              borderRadius: '6px',
                              border: cardStyle === 'flat' ? 'none' : `1px solid ${paperBorder}`,
                              width: bankWidth,
                              maxWidth: '100%',
                              boxSizing: 'border-box',
                              fontSize: '0.72rem',
                            }}
                          >
                            <div style={{ fontWeight: 800, color: accentColor, marginBottom: '0.3rem', fontSize: '0.76rem' }}>
                              {sec.title || 'Bank Account Details'}
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '0.25rem', color: paperText }}>
                              <div><span style={{ color: paperSubtext }}>Bank:</span> <strong>{bankInfo.bankName}</strong></div>
                              <div><span style={{ color: paperSubtext }}>A/C Name:</span> <strong>{bankInfo.accountName}</strong></div>
                              <div><span style={{ color: paperSubtext }}>A/C No:</span> <strong>{bankInfo.accountNumber}</strong></div>
                              <div><span style={{ color: paperSubtext }}>IFSC/IBAN:</span> <strong>{bankInfo.ifscOrIban}</strong></div>
                            </div>
                          </div>
                        </div>
                      );
                    })()}

                    {sec.type === 'signatures' && (() => {
                      const isSwapped = sec.styles?.divArrangement === 'right_left';
                      const clientBlock = (
                        <div style={{ width: '190px', textAlign: 'center' }}>
                          <div style={{ borderBottom: `1px solid ${paperSubtext}`, height: '30px' }} />
                          <div style={{ fontSize: '0.72rem', fontWeight: 700, color: paperText, marginTop: '0.25rem' }}>{meta.clientSignatoryTitle || 'Client Acceptance Signature'}</div>
                        </div>
                      );
                      const companyBlock = (
                        <div style={{ width: '190px', textAlign: 'center' }}>
                          <div style={{ fontFamily: 'cursive', fontSize: '1.15rem', color: accentColor, height: '24px' }}>
                            {meta.signatoryName || 'Authorized Signatory'}
                          </div>
                          <div style={{ borderBottom: `1px solid ${paperSubtext}` }} />
                          <div style={{ fontSize: '0.72rem', fontWeight: 700, color: paperText, marginTop: '0.25rem' }}>{meta.signatoryTitle || 'Authorized Project Director'}</div>
                        </div>
                      );

                      return (
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', paddingTop: '1rem', marginTop: 'auto', gap: '1rem', flexWrap: 'wrap' }}>
                          {isSwapped ? companyBlock : clientBlock}
                          {isSwapped ? clientBlock : companyBlock}
                        </div>
                      );
                    })()}
                  </div>
                );
              })}

              {/* Multi-Page Bottom Footer */}
              {printLayoutType === 'without_header_footer' ? (
                reserveFooterSpace ? (
                  <div
                    style={{
                      marginTop: 'auto',
                      height: `${Math.max(38, footerSpaceMm * 3.78)}px`,
                      width: '100%',
                      border: '2px dashed #64748b',
                      background: isDarkPaper ? 'rgba(100, 116, 139, 0.08)' : 'rgba(100, 116, 139, 0.04)',
                      borderRadius: '4px',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      padding: '0.4rem 1rem',
                      boxSizing: 'border-box',
                      flexShrink: 0,
                      userSelect: 'none',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#64748b', fontWeight: 800, fontSize: '0.74rem', textTransform: 'uppercase' }}>
                      <Building2 size={13} />
                      <span>Reserved Pre-Printed Stationery Footer Space ({footerSpaceMm} mm)</span>
                    </div>
                    <div style={{ fontSize: '0.65rem', color: paperSubtext, marginTop: '0.15rem', textAlign: 'center' }}>
                      Physical stationery paper already contains company footer & legal note. Printable content stops above this line.
                    </div>
                  </div>
                ) : null
              ) : !isLastPage ? (
                <div
                  style={{
                    marginTop: 'auto',
                    borderTop: `1px solid ${paperBorder}`,
                    paddingTop: '0.45rem',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    fontSize: '0.68rem',
                    color: paperSubtext,
                  }}
                >
                  <span>{footerNote}</span>
                  <span style={{ fontWeight: 600 }}>Page {pageGroup.pageNum} of {paginatedSections.length}</span>
                </div>
              ) : (
                /* Final Page: Slogan / Banner Footer */
                designPreset === 'modern_geometric' ? (
                  <div style={{ marginTop: 'auto', background: accentColor, color: '#ffffff', padding: '0.65rem 30px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderRadius: '2px' }}>
                    <div style={{ fontSize: '0.76rem', fontWeight: 800, letterSpacing: '0.5px' }}>{footerNote.toUpperCase()}</div>
                    <div style={{ fontSize: '0.68rem', opacity: 0.9 }}>
                      {branding.email} • {branding.phone} • Page {pageGroup.pageNum} of {paginatedSections.length}
                    </div>
                  </div>
                ) : designPreset === 'curved_wave' ? (
                  <div style={{ marginTop: 'auto', position: 'relative' }}>
                    <svg viewBox="0 0 500 40" preserveAspectRatio="none" style={{ width: '100%', height: '40px', display: 'block' }}>
                      <path d="M0,20 Q150,0 300,20 Q400,35 500,10 L500,40 L0,40 Z" fill={accentColor} />
                    </svg>
                    <div style={{ background: accentColor, color: '#ffffff', padding: '0.25rem 30px 0.65rem 30px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.74rem', fontWeight: 700 }}>
                      <span>{footerNote}</span>
                      <span style={{ fontSize: '0.68rem', opacity: 0.9 }}>Page {pageGroup.pageNum} of {paginatedSections.length}</span>
                    </div>
                  </div>
                ) : (
                  <div style={{ borderTop: `1px solid ${paperBorder}`, paddingTop: '0.55rem', marginTop: 'auto', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.7rem', color: paperSubtext }}>
                    <span>{footerNote}</span>
                    <span style={{ fontWeight: 600 }}>Page {pageGroup.pageNum} of {paginatedSections.length}</span>
                  </div>
                )
              )}
            </div>
          </React.Fragment>
        );
      })}
    </div>
          )}
        </div>

        {/* 3. RIGHT PANEL: SECTION & BRANDING PROPERTIES INSPECTOR (TABS) */}
        <div
          style={{
            width: isRightPanelOpen ? '320px' : '0px',
            background: 'var(--bg-card)',
            borderLeft: isRightPanelOpen ? '1px solid var(--border-color)' : 'none',
            display: 'flex',
            flexDirection: 'column',
            minHeight: 0,
            height: '100%',
            overflowX: 'hidden',
            flexShrink: 0,
            transition: 'width 0.2s ease',
          }}
        >
          {/* Inspector Tabs Bar */}
          <div style={{ display: 'flex', borderBottom: '1px solid var(--border-color)', background: 'var(--bg-secondary)' }}>
            {[
              { id: 'letterhead', label: 'Print Layout', icon: Layout },
              { id: 'branding', label: 'Company', icon: Building2 },
              { id: 'meta', label: 'Quote Meta', icon: Calendar },
              { id: 'items', label: isLabourMode ? 'Labour' : isMaterialsMode ? 'Materials' : 'Discipline', icon: Layers },
              { id: 'format', label: 'Layout & Move', icon: Sliders },
              { id: 'slabs', label: 'Slabs & Terms', icon: DollarSign },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeInspectorTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveInspectorTab(tab.id as any)}
                  style={{
                    flex: 1,
                    padding: '0.55rem 0.25rem',
                    fontSize: '0.72rem',
                    fontWeight: isActive ? 700 : 500,
                    background: isActive ? 'var(--bg-card)' : 'transparent',
                    color: isActive ? accentColor : 'var(--text-secondary)',
                    border: 'none',
                    borderBottom: isActive ? `2px solid ${accentColor}` : '2px solid transparent',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: '0.2rem',
                  }}
                >
                  <Icon size={14} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Inspector Tab Content Area (Clean scrolling without freeze) */}
          <div style={{ flex: 1, overflowY: 'auto', padding: '0.85rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            {/* TAB: PRINT LAYOUT & LETTERHEAD SPACING */}
            {activeInspectorTab === 'letterhead' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                <div style={{ fontSize: '0.78rem', fontWeight: 800, color: accentColor, textTransform: 'uppercase' }}>
                  Print Layout & Letterhead Spacing
                </div>
                <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                  Configure whether this quotation template prints with digital branding or onto physical pre-printed company stationery paper.
                </div>

                {/* Print Layout Type Selection */}
                <div>
                  <label style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.35rem' }}>
                    Print Layout Type *
                  </label>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                    <div
                      onClick={() => setPrintLayoutType('with_header_footer')}
                      style={{
                        padding: '0.6rem 0.75rem',
                        borderRadius: '6px',
                        border: `1.5px solid ${printLayoutType === 'with_header_footer' ? accentColor : 'var(--border-color)'}`,
                        background: printLayoutType === 'with_header_footer' ? 'rgba(79, 70, 229, 0.08)' : 'var(--bg-secondary)',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: '0.5rem',
                      }}
                    >
                      <input
                        type="radio"
                        checked={printLayoutType === 'with_header_footer'}
                        onChange={() => setPrintLayoutType('with_header_footer')}
                        style={{ marginTop: '0.15rem' }}
                      />
                      <div>
                        <div style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                          With Header & Footer (Digital Complete)
                        </div>
                        <div style={{ fontSize: '0.66rem', color: 'var(--text-secondary)', marginTop: '0.1rem' }}>
                          Standard digital quotation with generated company banner, logo, contact info, and digital footer.
                        </div>
                      </div>
                    </div>

                    <div
                      onClick={() => setPrintLayoutType('without_header_footer')}
                      style={{
                        padding: '0.6rem 0.75rem',
                        borderRadius: '6px',
                        border: `1.5px solid ${printLayoutType === 'without_header_footer' ? '#ea580c' : 'var(--border-color)'}`,
                        background: printLayoutType === 'without_header_footer' ? 'rgba(234, 88, 12, 0.08)' : 'var(--bg-secondary)',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: '0.5rem',
                      }}
                    >
                      <input
                        type="radio"
                        checked={printLayoutType === 'without_header_footer'}
                        onChange={() => setPrintLayoutType('without_header_footer')}
                        style={{ marginTop: '0.15rem' }}
                      />
                      <div>
                        <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#ea580c' }}>
                          Without Header & Footer (Pre-Printed Letterhead)
                        </div>
                        <div style={{ fontSize: '0.66rem', color: 'var(--text-secondary)', marginTop: '0.1rem' }}>
                          Suppresses digital header/footer and reserves exact blank margin space for physical pre-printed stationery.
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* When without_header_footer is chosen, show spacing controls */}
                {printLayoutType === 'without_header_footer' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginTop: '0.25rem', padding: '0.65rem', background: 'var(--bg-secondary)', borderRadius: '6px', border: '1px solid var(--border-color)' }}>
                    <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                      <Sliders size={13} color="#ea580c" />
                      <span>Reserved Spacing Presets</span>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.35rem' }}>
                      <button
                        type="button"
                        onClick={() => handleSelectSpacingPreset('both')}
                        style={{
                          padding: '0.35rem 0.4rem',
                          borderRadius: '4px',
                          border: `1px solid ${spacingPreset === 'both' ? '#ea580c' : 'var(--border-color)'}`,
                          background: spacingPreset === 'both' ? '#ea580c' : 'var(--bg-card)',
                          color: spacingPreset === 'both' ? '#ffffff' : 'var(--text-secondary)',
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        Header + Footer
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSelectSpacingPreset('header_only')}
                        style={{
                          padding: '0.35rem 0.4rem',
                          borderRadius: '4px',
                          border: `1px solid ${spacingPreset === 'header_only' ? '#ea580c' : 'var(--border-color)'}`,
                          background: spacingPreset === 'header_only' ? '#ea580c' : 'var(--bg-card)',
                          color: spacingPreset === 'header_only' ? '#ffffff' : 'var(--text-secondary)',
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        Header Only
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSelectSpacingPreset('footer_only')}
                        style={{
                          padding: '0.35rem 0.4rem',
                          borderRadius: '4px',
                          border: `1px solid ${spacingPreset === 'footer_only' ? '#ea580c' : 'var(--border-color)'}`,
                          background: spacingPreset === 'footer_only' ? '#ea580c' : 'var(--bg-card)',
                          color: spacingPreset === 'footer_only' ? '#ffffff' : 'var(--text-secondary)',
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        Footer Only
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSelectSpacingPreset('none')}
                        style={{
                          padding: '0.35rem 0.4rem',
                          borderRadius: '4px',
                          border: `1px solid ${spacingPreset === 'none' ? '#ea580c' : 'var(--border-color)'}`,
                          background: spacingPreset === 'none' ? '#ea580c' : 'var(--bg-card)',
                          color: spacingPreset === 'none' ? '#ffffff' : 'var(--text-secondary)',
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        No Reserved Space
                      </button>
                    </div>

                    {/* Numeric Measurement Inputs in Millimetres (mm) */}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', marginTop: '0.2rem' }}>
                      <div>
                        <label style={{ fontSize: '0.7rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.15rem' }}>
                          Top Header Space
                        </label>
                        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                          <input
                            type="number"
                            min="0"
                            max="150"
                            step="1"
                            disabled={!reserveHeaderSpace}
                            value={headerSpaceMm}
                            onChange={(e) => setHeaderSpaceMm(Math.max(0, Number(e.target.value)))}
                            style={{
                              width: '100%',
                              padding: '0.35rem 1.8rem 0.35rem 0.5rem',
                              borderRadius: '4px',
                              border: '1px solid var(--input-border)',
                              background: reserveHeaderSpace ? 'var(--input-bg)' : 'var(--bg-secondary)',
                              color: reserveHeaderSpace ? 'var(--input-text)' : 'var(--text-muted)',
                              fontSize: '0.78rem',
                              fontWeight: 700,
                            }}
                          />
                          <span style={{ position: 'absolute', right: '0.45rem', fontSize: '0.65rem', color: 'var(--text-muted)', pointerEvents: 'none' }}>
                            mm
                          </span>
                        </div>
                      </div>

                      <div>
                        <label style={{ fontSize: '0.7rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.15rem' }}>
                          Bottom Footer Space
                        </label>
                        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                          <input
                            type="number"
                            min="0"
                            max="120"
                            step="1"
                            disabled={!reserveFooterSpace}
                            value={footerSpaceMm}
                            onChange={(e) => setFooterSpaceMm(Math.max(0, Number(e.target.value)))}
                            style={{
                              width: '100%',
                              padding: '0.35rem 1.8rem 0.35rem 0.5rem',
                              borderRadius: '4px',
                              border: '1px solid var(--input-border)',
                              background: reserveFooterSpace ? 'var(--input-bg)' : 'var(--bg-secondary)',
                              color: reserveFooterSpace ? 'var(--input-text)' : 'var(--text-muted)',
                              fontSize: '0.78rem',
                              fontWeight: 700,
                            }}
                          />
                          <span style={{ position: 'absolute', right: '0.45rem', fontSize: '0.65rem', color: 'var(--text-muted)', pointerEvents: 'none' }}>
                            mm
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Page Margins (Left & Right) */}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                      <div>
                        <label style={{ fontSize: '0.7rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.15rem' }}>
                          Left Margin
                        </label>
                        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                          <input
                            type="number"
                            min="5"
                            max="60"
                            step="1"
                            value={leftMarginMm}
                            onChange={(e) => setLeftMarginMm(Math.max(5, Number(e.target.value)))}
                            style={{
                              width: '100%',
                              padding: '0.35rem 1.8rem 0.35rem 0.5rem',
                              borderRadius: '4px',
                              border: '1px solid var(--input-border)',
                              background: 'var(--input-bg)',
                              color: 'var(--input-text)',
                              fontSize: '0.78rem',
                              fontWeight: 700,
                            }}
                          />
                          <span style={{ position: 'absolute', right: '0.45rem', fontSize: '0.65rem', color: 'var(--text-muted)', pointerEvents: 'none' }}>
                            mm
                          </span>
                        </div>
                      </div>

                      <div>
                        <label style={{ fontSize: '0.7rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.15rem' }}>
                          Right Margin
                        </label>
                        <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                          <input
                            type="number"
                            min="5"
                            max="60"
                            step="1"
                            value={rightMarginMm}
                            onChange={(e) => setRightMarginMm(Math.max(5, Number(e.target.value)))}
                            style={{
                              width: '100%',
                              padding: '0.35rem 1.8rem 0.35rem 0.5rem',
                              borderRadius: '4px',
                              border: '1px solid var(--input-border)',
                              background: 'var(--input-bg)',
                              color: 'var(--input-text)',
                              fontSize: '0.78rem',
                              fontWeight: 700,
                            }}
                          />
                          <span style={{ position: 'absolute', right: '0.45rem', fontSize: '0.65rem', color: 'var(--text-muted)', pointerEvents: 'none' }}>
                            mm
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Printable Area Calculator Summary */}
                    <div style={{ padding: '0.45rem 0.6rem', borderRadius: '4px', background: 'var(--bg-card)', border: '1px solid var(--border-color)', fontSize: '0.68rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                      <div style={{ fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.15rem' }}>
                        📐 A4 Printable Bounds:
                      </div>
                      <div>Available Height: <strong>{(297 - (reserveHeaderSpace ? headerSpaceMm : 0) - (reserveFooterSpace ? footerSpaceMm : 0)).toFixed(1)} mm</strong> (of 297mm)</div>
                      <div>Printable Width: <strong>{(210 - leftMarginMm - rightMarginMm).toFixed(1)} mm</strong> (of 210mm)</div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 1: EDITABLE COMPANY & BRANDING INFO */}
            {activeInspectorTab === 'branding' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <div style={{ fontSize: '0.76rem', fontWeight: 700, color: accentColor, textTransform: 'uppercase' }}>
                  Company Branding & Header
                </div>
                <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                  All values update immediately across headers, cards, and footers.
                </div>

                <div>
                  <label style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.2rem' }}>
                    Company Name *
                  </label>
                  <input
                    type="text"
                    value={branding.companyName}
                    onChange={(e) => setBranding({ ...branding, companyName: e.target.value })}
                    style={{ width: '100%', padding: '0.4rem 0.55rem', borderRadius: '6px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--input-text)', fontSize: '0.78rem' }}
                    placeholder="e.g. Acme Turnkey Ltd"
                  />
                </div>

                <div>
                  <label style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.2rem' }}>
                    Division / Trade / Tagline
                  </label>
                  <input
                    type="text"
                    value={branding.taglineOrTrade}
                    onChange={(e) => setBranding({ ...branding, taglineOrTrade: e.target.value })}
                    style={{ width: '100%', padding: '0.4rem 0.55rem', borderRadius: '6px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--input-text)', fontSize: '0.78rem' }}
                    placeholder="e.g. Electrical & Turnkey Engineering"
                  />
                </div>

                <div>
                  <label style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.2rem' }}>
                    Company Office Address
                  </label>
                  <textarea
                    rows={2}
                    value={branding.address}
                    onChange={(e) => setBranding({ ...branding, address: e.target.value })}
                    style={{ width: '100%', padding: '0.4rem 0.55rem', borderRadius: '6px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--input-text)', fontSize: '0.78rem' }}
                    placeholder="Office / facility address"
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                  <div>
                    <label style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.2rem' }}>
                      GSTIN / TRN
                    </label>
                    <input
                      type="text"
                      value={branding.taxNumber}
                      onChange={(e) => setBranding({ ...branding, taxNumber: e.target.value })}
                      style={{ width: '100%', padding: '0.4rem 0.55rem', borderRadius: '6px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--input-text)', fontSize: '0.78rem' }}
                      placeholder="e.g. 27AABCA..."
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.2rem' }}>
                      PAN / Reg No
                    </label>
                    <input
                      type="text"
                      value={branding.panNumber}
                      onChange={(e) => setBranding({ ...branding, panNumber: e.target.value })}
                      style={{ width: '100%', padding: '0.4rem 0.55rem', borderRadius: '6px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--input-text)', fontSize: '0.78rem' }}
                      placeholder="e.g. AABCA9999P"
                    />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                  <div>
                    <label style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.2rem' }}>
                      Official Email
                    </label>
                    <input
                      type="text"
                      value={branding.email}
                      onChange={(e) => setBranding({ ...branding, email: e.target.value })}
                      style={{ width: '100%', padding: '0.4rem 0.55rem', borderRadius: '6px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--input-text)', fontSize: '0.78rem' }}
                      placeholder="contact@company.com"
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.2rem' }}>
                      Phone / Mobile
                    </label>
                    <input
                      type="text"
                      value={branding.phone}
                      onChange={(e) => setBranding({ ...branding, phone: e.target.value })}
                      style={{ width: '100%', padding: '0.4rem 0.55rem', borderRadius: '6px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--input-text)', fontSize: '0.78rem' }}
                      placeholder="+91 ..."
                    />
                  </div>
                </div>

                <div>
                  <label style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.2rem' }}>
                    Logo Badge Text (Ref 3)
                  </label>
                  <input
                    type="text"
                    value={branding.logoText}
                    onChange={(e) => setBranding({ ...branding, logoText: e.target.value })}
                    style={{ width: '100%', padding: '0.4rem 0.55rem', borderRadius: '6px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--input-text)', fontSize: '0.78rem' }}
                    placeholder="e.g. AZURE"
                  />
                </div>
              </div>
            )}

            {/* TAB 2: EDITABLE QUOTATION & CLIENT META */}
            {activeInspectorTab === 'meta' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <div style={{ fontSize: '0.76rem', fontWeight: 700, color: accentColor, textTransform: 'uppercase' }}>
                  Quotation & Client Details
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                  <div>
                    <label style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.2rem' }}>
                      Document Title
                    </label>
                    <input
                      type="text"
                      value={meta.documentTitle}
                      onChange={(e) => setMeta({ ...meta, documentTitle: e.target.value })}
                      style={{ width: '100%', padding: '0.4rem 0.55rem', borderRadius: '6px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--input-text)', fontSize: '0.78rem' }}
                      placeholder="e.g. QUOTATION"
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.2rem' }}>
                      Subtitle
                    </label>
                    <input
                      type="text"
                      value={meta.documentSubtitle}
                      onChange={(e) => setMeta({ ...meta, documentSubtitle: e.target.value })}
                      style={{ width: '100%', padding: '0.4rem 0.55rem', borderRadius: '6px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--input-text)', fontSize: '0.78rem' }}
                      placeholder="e.g. COMMERCIAL PROPOSAL"
                    />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                  <div>
                    <label style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.2rem' }}>
                      Quotation Number
                    </label>
                    <input
                      type="text"
                      value={meta.quotationNo}
                      onChange={(e) => setMeta({ ...meta, quotationNo: e.target.value })}
                      style={{ width: '100%', padding: '0.4rem 0.55rem', borderRadius: '6px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--input-text)', fontSize: '0.78rem' }}
                      placeholder="QT-2026-0042"
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.2rem' }}>
                      Currency Symbol
                    </label>
                    <input
                      type="text"
                      value={meta.currencySymbol}
                      onChange={(e) => setMeta({ ...meta, currencySymbol: e.target.value })}
                      style={{ width: '100%', padding: '0.4rem 0.55rem', borderRadius: '6px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--input-text)', fontSize: '0.78rem' }}
                      placeholder="₹, AED, $"
                    />
                  </div>
                </div>

                <div>
                  <label style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.2rem' }}>
                    Sample Client Name
                  </label>
                  <input
                    type="text"
                    value={meta.clientName}
                    onChange={(e) => setMeta({ ...meta, clientName: e.target.value })}
                    style={{ width: '100%', padding: '0.4rem 0.55rem', borderRadius: '6px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--input-text)', fontSize: '0.78rem' }}
                    placeholder="e.g. Emaar Development LLC"
                  />
                </div>

                <div>
                  <label style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.2rem' }}>
                    Sample Client Address
                  </label>
                  <textarea
                    rows={2}
                    value={meta.clientAddress}
                    onChange={(e) => setMeta({ ...meta, clientAddress: e.target.value })}
                    style={{ width: '100%', padding: '0.4rem 0.55rem', borderRadius: '6px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--input-text)', fontSize: '0.78rem' }}
                    placeholder="Client project location"
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                  <div>
                    <label style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.2rem' }}>
                      Signatory Name
                    </label>
                    <input
                      type="text"
                      value={meta.signatoryName}
                      onChange={(e) => setMeta({ ...meta, signatoryName: e.target.value })}
                      style={{ width: '100%', padding: '0.4rem 0.55rem', borderRadius: '6px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--input-text)', fontSize: '0.78rem' }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.2rem' }}>
                      Signatory Title
                    </label>
                    <input
                      type="text"
                      value={meta.signatoryTitle}
                      onChange={(e) => setMeta({ ...meta, signatoryTitle: e.target.value })}
                      style={{ width: '100%', padding: '0.4rem 0.55rem', borderRadius: '6px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--input-text)', fontSize: '0.78rem' }}
                    />
                  </div>
                </div>

                <div>
                  <label style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.2rem' }}>
                    Footer Note / Slogan
                  </label>
                  <input
                    type="text"
                    value={footerNote}
                    onChange={(e) => setFooterNote(e.target.value)}
                    style={{ width: '100%', padding: '0.4rem 0.55rem', borderRadius: '6px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--input-text)', fontSize: '0.78rem' }}
                    placeholder="e.g. THANK YOU FOR YOUR BUSINESS!"
                  />
                </div>
              </div>
            )}

            {/* TAB: EDITABLE DISCIPLINE ITEMS (INTEGRATED WITH DISCIPLINE MASTER) */}
            {activeInspectorTab === 'items' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                <div>
                  <div style={{ fontSize: '0.78rem', fontWeight: 800, color: accentColor, textTransform: 'uppercase' }}>
                    {isLabourMode ? 'Labour & Contractor Scope Breakdown' : isMaterialsMode ? 'Materials Supply & Costing Breakdown' : 'Turnkey Disciplines & Scope Breakdown'}
                  </div>
                  <div style={{ fontSize: '0.66rem', color: 'var(--text-muted)' }}>
                    {isLabourMode
                      ? 'Integrated directly with Labour & Contractor Master. Configure hourly, daily, contractor, or project-basis costing.'
                      : isMaterialsMode
                        ? 'Integrated directly with Material Master. Configure material quantities, units, purchase/billing rates, and tax.'
                        : 'Integrated directly with Discipline Master. Edit scope, quantities, rates, and turnkey specifications.'}
                  </div>
                </div>

                {/* 1. MASTER INTEGRATION PICKER CARD */}
                <div
                  style={{
                    background: 'var(--bg-secondary)',
                    border: `1px solid ${accentColor}40`,
                    borderRadius: '8px',
                    padding: '0.75rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.5rem',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: '0.72rem', fontWeight: 800, color: accentColor, textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                      <Layers size={13} /> {isLabourMode ? 'Add from Labour / Contractor Master' : isMaterialsMode ? 'Add from Material Master' : 'Add from Discipline Master'}
                    </span>
                    <span style={{ fontSize: '0.64rem', color: 'var(--text-muted)' }}>
                      {isLabourMode ? `${labourMasterList.length} Labours Available` : isMaterialsMode ? `${materialMasterList.length} Materials Available` : `${disciplineMasterList.length} Masters Available`}
                    </span>
                  </div>

                  <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                    <select
                      value={selectedMasterId}
                      onChange={(e) => setSelectedMasterId(e.target.value)}
                      style={{
                        flex: 1,
                        minWidth: '150px',
                        padding: '0.35rem 0.5rem',
                        borderRadius: '4px',
                        border: '1px solid var(--input-border)',
                        background: 'var(--input-bg)',
                        color: 'var(--input-text)',
                        fontSize: '0.74rem',
                      }}
                    >
                      <option value="">
                        {isLabourMode ? '-- Choose Labour / Contractor from Master --' : isMaterialsMode ? '-- Choose Material from Master --' : '-- Choose Discipline from Master --'}
                      </option>
                      {isLabourMode
                        ? labourMasterList.map((l) => (
                            <option key={l.labour_id} value={String(l.labour_id)}>
                              {l.name} ({l.labour_type === 'contractor' ? 'Contractor' : 'Direct'} • {l.payment_type || 'Hourly'})
                            </option>
                          ))
                        : isMaterialsMode
                          ? materialMasterList.map((m) => (
                              <option key={m.material_id} value={String(m.material_id)}>
                                {m.material_code ? `[${m.material_code}] ` : ''}{m.material_name} ({m.unit || 'NOS'})
                              </option>
                            ))
                          : disciplineMasterList.map((m) => (
                              <option key={m.discipline_id} value={String(m.discipline_id)}>
                                {m.discipline_code ? `[${m.discipline_code}] ` : ''}{m.discipline_name}
                              </option>
                            ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => handleAddFromMaster()}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.25rem',
                        padding: '0.35rem 0.65rem',
                        borderRadius: '4px',
                        background: accentColor,
                        color: '#ffffff',
                        border: 'none',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      <Plus size={12} />
                      <span>+ Add</span>
                    </button>
                  </div>

                  {/* Quick-add chips */}
                  <div>
                    <div style={{ fontSize: '0.62rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                      {isLabourMode ? 'Quick Add Labours / Contractors:' : isMaterialsMode ? 'Quick Add Materials:' : 'Quick Add Disciplines:'}
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem' }}>
                      {isLabourMode
                        ? labourMasterList.slice(0, 8).map((l) => (
                            <button
                              key={l.labour_id}
                              type="button"
                              onClick={() => handleAddFromMaster(String(l.labour_id))}
                              title={`Click to add ${l.name}`}
                              style={{
                                padding: '0.15rem 0.45rem',
                                borderRadius: '999px',
                                background: 'var(--bg-card)',
                                border: '1px solid var(--border-color)',
                                color: 'var(--text-primary)',
                                fontSize: '0.64rem',
                                fontWeight: 600,
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '0.2rem',
                              }}
                            >
                              <Plus size={10} color={accentColor} />
                              <span>{l.name}</span>
                            </button>
                          ))
                        : isMaterialsMode
                          ? materialMasterList.slice(0, 8).map((m) => (
                              <button
                                key={m.material_id}
                                type="button"
                                onClick={() => handleAddFromMaster(String(m.material_id))}
                                title={`Click to add ${m.material_name}`}
                                style={{
                                  padding: '0.15rem 0.45rem',
                                  borderRadius: '999px',
                                  background: 'var(--bg-card)',
                                  border: '1px solid var(--border-color)',
                                  color: 'var(--text-primary)',
                                  fontSize: '0.64rem',
                                  fontWeight: 600,
                                  cursor: 'pointer',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '0.2rem',
                                }}
                              >
                                <Plus size={10} color={accentColor} />
                                <span>{m.material_name}</span>
                              </button>
                            ))
                          : disciplineMasterList.slice(0, 8).map((m) => (
                            <button
                              key={m.discipline_id}
                              type="button"
                              onClick={() => handleAddFromMaster(String(m.discipline_id))}
                              title={`Click to add ${m.discipline_name}`}
                              style={{
                                padding: '0.15rem 0.45rem',
                                borderRadius: '999px',
                                background: 'var(--bg-card)',
                                border: '1px solid var(--border-color)',
                                color: 'var(--text-primary)',
                                fontSize: '0.64rem',
                                fontWeight: 600,
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '0.2rem',
                              }}
                            >
                              <Plus size={10} color={accentColor} />
                              <span>{m.discipline_name.replace(' Works', '').replace(' Systems', '')}</span>
                            </button>
                          ))}
                      <button
                        type="button"
                        onClick={handleAddCustomDiscipline}
                        title="Add custom custom trade"
                        style={{
                          padding: '0.15rem 0.45rem',
                          borderRadius: '999px',
                          background: 'rgba(2, 132, 199, 0.1)',
                          border: `1px dashed ${accentColor}`,
                          color: accentColor,
                          fontSize: '0.64rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        + Custom
                      </button>
                    </div>
                  </div>
                </div>

                {/* Real-time Subtotal Summary Card */}
                <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '6px', padding: '0.6rem 0.75rem', fontSize: '0.74rem', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--text-muted)' }}>Discipline Subtotal:</span>
                    <strong style={{ color: 'var(--text-primary)' }}>{meta.currencySymbol}{subtotalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#16a34a' }}>
                    <span>Discount (5%):</span>
                    <span>- {meta.currencySymbol}{discountAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-muted)' }}>
                    <span>GST (18%):</span>
                    <span>{meta.currencySymbol}{taxAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--border-color)', paddingTop: '0.25rem', fontWeight: 800, color: accentColor }}>
                    <span>Grand Total:</span>
                    <span>{meta.currencySymbol}{grandTotalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                  </div>
                </div>

                {/* Selected Template Scope Line Items */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                    Configured Template Scope ({disciplineItems.length} Items)
                  </span>
                  <span style={{ fontSize: '0.64rem', color: 'var(--text-muted)' }}>
                    Saved with this template
                  </span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                  {disciplineItems.map((item, idx) => (
                    <div
                      key={item.id}
                      style={{
                        background: 'var(--bg-secondary)',
                        border: '1px solid var(--border-color)',
                        borderRadius: '6px',
                        padding: '0.65rem 0.75rem',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.45rem',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                          <span style={{ fontSize: '0.74rem', fontWeight: 800, color: accentColor }}>
                            #{idx + 1}
                          </span>
                          <span style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                            {item.discipline_name}
                          </span>
                          {item.discipline_code && (
                            <span style={{ fontSize: '0.62rem', padding: '0.1rem 0.35rem', borderRadius: '3px', background: 'var(--bg-card)', border: '1px solid var(--border-color)', color: 'var(--text-muted)' }}>
                              {item.discipline_code}
                            </span>
                          )}
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                          <button
                            type="button"
                            onClick={() => handleAddScopeUnderDiscipline(item.discipline_name, item.discipline_id)}
                            title={`Add another scope deliverable under ${item.discipline_name}`}
                            style={{
                              padding: '0.12rem 0.35rem',
                              borderRadius: '3px',
                              background: 'rgba(2, 132, 199, 0.1)',
                              border: `1px solid ${accentColor}`,
                              color: accentColor,
                              fontSize: '0.64rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            + Scope
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveDisciplineItem(idx, 'up')}
                            disabled={idx === 0}
                            title="Move Item Up"
                            style={{ background: 'transparent', border: 'none', color: idx === 0 ? 'var(--text-muted)' : 'var(--text-secondary)', cursor: idx === 0 ? 'default' : 'pointer' }}
                          >
                            <ChevronUp size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveDisciplineItem(idx, 'down')}
                            disabled={idx === disciplineItems.length - 1}
                            title="Move Item Down"
                            style={{ background: 'transparent', border: 'none', color: idx === disciplineItems.length - 1 ? 'var(--text-muted)' : 'var(--text-secondary)', cursor: idx === disciplineItems.length - 1 ? 'default' : 'pointer' }}
                          >
                            <ChevronDown size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteDisciplineItem(item.id)}
                            title="Delete Item"
                            style={{ background: 'transparent', border: 'none', color: 'var(--danger)', cursor: 'pointer' }}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>

                      {/* Discipline / Labour Name & Master Re-link */}
                      <div>
                        <label style={{ fontSize: '0.68rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.15rem' }}>
                          {isLabourMode ? 'Labour / Contractor Name (Select Master or Type Custom)' : 'Discipline Name (Select Master or Type Custom)'}
                        </label>
                        <div style={{ display: 'flex', gap: '0.35rem' }}>
                          <input
                            type="text"
                            value={item.discipline_name}
                            onChange={(e) => handleUpdateDisciplineItem(item.id, 'discipline_name', e.target.value)}
                            placeholder={isLabourMode ? 'e.g. Skilled Mason Crew' : 'e.g. Architectural Design'}
                            style={{ flex: 1, padding: '0.3rem 0.5rem', borderRadius: '4px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--input-text)', fontSize: '0.74rem', fontWeight: 700 }}
                          />
                          {isLabourMode ? (
                            <select
                              value={item.labour_id ? String(item.labour_id) : ''}
                              onChange={(e) => {
                                const selectedId = e.target.value;
                                if (selectedId) {
                                  const found = labourMasterList.find((m) => String(m.labour_id) === selectedId);
                                  if (found) {
                                    handleUpdateDisciplineItem(item.id, 'discipline_name', found.name);
                                    handleUpdateDisciplineItem(item.id, 'labour_id', found.labour_id);
                                    handleUpdateDisciplineItem(item.id, 'labour_type', found.labour_type || 'direct_labour');
                                    if (found.standard_rate) {
                                      handleUpdateDisciplineItem(item.id, 'rate', Number(found.standard_rate));
                                    }
                                  }
                                }
                              }}
                              style={{ width: '115px', padding: '0.2rem 0.35rem', borderRadius: '4px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--input-text)', fontSize: '0.68rem' }}
                            >
                              <option value="">Labour ▾</option>
                              {labourMasterList.map((m) => (
                                <option key={m.labour_id} value={String(m.labour_id)}>
                                  {m.name}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <select
                              value={item.discipline_id ? String(item.discipline_id) : ''}
                              onChange={(e) => {
                                const selectedId = e.target.value;
                                if (selectedId) {
                                  const found = disciplineMasterList.find((m) => String(m.discipline_id) === selectedId);
                                  if (found) {
                                    handleUpdateDisciplineItem(item.id, 'discipline_name', found.discipline_name);
                                    handleUpdateDisciplineItem(item.id, 'discipline_id', found.discipline_id);
                                    handleUpdateDisciplineItem(item.id, 'discipline_code', found.discipline_code || '');
                                  }
                                }
                              }}
                              style={{ width: '110px', padding: '0.2rem 0.35rem', borderRadius: '4px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--input-text)', fontSize: '0.68rem' }}
                            >
                              <option value="">Master ▾</option>
                              {disciplineMasterList.map((m) => (
                                <option key={m.discipline_id} value={String(m.discipline_id)}>
                                  {m.discipline_name}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      </div>

                      {isLabourMode && (
                        <div>
                          <label style={{ fontSize: '0.68rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.15rem' }}>
                            Payment Basis (Hourly / Daily / Contractor / Project)
                          </label>
                          <select
                            value={item.payment_basis || 'hourly'}
                            onChange={(e) => {
                              const basis = e.target.value as LabourPaymentBasis;
                              const opt = PAYMENT_BASIS_OPTIONS.find((o) => o.value === basis);
                              handleUpdateDisciplineItem(item.id, 'payment_basis', basis);
                              if (opt) {
                                handleUpdateDisciplineItem(item.id, 'unit', opt.defaultUnit);
                              }
                            }}
                            style={{ width: '100%', padding: '0.3rem 0.45rem', borderRadius: '4px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--input-text)', fontSize: '0.74rem' }}
                          >
                            {PAYMENT_BASIS_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      {/* Scope Title */}
                      <div>
                        <label style={{ fontSize: '0.68rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.15rem' }}>
                          Scope / Work Description Title
                        </label>
                        <input
                          type="text"
                          value={item.item_name}
                          onChange={(e) => handleUpdateDisciplineItem(item.id, 'item_name', e.target.value)}
                          placeholder="e.g. Architectural Drawings & 3D Visuals"
                          style={{ width: '100%', padding: '0.3rem 0.5rem', borderRadius: '4px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--input-text)', fontSize: '0.74rem' }}
                        />
                      </div>

                      {/* Work Specs / Description */}
                      <div>
                        <label style={{ fontSize: '0.68rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.15rem' }}>
                          Detailed Work Specifications
                        </label>
                        <textarea
                          rows={2}
                          value={item.description}
                          onChange={(e) => handleUpdateDisciplineItem(item.id, 'description', e.target.value)}
                          placeholder="Detailed specifications, deliverables, and turnkey bounds"
                          style={{ width: '100%', padding: '0.3rem 0.5rem', borderRadius: '4px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--input-text)', fontSize: '0.72rem' }}
                        />
                      </div>

                      {/* Qty, Unit, Rate */}
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1.5fr', gap: '0.45rem' }}>
                        <div>
                          <label style={{ fontSize: '0.66rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.15rem' }}>
                            Quantity
                          </label>
                          <input
                            type="number"
                            step="any"
                            min={0}
                            value={item.quantity}
                            onChange={(e) => handleUpdateDisciplineItem(item.id, 'quantity', parseFloat(e.target.value) || 0)}
                            style={{ width: '100%', padding: '0.3rem 0.45rem', borderRadius: '4px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--input-text)', fontSize: '0.74rem' }}
                          />
                        </div>

                        <div>
                          <label style={{ fontSize: '0.66rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.15rem' }}>
                            Unit
                          </label>
                          <input
                            type="text"
                            value={item.unit}
                            onChange={(e) => handleUpdateDisciplineItem(item.id, 'unit', e.target.value)}
                            placeholder="Sets, Lot, Nos"
                            style={{ width: '100%', padding: '0.3rem 0.45rem', borderRadius: '4px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--input-text)', fontSize: '0.74rem' }}
                          />
                        </div>

                        <div>
                          <label style={{ fontSize: '0.66rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.15rem' }}>
                            Rate ({meta.currencySymbol})
                          </label>
                          <input
                            type="number"
                            step="any"
                            min={0}
                            value={item.rate}
                            onChange={(e) => handleUpdateDisciplineItem(item.id, 'rate', parseFloat(e.target.value) || 0)}
                            style={{ width: '100%', padding: '0.3rem 0.45rem', borderRadius: '4px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--input-text)', fontSize: '0.74rem' }}
                          />
                        </div>
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '0.35rem', borderTop: '1px dashed var(--border-color)', fontSize: '0.74rem' }}>
                        <span style={{ color: 'var(--text-muted)' }}>Row Amount:</span>
                        <strong style={{ color: accentColor }}>
                          {meta.currencySymbol}{Number(item.amount || item.quantity * item.rate).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </strong>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 4: SECTION & DIV MOVEMENT CONTROLS */}
            {activeInspectorTab === 'format' && selectedSection && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                {/* Header card for the selected section */}
                <div style={{ background: 'var(--bg-secondary)', padding: '0.55rem 0.75rem', borderRadius: '6px', border: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontSize: '0.78rem', fontWeight: 800, color: accentColor, textTransform: 'uppercase' }}>
                      {selectedSection.title}
                    </div>
                    <div style={{ fontSize: '0.66rem', color: 'var(--text-muted)' }}>
                      Type: <code>{selectedSection.type}</code>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '0.25rem' }}>
                    <button
                      type="button"
                      onClick={() => handleToggleVisibility(selectedSection.id)}
                      title={selectedSection.visible ? 'Hide Section' : 'Show Section'}
                      style={{ background: 'transparent', border: '1px solid var(--border-color)', borderRadius: '4px', padding: '0.25rem', color: selectedSection.visible ? '#10b981' : 'var(--text-muted)', cursor: 'pointer' }}
                    >
                      {selectedSection.visible ? <Eye size={13} /> : <X size={13} />}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteSection(selectedSection.id)}
                      title="Delete Section"
                      style={{ background: 'transparent', border: '1px solid var(--border-color)', borderRadius: '4px', padding: '0.25rem', color: 'var(--danger)', cursor: 'pointer' }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>

                {/* Section Movement Up & Down */}
                <div>
                  <label style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.2rem' }}>
                    Move Div / Section in Template Flow
                  </label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.35rem' }}>
                    <button
                      type="button"
                      disabled={sections.findIndex(s => s.id === selectedSection.id) === 0}
                      onClick={() => {
                        const idx = sections.findIndex(s => s.id === selectedSection.id);
                        if (idx > 0) handleMoveUp(idx);
                      }}
                      style={{
                        padding: '0.4rem 0.5rem',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        borderRadius: '4px',
                        border: '1px solid var(--border-color)',
                        background: 'var(--bg-secondary)',
                        color: sections.findIndex(s => s.id === selectedSection.id) === 0 ? 'var(--text-muted)' : accentColor,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '0.3rem',
                        cursor: sections.findIndex(s => s.id === selectedSection.id) === 0 ? 'default' : 'pointer',
                      }}
                    >
                      <ChevronUp size={14} />
                      <span>Move Up (▲)</span>
                    </button>
                    <button
                      type="button"
                      disabled={sections.findIndex(s => s.id === selectedSection.id) === sections.length - 1}
                      onClick={() => {
                        const idx = sections.findIndex(s => s.id === selectedSection.id);
                        if (idx < sections.length - 1) handleMoveDown(idx);
                      }}
                      style={{
                        padding: '0.4rem 0.5rem',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        borderRadius: '4px',
                        border: '1px solid var(--border-color)',
                        background: 'var(--bg-secondary)',
                        color: sections.findIndex(s => s.id === selectedSection.id) === sections.length - 1 ? 'var(--text-muted)' : accentColor,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '0.3rem',
                        cursor: sections.findIndex(s => s.id === selectedSection.id) === sections.length - 1 ? 'default' : 'pointer',
                      }}
                    >
                      <ChevronDown size={14} />
                      <span>Move Down (▼)</span>
                    </button>
                  </div>
                </div>

                {/* Common Section Title */}
                <div>
                  <label style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.2rem' }}>
                    Section Title / Heading
                  </label>
                  <input
                    type="text"
                    value={selectedSection.title}
                    onChange={(e) => {
                      const newTitle = e.target.value;
                      setSections((prev) =>
                        prev.map((s) => (s.id === selectedSection.id ? { ...s, title: newTitle } : s))
                      );
                    }}
                    style={{ width: '100%', padding: '0.4rem 0.55rem', borderRadius: '6px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--input-text)', fontSize: '0.78rem' }}
                  />
                </div>

                {/* Common Alignment */}
                <div>
                  <label style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.2rem' }}>
                    Section Content Alignment
                  </label>
                  <div style={{ display: 'flex', gap: '0.3rem' }}>
                    {[
                      { align: 'left', icon: AlignLeft, label: 'Left' },
                      { align: 'center', icon: AlignCenter, label: 'Center' },
                      { align: 'right', icon: AlignRight, label: 'Right' },
                      { align: 'justify', icon: AlignJustify, label: 'Justify' },
                    ].map((a) => {
                      const Icon = a.icon;
                      const isActive = (selectedSection.alignment || 'left') === a.align;
                      return (
                        <button
                          key={a.align}
                          type="button"
                          onClick={() => {
                            setSections((prev) =>
                              prev.map((s) => (s.id === selectedSection.id ? { ...s, alignment: a.align as any } : s))
                            );
                          }}
                          style={{
                            flex: 1,
                            padding: '0.35rem',
                            borderRadius: '4px',
                            border: isActive ? `1px solid ${accentColor}` : '1px solid var(--input-border)',
                            background: isActive ? 'rgba(79, 70, 229, 0.12)' : 'var(--input-bg)',
                            color: isActive ? accentColor : 'var(--text-secondary)',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                          title={a.label}
                        >
                          <Icon size={14} />
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Section Page Placement (A4 Boundary) */}
                <div>
                  <label style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.2rem' }}>
                    Page Placement (A4 Boundary)
                  </label>
                  <div style={{ display: 'flex', gap: '0.35rem' }}>
                    {[1, 2, 3].map((pNum) => {
                      const isCurrentPage = (selectedSection.page || 1) === pNum;
                      return (
                        <button
                          key={pNum}
                          type="button"
                          onClick={() => setSections(prev => prev.map(s => s.id === selectedSection.id ? { ...s, page: pNum } : s))}
                          style={{
                            flex: 1,
                            padding: '0.35rem',
                            fontSize: '0.7rem',
                            borderRadius: '4px',
                            border: isCurrentPage ? `1px solid ${accentColor}` : '1px solid var(--input-border)',
                            background: isCurrentPage ? 'rgba(2, 132, 199, 0.12)' : 'var(--input-bg)',
                            color: isCurrentPage ? accentColor : 'var(--text-secondary)',
                            fontWeight: isCurrentPage ? 700 : 500,
                            cursor: 'pointer',
                          }}
                        >
                          📄 Page {pNum}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Section Width Mode (Half vs Full Div) */}
                <div>
                  <label style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.2rem' }}>
                    Section Width (Responsive Grid)
                  </label>
                  <div style={{ display: 'flex', gap: '0.35rem' }}>
                    <button
                      type="button"
                      onClick={() => handleUpdateSectionStyles(selectedSection.id, { widthMode: 'full' })}
                      style={{
                        flex: 1,
                        padding: '0.35rem',
                        fontSize: '0.7rem',
                        borderRadius: '4px',
                        border: selectedSection.styles?.widthMode !== 'half' ? `1px solid ${accentColor}` : '1px solid var(--input-border)',
                        background: selectedSection.styles?.widthMode !== 'half' ? 'rgba(2, 132, 199, 0.12)' : 'var(--input-bg)',
                        color: selectedSection.styles?.widthMode !== 'half' ? accentColor : 'var(--text-secondary)',
                        fontWeight: selectedSection.styles?.widthMode !== 'half' ? 700 : 500,
                        cursor: 'pointer',
                      }}
                    >
                      100% Full Width
                    </button>
                    <button
                      type="button"
                      onClick={() => handleUpdateSectionStyles(selectedSection.id, { widthMode: 'half' })}
                      style={{
                        flex: 1,
                        padding: '0.35rem',
                        fontSize: '0.7rem',
                        borderRadius: '4px',
                        border: selectedSection.styles?.widthMode === 'half' ? `1px solid ${accentColor}` : '1px solid var(--input-border)',
                        background: selectedSection.styles?.widthMode === 'half' ? 'rgba(2, 132, 199, 0.12)' : 'var(--input-bg)',
                        color: selectedSection.styles?.widthMode === 'half' ? accentColor : 'var(--text-secondary)',
                        fontWeight: selectedSection.styles?.widthMode === 'half' ? 700 : 500,
                        cursor: 'pointer',
                      }}
                    >
                      ½ Half Width (50%)
                    </button>
                  </div>
                </div>

                {selectedSection.styles?.widthMode === 'half' && (
                  <div>
                    <label style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.2rem' }}>
                      Card Horizontal Position (Align)
                    </label>
                    <div style={{ display: 'flex', gap: '0.35rem' }}>
                      {[
                        { id: 'left', label: 'Left (50%)' },
                        { id: 'center', label: 'Center' },
                        { id: 'right', label: 'Right (50%)' },
                      ].map((pos) => {
                        const isActive = (selectedSection.styles?.divAlignment || 'left') === pos.id;
                        return (
                          <button
                            key={pos.id}
                            type="button"
                            onClick={() => handleUpdateSectionStyles(selectedSection.id, { divAlignment: pos.id as any })}
                            style={{
                              flex: 1,
                              padding: '0.35rem',
                              fontSize: '0.68rem',
                              borderRadius: '4px',
                              border: isActive ? `1px solid ${accentColor}` : '1px solid var(--input-border)',
                              background: isActive ? 'rgba(2, 132, 199, 0.12)' : 'var(--input-bg)',
                              color: isActive ? accentColor : 'var(--text-primary)',
                              fontWeight: isActive ? 700 : 500,
                              cursor: 'pointer',
                            }}
                          >
                            {pos.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* ── SECTION TYPE SPECIFIC INSPECTOR CONTROLS ── */}

                {/* 0. DISCIPLINE_ITEMS SHORTCUT */}
                {selectedSection.type === 'discipline_items' && (
                  <div style={{ padding: '0.75rem', borderRadius: '6px', background: 'rgba(2, 132, 199, 0.08)', border: `1px solid ${accentColor}`, display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: accentColor, fontWeight: 700, fontSize: '0.78rem' }}>
                      <Layers size={14} />
                      <span>Turnkey Disciplines & Scope Breakdown</span>
                    </div>
                    <p style={{ margin: 0, fontSize: '0.7rem', color: 'var(--text-secondary)' }}>
                      Manage all dynamic disciplines, scope items, units, rates, and link to Discipline Master directly.
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveInspectorTab('items')}
                      style={{
                        padding: '0.45rem 0.75rem',
                        background: accentColor,
                        color: '#ffffff',
                        border: 'none',
                        borderRadius: '4px',
                        fontSize: '0.74rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '0.35rem',
                      }}
                    >
                      <Layers size={13} />
                      <span>Open Discipline Items Editor ({disciplineItems.length} Scopes)</span>
                    </button>
                  </div>
                )}

                {/* 1. META_GRID / CUSTOMER & QUOTATION DETAILS */}
                {selectedSection.type === 'meta_grid' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', borderTop: '1px solid var(--border-color)', paddingTop: '0.75rem' }}>
                    <div>
                      <div style={{ fontSize: '0.74rem', fontWeight: 700, color: accentColor, marginBottom: '0.35rem' }}>
                        Sub-Div Movement & Arrangement
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.35rem' }}>
                        {[
                          { id: 'left_right', label: 'Company Left, Client Right' },
                          { id: 'right_left', label: 'Client Left, Company Right' },
                          { id: 'top_bottom', label: 'Stacked (Company Top)' },
                          { id: 'bottom_top', label: 'Stacked (Client Top)' },
                        ].map((arr) => {
                          const isActive = (selectedSection.styles?.divArrangement || 'left_right') === arr.id;
                          return (
                            <button
                              key={arr.id}
                              type="button"
                              onClick={() => handleUpdateSectionStyles(selectedSection.id, { divArrangement: arr.id as any })}
                              style={{
                                padding: '0.35rem 0.45rem',
                                fontSize: '0.68rem',
                                borderRadius: '4px',
                                border: isActive ? `1px solid ${accentColor}` : '1px solid var(--input-border)',
                                background: isActive ? 'rgba(2, 132, 199, 0.12)' : 'var(--input-bg)',
                                color: isActive ? accentColor : 'var(--text-primary)',
                                fontWeight: isActive ? 700 : 500,
                                cursor: 'pointer',
                                textAlign: 'left',
                              }}
                            >
                              {isActive ? '✓ ' : ''}{arr.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <div style={{ fontSize: '0.74rem', fontWeight: 700, color: accentColor, marginBottom: '0.35rem' }}>
                        Div Width Mode (Half Div vs Full Div)
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.35rem' }}>
                        {[
                          { id: 'half', label: '½ Half Divs (50% / 50%)' },
                          { id: 'full', label: '100% Full Width (Stacked)' },
                          { id: 'split_60_40', label: 'Wide Left (60% / 40%)' },
                          { id: 'split_40_60', label: 'Wide Right (40% / 60%)' },
                        ].map((wm) => {
                          const isActive = (selectedSection.styles?.widthMode || 'half') === wm.id;
                          return (
                            <button
                              key={wm.id}
                              type="button"
                              onClick={() => handleUpdateSectionStyles(selectedSection.id, { widthMode: wm.id as any })}
                              style={{
                                padding: '0.35rem 0.45rem',
                                fontSize: '0.68rem',
                                borderRadius: '4px',
                                border: isActive ? `1px solid ${accentColor}` : '1px solid var(--input-border)',
                                background: isActive ? 'rgba(2, 132, 199, 0.12)' : 'var(--input-bg)',
                                color: isActive ? accentColor : 'var(--text-primary)',
                                fontWeight: isActive ? 700 : 500,
                                cursor: 'pointer',
                                textAlign: 'left',
                              }}
                            >
                              {isActive ? '✓ ' : ''}{wm.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <div style={{ fontSize: '0.74rem', fontWeight: 700, color: accentColor, marginBottom: '0.35rem' }}>
                        Card Outline Style
                      </div>
                      <div style={{ display: 'flex', gap: '0.35rem' }}>
                        {[
                          { id: 'bordered', label: 'Bordered Box' },
                          { id: 'shaded', label: 'Shaded Card' },
                          { id: 'flat', label: 'Flat Clean' },
                        ].map((cs) => {
                          const isActive = (selectedSection.styles?.cardStyle || 'bordered') === cs.id;
                          return (
                            <button
                              key={cs.id}
                              type="button"
                              onClick={() => handleUpdateSectionStyles(selectedSection.id, { cardStyle: cs.id as any })}
                              style={{
                                flex: 1,
                                padding: '0.35rem 0.45rem',
                                fontSize: '0.68rem',
                                borderRadius: '4px',
                                border: isActive ? `1px solid ${accentColor}` : '1px solid var(--input-border)',
                                background: isActive ? 'rgba(2, 132, 199, 0.12)' : 'var(--input-bg)',
                                color: isActive ? accentColor : 'var(--text-primary)',
                                fontWeight: isActive ? 700 : 500,
                                cursor: 'pointer',
                              }}
                            >
                              {cs.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <div style={{ fontSize: '0.74rem', fontWeight: 700, color: accentColor, marginBottom: '0.35rem' }}>
                        Custom Box Headings
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                        <div>
                          <label style={{ fontSize: '0.68rem', color: 'var(--text-secondary)' }}>Left Box Heading</label>
                          <input
                            type="text"
                            value={selectedSection.styles?.yourDetailsTitle || 'Your Details'}
                            onChange={(e) => handleUpdateSectionStyles(selectedSection.id, { yourDetailsTitle: e.target.value })}
                            style={{ width: '100%', padding: '0.3rem 0.5rem', borderRadius: '4px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--input-text)', fontSize: '0.74rem' }}
                          />
                        </div>
                        <div>
                          <label style={{ fontSize: '0.68rem', color: 'var(--text-secondary)' }}>Right Box Heading</label>
                          <input
                            type="text"
                            value={selectedSection.styles?.clientDetailsTitle || "Client's Details"}
                            onChange={(e) => handleUpdateSectionStyles(selectedSection.id, { clientDetailsTitle: e.target.value })}
                            style={{ width: '100%', padding: '0.3rem 0.5rem', borderRadius: '4px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--input-text)', fontSize: '0.74rem' }}
                          />
                        </div>
                      </div>
                    </div>

                    <div>
                      <div style={{ fontSize: '0.74rem', fontWeight: 700, color: accentColor, marginBottom: '0.35rem' }}>
                        Field Visibility Toggles
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                        {[
                          { key: 'showFromToPrefix', label: 'Show "From:" and "To:" prefix labels' },
                          { key: 'showTaxNumber', label: 'Show GSTIN / TRN Tax Number' },
                          { key: 'showContactInfo', label: 'Show Phone & Email Contacts' },
                          { key: 'showQuoteMetaInline', label: 'Show Inline Quote No & Quote Date' },
                        ].map((opt) => {
                          const val = (selectedSection.styles as any)?.[opt.key] !== false;
                          return (
                            <label key={opt.key} style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.72rem', color: 'var(--text-primary)', cursor: 'pointer' }}>
                              <input
                                type="checkbox"
                                checked={val}
                                onChange={(e) => handleUpdateSectionStyles(selectedSection.id, { [opt.key]: e.target.checked })}
                              />
                              {opt.label}
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {/* 2. TOTALS_SUMMARY / SUBTOTAL & TAX */}
                {selectedSection.type === 'totals_summary' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', borderTop: '1px solid var(--border-color)', paddingTop: '0.75rem' }}>
                    <div>
                      <div style={{ fontSize: '0.74rem', fontWeight: 700, color: accentColor, marginBottom: '0.35rem' }}>
                        Total Summary Box Position & Alignment
                      </div>
                      <div style={{ display: 'flex', gap: '0.35rem' }}>
                        {[
                          { id: 'left', label: 'Align Left (50%)' },
                          { id: 'center', label: 'Full Width (100%)' },
                          { id: 'right', label: 'Align Right (50%)' },
                        ].map((pos) => {
                          const isActive = (selectedSection.styles?.divAlignment || 'right') === pos.id;
                          return (
                            <button
                              key={pos.id}
                              type="button"
                              onClick={() => handleUpdateSectionStyles(selectedSection.id, { divAlignment: pos.id as any, widthMode: pos.id === 'center' ? 'full' : 'half' })}
                              style={{
                                flex: 1,
                                padding: '0.35rem 0.45rem',
                                fontSize: '0.68rem',
                                borderRadius: '4px',
                                border: isActive ? `1px solid ${accentColor}` : '1px solid var(--input-border)',
                                background: isActive ? 'rgba(2, 132, 199, 0.12)' : 'var(--input-bg)',
                                color: isActive ? accentColor : 'var(--text-primary)',
                                fontWeight: isActive ? 700 : 500,
                                cursor: 'pointer',
                              }}
                            >
                              {pos.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <div style={{ fontSize: '0.74rem', fontWeight: 700, color: accentColor, marginBottom: '0.35rem' }}>
                        Calculation Lines
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                        {[
                          { key: 'showDiscount', label: 'Show Discount line' },
                          { key: 'showTaxBreakdown', label: 'Show GST / Tax breakdown line' },
                          { key: 'showAmountInWords', label: 'Show Total Amount (in words)' },
                        ].map((opt) => {
                          const val = (selectedSection.styles as any)?.[opt.key] !== false;
                          return (
                            <label key={opt.key} style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.72rem', color: 'var(--text-primary)', cursor: 'pointer' }}>
                              <input
                                type="checkbox"
                                checked={val}
                                onChange={(e) => handleUpdateSectionStyles(selectedSection.id, { [opt.key]: e.target.checked })}
                              />
                              {opt.label}
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {/* 3. BANK_DETAILS */}
                {selectedSection.type === 'bank_details' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', borderTop: '1px solid var(--border-color)', paddingTop: '0.75rem' }}>
                    <div>
                      <div style={{ fontSize: '0.74rem', fontWeight: 700, color: accentColor, marginBottom: '0.35rem' }}>
                        Bank Box Position & Width
                      </div>
                      <div style={{ display: 'flex', gap: '0.35rem' }}>
                        {[
                          { id: 'left', label: 'Left (50%)', wm: 'half' },
                          { id: 'center', label: 'Full Width (100%)', wm: 'full' },
                          { id: 'right', label: 'Right (50%)', wm: 'half' },
                        ].map((pos) => {
                          const isActive = (selectedSection.styles?.divAlignment || 'left') === pos.id;
                          return (
                            <button
                              key={pos.id}
                              type="button"
                              onClick={() => handleUpdateSectionStyles(selectedSection.id, { divAlignment: pos.id as any, widthMode: pos.wm as any })}
                              style={{
                                flex: 1,
                                padding: '0.35rem 0.45rem',
                                fontSize: '0.68rem',
                                borderRadius: '4px',
                                border: isActive ? `1px solid ${accentColor}` : '1px solid var(--input-border)',
                                background: isActive ? 'rgba(2, 132, 199, 0.12)' : 'var(--input-bg)',
                                color: isActive ? accentColor : 'var(--text-primary)',
                                fontWeight: isActive ? 700 : 500,
                                cursor: 'pointer',
                              }}
                            >
                              {pos.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <div style={{ fontSize: '0.74rem', fontWeight: 700, color: accentColor, marginBottom: '0.35rem' }}>
                        Card Style
                      </div>
                      <div style={{ display: 'flex', gap: '0.35rem' }}>
                        {[
                          { id: 'bordered', label: 'Bordered Box' },
                          { id: 'shaded', label: 'Shaded Card' },
                          { id: 'flat', label: 'Flat Clean' },
                        ].map((cs) => {
                          const isActive = (selectedSection.styles?.cardStyle || 'bordered') === cs.id;
                          return (
                            <button
                              key={cs.id}
                              type="button"
                              onClick={() => handleUpdateSectionStyles(selectedSection.id, { cardStyle: cs.id as any })}
                              style={{
                                flex: 1,
                                padding: '0.35rem 0.45rem',
                                fontSize: '0.68rem',
                                borderRadius: '4px',
                                border: isActive ? `1px solid ${accentColor}` : '1px solid var(--input-border)',
                                background: isActive ? 'rgba(2, 132, 199, 0.12)' : 'var(--input-bg)',
                                color: isActive ? accentColor : 'var(--text-primary)',
                                fontWeight: isActive ? 700 : 500,
                                cursor: 'pointer',
                              }}
                            >
                              {cs.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {/* 4. SIGNATURES */}
                {selectedSection.type === 'signatures' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', borderTop: '1px solid var(--border-color)', paddingTop: '0.75rem' }}>
                    <div>
                      <div style={{ fontSize: '0.74rem', fontWeight: 700, color: accentColor, marginBottom: '0.35rem' }}>
                        Signatures Placement & Order
                      </div>
                      <div style={{ display: 'flex', gap: '0.35rem' }}>
                        {[
                          { id: 'left_right', label: 'Company Left, Client Right' },
                          { id: 'right_left', label: 'Client Left, Company Right' },
                        ].map((pos) => {
                          const isActive = (selectedSection.styles?.divArrangement || 'left_right') === pos.id;
                          return (
                            <button
                              key={pos.id}
                              type="button"
                              onClick={() => handleUpdateSectionStyles(selectedSection.id, { divArrangement: pos.id as any })}
                              style={{
                                flex: 1,
                                padding: '0.35rem 0.45rem',
                                fontSize: '0.68rem',
                                borderRadius: '4px',
                                border: isActive ? `1px solid ${accentColor}` : '1px solid var(--input-border)',
                                background: isActive ? 'rgba(2, 132, 199, 0.12)' : 'var(--input-bg)',
                                color: isActive ? accentColor : 'var(--text-primary)',
                                fontWeight: isActive ? 700 : 500,
                                cursor: 'pointer',
                              }}
                            >
                              {pos.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <label style={{ fontSize: '0.68rem', color: 'var(--text-secondary)' }}>Company Signatory Title</label>
                      <input
                        type="text"
                        value={meta.signatoryTitle}
                        onChange={(e) => setMeta({ ...meta, signatoryTitle: e.target.value })}
                        style={{ width: '100%', padding: '0.35rem 0.5rem', borderRadius: '4px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--input-text)', fontSize: '0.74rem' }}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: '0.68rem', color: 'var(--text-secondary)' }}>Client Acceptance Title</label>
                      <input
                        type="text"
                        value={meta.clientSignatoryTitle}
                        onChange={(e) => setMeta({ ...meta, clientSignatoryTitle: e.target.value })}
                        style={{ width: '100%', padding: '0.35rem 0.5rem', borderRadius: '4px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--input-text)', fontSize: '0.74rem' }}
                      />
                    </div>
                  </div>
                )}

                {/* 5. DISCIPLINE_ITEMS */}
                {selectedSection.type === 'discipline_items' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', borderTop: '1px solid var(--border-color)', paddingTop: '0.75rem' }}>
                    <div>
                      <div style={{ fontSize: '0.74rem', fontWeight: 700, color: accentColor, marginBottom: '0.35rem' }}>
                        Table Appearance
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.35rem' }}>
                        {[
                          { id: 'modern_accent', label: 'Modern Accent' },
                          { id: 'striped', label: 'Striped Rows' },
                          { id: 'minimal', label: 'Minimal Outline' },
                          { id: 'compact', label: 'Compact Grid' },
                        ].map((ts) => {
                          const isActive = (selectedSection.styles?.tableStyle || 'modern_accent') === ts.id;
                          return (
                            <button
                              key={ts.id}
                              type="button"
                              onClick={() => handleUpdateSectionStyles(selectedSection.id, { tableStyle: ts.id as any })}
                              style={{
                                padding: '0.35rem 0.45rem',
                                fontSize: '0.68rem',
                                borderRadius: '4px',
                                border: isActive ? `1px solid ${accentColor}` : '1px solid var(--input-border)',
                                background: isActive ? 'rgba(2, 132, 199, 0.12)' : 'var(--input-bg)',
                                color: isActive ? accentColor : 'var(--text-primary)',
                                fontWeight: isActive ? 700 : 500,
                                cursor: 'pointer',
                              }}
                            >
                              {ts.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {/* 6. COMPANY_HEADER */}
                {selectedSection.type === 'company_header' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', borderTop: '1px solid var(--border-color)', paddingTop: '0.75rem' }}>
                    <div>
                      <div style={{ fontSize: '0.74rem', fontWeight: 700, color: accentColor, marginBottom: '0.35rem' }}>
                        Header Format Preset
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.35rem' }}>
                        {[
                          { id: 'modern_geometric', label: 'Ref 1: Geometric' },
                          { id: 'curved_wave', label: 'Ref 2: Wave' },
                          { id: 'card_split', label: 'Ref 3: Dual Card' },
                          { id: 'classic_clean', label: 'Ref 4: Classic' },
                        ].map((fmt) => {
                          const isActive = designPreset === fmt.id;
                          return (
                            <button
                              key={fmt.id}
                              type="button"
                              onClick={() => handlePresetChange(fmt.id as DesignPresetType)}
                              style={{
                                padding: '0.35rem 0.45rem',
                                fontSize: '0.68rem',
                                borderRadius: '4px',
                                border: isActive ? `1px solid ${accentColor}` : '1px solid var(--input-border)',
                                background: isActive ? 'rgba(2, 132, 199, 0.12)' : 'var(--input-bg)',
                                color: isActive ? accentColor : 'var(--text-primary)',
                                fontWeight: isActive ? 700 : 500,
                                cursor: 'pointer',
                              }}
                            >
                              {fmt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {/* 7. CUSTOM TEXT / INTRODUCTION */}
                {selectedSection.type === 'custom_text' && (
                  <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '0.75rem' }}>
                    <label style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.2rem' }}>
                      Custom Narrative / Work Description Text
                    </label>
                    <textarea
                      rows={5}
                      value={selectedSection.content || ''}
                      onChange={(e) => {
                        const newContent = e.target.value;
                        setSections((prev) =>
                          prev.map((s) => (s.id === selectedSection.id ? { ...s, content: newContent } : s))
                        );
                      }}
                      placeholder="Enter scope introduction, preamble or special project notes..."
                      style={{ width: '100%', padding: '0.4rem 0.55rem', borderRadius: '6px', border: '1px solid var(--input-border)', background: 'var(--input-bg)', color: 'var(--input-text)', fontSize: '0.78rem' }}
                    />
                  </div>
                )}
              </div>
            )}

            {/* TAB 4: SLABS & TERMS */}
            {activeInspectorTab === 'slabs' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.76rem', fontWeight: 700, color: accentColor, textTransform: 'uppercase' }}>
                    Payment Slabs ({totalSlabPercentage}%)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const newSlab: PaymentSlabItem = {
                        id: `ps_${Date.now()}`,
                        slab_name: `Milestone ${paymentSlabs.length + 1}`,
                        percentage: 10,
                        description: 'Stage trigger condition',
                      };
                      setPaymentSlabs([...paymentSlabs, newSlab]);
                    }}
                    style={{ fontSize: '0.7rem', color: accentColor, background: 'transparent', border: 'none', cursor: 'pointer', fontWeight: 600 }}
                  >
                    + Add Slab
                  </button>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                  {paymentSlabs.map((slab, i) => (
                    <div key={slab.id} style={{ background: 'var(--bg-secondary)', padding: '0.4rem', borderRadius: '6px', border: '1px solid var(--border-color)', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                      <div style={{ display: 'flex', gap: '0.3rem', alignItems: 'center' }}>
                        <input
                          type="text"
                          value={slab.slab_name}
                          onChange={(e) => {
                            const val = e.target.value;
                            setPaymentSlabs((prev) => prev.map((s, idx) => (idx === i ? { ...s, slab_name: val } : s)));
                          }}
                          style={{ flex: 1, padding: '0.25rem 0.4rem', fontSize: '0.75rem', background: 'var(--input-bg)', color: 'var(--input-text)', border: '1px solid var(--input-border)', borderRadius: '4px' }}
                        />
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={slab.percentage}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setPaymentSlabs((prev) => prev.map((s, idx) => (idx === i ? { ...s, percentage: val } : s)));
                          }}
                          style={{ width: '42px', padding: '0.25rem', fontSize: '0.75rem', background: 'var(--input-bg)', color: 'var(--input-text)', border: '1px solid var(--input-border)', borderRadius: '4px', textAlign: 'right' }}
                        />
                        <span style={{ fontSize: '0.7rem' }}>%</span>
                        <button type="button" onClick={() => setPaymentSlabs((prev) => prev.filter((_, idx) => idx !== i))} style={{ background: 'transparent', border: 'none', color: 'var(--danger)', cursor: 'pointer' }}>
                          <Trash2 size={12} />
                        </button>
                      </div>
                      <input
                        type="text"
                        value={slab.description}
                        onChange={(e) => {
                          const val = e.target.value;
                          setPaymentSlabs((prev) => prev.map((s, idx) => (idx === i ? { ...s, description: val } : s)));
                        }}
                        placeholder="Condition / trigger"
                        style={{ width: '100%', padding: '0.2rem 0.4rem', fontSize: '0.68rem', background: 'var(--input-bg)', color: 'var(--input-text)', border: '1px solid var(--input-border)', borderRadius: '4px' }}
                      />
                    </div>
                  ))}
                </div>

                <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '0.75rem' }}>
                  <div style={{ fontSize: '0.74rem', fontWeight: 700, color: accentColor, marginBottom: '0.4rem' }}>
                    Bank Remittance Coordinates
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                    <input
                      type="text"
                      value={bankInfo.bankName}
                      onChange={(e) => setBankInfo({ ...bankInfo, bankName: e.target.value })}
                      placeholder="Bank Name"
                      style={{ width: '100%', padding: '0.25rem 0.4rem', fontSize: '0.74rem', background: 'var(--input-bg)', color: 'var(--input-text)', border: '1px solid var(--input-border)', borderRadius: '4px' }}
                    />
                    <input
                      type="text"
                      value={bankInfo.accountName}
                      onChange={(e) => setBankInfo({ ...bankInfo, accountName: e.target.value })}
                      placeholder="Account Name"
                      style={{ width: '100%', padding: '0.25rem 0.4rem', fontSize: '0.74rem', background: 'var(--input-bg)', color: 'var(--input-text)', border: '1px solid var(--input-border)', borderRadius: '4px' }}
                    />
                    <input
                      type="text"
                      value={bankInfo.accountNumber}
                      onChange={(e) => setBankInfo({ ...bankInfo, accountNumber: e.target.value })}
                      placeholder="Account Number"
                      style={{ width: '100%', padding: '0.25rem 0.4rem', fontSize: '0.74rem', background: 'var(--input-bg)', color: 'var(--input-text)', border: '1px solid var(--input-border)', borderRadius: '4px' }}
                    />
                    <input
                      type="text"
                      value={bankInfo.ifscOrIban}
                      onChange={(e) => setBankInfo({ ...bankInfo, ifscOrIban: e.target.value })}
                      placeholder="IBAN / IFSC / SWIFT"
                      style={{ width: '100%', padding: '0.25rem 0.4rem', fontSize: '0.74rem', background: 'var(--input-bg)', color: 'var(--input-text)', border: '1px solid var(--input-border)', borderRadius: '4px' }}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

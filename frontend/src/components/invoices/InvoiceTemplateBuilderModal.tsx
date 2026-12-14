import React, { useState, useEffect } from 'react';
import { apiRequest } from '../../services/api';
import {
  X, Save, Plus, Trash2, Eye, EyeOff, Layout, Building2, User, FileText,
  CreditCard, ShieldCheck, GripVertical, ChevronUp, ChevronDown,
  Globe, Sparkles, Check, CheckCircle2, ArrowLeft, Layers, Sliders,
  Printer, RotateCcw, AlertCircle
} from 'lucide-react';

export interface InvoiceTemplateSection {
  id: string;
  type: 'header' | 'customer_project' | 'items_table' | 'totals' | 'bank_payment' | 'terms_footer' | 'signatory';
  title: string;
  visible: boolean;
  description?: string;
}

export const DEFAULT_INVOICE_SECTIONS: InvoiceTemplateSection[] = [
  { id: 'sec_header', type: 'header', title: 'Company Header & Document Title', visible: true, description: 'Brand logo, company name, address, tax registration number, and invoice metadata' },
  { id: 'sec_customer_project', type: 'customer_project', title: 'Customer & Project Billing Details', visible: true, description: 'Billed to customer name, billing address, tax ID, project code, quotation reference' },
  { id: 'sec_items_table', type: 'items_table', title: 'Line Items Billing Table', visible: true, description: 'Module-specific items (Labour trades, Materials supplies, or Discipline WBS milestones)' },
  { id: 'sec_totals', type: 'totals', title: 'Financial Calculation & Totals Summary', visible: true, description: 'Subtotal, discounts, country-specific taxes (GST/VAT/Sales tax), and grand total due' },
  { id: 'sec_bank_payment', type: 'bank_payment', title: 'Bank Remittance Details & Payment Terms', visible: true, description: 'Bank account, SWIFT, IBAN, IFSC, and remittance payment instructions' },
  { id: 'sec_terms_footer', type: 'terms_footer', title: 'Standard Terms & Conditions', visible: true, description: 'Legal declarations, payment timelines, and dispute terms' },
  { id: 'sec_signatory', type: 'signatory', title: 'Authorized Signatory & Corporate Stamp', visible: true, description: 'Designated signing authority, official signature line and company seal' },
];

interface InvoiceTemplateBuilderModalProps {
  isOpen: boolean;
  onClose: () => void;
  templateId?: number | null;
  defaultModuleType?: 'labour' | 'materials' | 'discipline' | 'all';
  onSaved: () => void;
  isFullPage?: boolean;
}

export const InvoiceTemplateBuilderModal: React.FC<InvoiceTemplateBuilderModalProps> = ({
  isOpen,
  onClose,
  templateId,
  defaultModuleType = 'all',
  onSaved,
  isFullPage = false,
}) => {
  const [countries, setCountries] = useState<any[]>([]);
  const [currencies, setCurrencies] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<'basic' | 'sections' | 'header' | 'customer' | 'columns' | 'payment' | 'footer' | 'preview'>('basic');
  const [previewMode, setPreviewMode] = useState<'visual_drag' | 'clean_preview'>('clean_preview');
  const [showSplitPreview, setShowSplitPreview] = useState(true);
  const [companyResolved, setCompanyResolved] = useState<any>(null);
  const [saving, setSaving] = useState(false);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);

  // Sections Drag & Drop State
  const [sectionsConfig, setSectionsConfig] = useState<InvoiceTemplateSection[]>(DEFAULT_INVOICE_SECTIONS);
  const [draggedSectionIndex, setDraggedSectionIndex] = useState<number | null>(null);
  const [dragOverSectionIndex, setDragOverSectionIndex] = useState<number | null>(null);

  // Form State
  const [templateName, setTemplateName] = useState('');
  const [countryId, setCountryId] = useState<number>(1);
  const [moduleType, setModuleType] = useState<'labour' | 'materials' | 'discipline' | 'all'>(defaultModuleType);
  const [documentType, setDocumentType] = useState<'invoice' | 'demand' | 'receipt'>('invoice');
  const [designStyle, setDesignStyle] = useState<string>('classic_corporate');
  const [colorTheme, setColorTheme] = useState<string>('blue_white');
  const [primaryColor, setPrimaryColor] = useState<string>('#1e3a8a');
  const [secondaryColor, setSecondaryColor] = useState<string>('#3b82f6');
  const [accentColor, setAccentColor] = useState<string>('#eff6ff');
  const [headerBg, setHeaderBg] = useState<string>('#1e3a8a');
  const [tableHeaderBg, setTableHeaderBg] = useState<string>('#1e3a8a');
  const [highlightColor, setHighlightColor] = useState<string>('#eff6ff');
  const [footerBg, setFooterBg] = useState<string>('#f8fafc');
  const [textColor, setTextColor] = useState<string>('#0f172a');
  const [borderColor, setBorderColor] = useState<string>('#cbd5e1');
  const [pageSize, setPageSize] = useState<'A4' | 'Letter'>('A4');
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [currencyId, setCurrencyId] = useState<number | null>(null);
  const [invoiceType, setInvoiceType] = useState<'tax_invoice' | 'commercial_invoice' | 'standard_invoice'>('tax_invoice');
  const [invoicePrefix, setInvoicePrefix] = useState('INV');
  const [numberingFormat, setNumberingFormat] = useState('{PREFIX}-{YYYY}-{SEQ}');
  const [isDefault, setIsDefault] = useState(false);
  const [isActive, setIsActive] = useState(true);

  const COLOR_PALETTES = [
    { id: 'blue_white', name: 'Blue & White', primary: '#1e3a8a', secondary: '#3b82f6', accent: '#eff6ff', footer: '#f8fafc', text: '#0f172a', border: '#cbd5e1' },
    { id: 'navy_gold', name: 'Navy & Gold', primary: '#0f172a', secondary: '#b45309', accent: '#fef3c7', footer: '#f8fafc', text: '#0f172a', border: '#94a3b8' },
    { id: 'green_white', name: 'Green & White', primary: '#065f46', secondary: '#10b981', accent: '#ecfdf5', footer: '#f0fdf4', text: '#064e3b', border: '#a7f3d0' },
    { id: 'black_gold', name: 'Black & Gold', primary: '#18181b', secondary: '#ca8a04', accent: '#fefce8', footer: '#18181b', text: '#18181b', border: '#d4af37' },
    { id: 'orange_white', name: 'Orange & White', primary: '#c2410c', secondary: '#ea580c', accent: '#fff7ed', footer: '#fff7ed', text: '#1c1917', border: '#fdba74' },
    { id: 'purple_white', name: 'Purple & White', primary: '#6d28d9', secondary: '#8b5cf6', accent: '#f5f3ff', footer: '#faf5ff', text: '#1e1b4b', border: '#ddd6fe' },
    { id: 'red_white', name: 'Red & White', primary: '#991b1b', secondary: '#dc2626', accent: '#fef2f2', footer: '#fef2f2', text: '#1f2937', border: '#fca5a5' },
    { id: 'grey_blue', name: 'Grey & Blue', primary: '#334155', secondary: '#2563eb', accent: '#f1f5f9', footer: '#ffffff', text: '#1e293b', border: '#e2e8f0' },
  ];

  const selectColorPalette = (pal: typeof COLOR_PALETTES[0]) => {
    setColorTheme(pal.id);
    setPrimaryColor(pal.primary);
    setSecondaryColor(pal.secondary);
    setAccentColor(pal.accent);
    setHeaderBg(pal.primary);
    setTableHeaderBg(pal.primary);
    setHighlightColor(pal.accent);
    setFooterBg(pal.footer);
    setTextColor(pal.text);
    setBorderColor(pal.border);
  };

  // Sections Config
  const [headerConfig, setHeaderConfig] = useState<any>({
    show_header: true,
    letterhead_top_margin_mm: 45,
    show_meta_inline: true,
    show_logo: true,
    company_name: 'PMS Construction Pvt Ltd',
    address: 'Sector 62, Noida, Uttar Pradesh, India',
    contact: '+91 120 456 7890',
    email: 'billing@pmsbuilder.com',
    website: 'www.pmsbuilder.com',
    tax_id_label: 'GSTIN',
    tax_id_value: '09AAACP1234D1Z8',
    pan_number: 'AAACP1234D',
    invoice_title: 'TAX INVOICE',
  });

  const [customerConfig, setCustomerConfig] = useState<any>({
    show_customer_name: true,
    show_billing_address: true,
    show_shipping_address: false,
    show_tax_id: true,
    tax_id_label: 'Customer GSTIN',
    show_contact: true,
  });

  const [projectConfig, setProjectConfig] = useState<any>({
    show_project_name: true,
    show_project_code: true,
    show_project_address: true,
    show_work_order_ref: true,
    show_billing_period: true,
  });

  const [itemColumnsConfig, setItemColumnsConfig] = useState<any[]>([
    { key: 'index', label: '#', visible: true, width: '5%' },
    { key: 'description', label: 'Description', visible: true, width: '45%' },
    { key: 'quantity', label: 'Qty / Hours', visible: true, width: '15%' },
    { key: 'unit_price', label: 'Rate', visible: true, width: '15%' },
    { key: 'total_amount', label: 'Amount', visible: true, width: '20%' },
  ]);

  const [paymentConfig, setPaymentConfig] = useState<any>({
    bank_name: 'HDFC Bank Ltd',
    account_name: 'PMS Construction Pvt Ltd',
    account_number: '50200012345678',
    ifsc_code: 'HDFC0000123',
    iban: '',
    swift_code: '',
    branch: 'Noida Sector 62',
    payment_terms: 'Net 30 Days. Payment due within agreed terms.',
  });

  const [footerConfig, setFooterConfig] = useState<any>({
    show_footer: true,
    letterhead_bottom_margin_mm: 30,
    terms_and_conditions: '1. Payment due within agreed terms.\n2. In case of dispute, notify within 7 days of invoice receipt.\n3. Delayed payments subject to commercial interest.',
    signatory_label: 'For PMS Construction Pvt Ltd\nAuthorized Signatory',
    thank_you_message: 'Thank you for your business!',
  });

  useEffect(() => {
    if (!isOpen) return;

    const fetchMasters = async () => {
      try {
        const [cRes, currRes, compRes] = await Promise.all([
          apiRequest('/masters/countries'),
          apiRequest('/masters/currencies'),
          apiRequest<any>('/company-profile/resolved').catch(() => null),
        ]);
        if (cRes.success) setCountries(cRes.data || []);
        if (currRes.success) setCurrencies(currRes.data || []);
        if (compRes?.success && compRes.data?.effective) {
          const eff = compRes.data.effective;
          setCompanyResolved(compRes.data);
          if (!templateId) {
            setHeaderConfig((prev: any) => ({
              ...prev,
              company_name: eff.company_name || prev.company_name,
              address: eff.full_address || eff.address || prev.address,
              contact: eff.phone || prev.contact,
              email: eff.email || prev.email,
              website: eff.website_url || prev.website,
              tax_id_value: eff.tax_reg_number || eff.gstin || prev.tax_id_value,
              pan_number: eff.pan || prev.pan_number,
              logo_base64: eff.invoice_logo || eff.main_logo || prev.logo_base64 || '',
            }));
            setFooterConfig((prev: any) => ({
              ...prev,
              signatory_label: `For ${eff.company_name || 'Company'}\nAuthorized Signatory`,
            }));
          }
        }
      } catch (e) {
        console.error('Failed to load countries/currencies:', e);
      }
    };
    fetchMasters();

    if (templateId) {
      const loadTemplate = async () => {
        try {
          const res = await apiRequest(`/invoice-templates/${templateId}`);
          if (res.success && res.data) {
            const t = res.data;
            setTemplateName(t.template_name || '');
            setCountryId(t.country_id || 1);
            setModuleType(t.module_type || defaultModuleType);
            setDocumentType(t.document_type || 'invoice');
            setDesignStyle(t.design_style || 'classic');
            setColorTheme(t.color_theme || 'navy');
            setPrimaryColor(t.primary_color || '#1e3a8a');
            setSecondaryColor(t.secondary_color || '#3b82f6');
            setAccentColor(t.accent_color || '#eff6ff');
            setCurrencyId(t.currency_id || null);
            setInvoiceType(t.invoice_type || 'tax_invoice');
            setInvoicePrefix(t.invoice_prefix || 'INV');
            setNumberingFormat(t.numbering_format || '{PREFIX}-{YYYY}-{SEQ}');
            setIsDefault(Boolean(t.is_default));
            setIsActive(Boolean(t.is_active));
            if (t.header_config) setHeaderConfig(t.header_config);
            if (t.customer_config) setCustomerConfig(t.customer_config);
            if (t.project_config) setProjectConfig(t.project_config);
            if (Array.isArray(t.item_columns_config) && t.item_columns_config.length) {
              setItemColumnsConfig(t.item_columns_config);
            }
            if (t.payment_config) setPaymentConfig(t.payment_config);
            if (t.footer_config) setFooterConfig(t.footer_config);
            if (Array.isArray(t.sections_config) && t.sections_config.length) {
              setSectionsConfig(t.sections_config);
            } else {
              setSectionsConfig(DEFAULT_INVOICE_SECTIONS);
            }
          }
        } catch (e) {
          console.error('Failed to load template:', e);
        }
      };
      loadTemplate();
    } else {
      // Reset defaults based on defaultModuleType
      const initMod = defaultModuleType !== 'all' ? defaultModuleType : 'discipline';
      setModuleType(initMod);
      setTemplateName(
        initMod === 'labour' ? 'Labour Workforce Tax Invoice' :
        initMod === 'materials' ? 'Materials & Supplies Commercial Invoice' :
        'Discipline Turnkey Work Tax Invoice'
      );
      setInvoicePrefix(
        initMod === 'labour' ? 'INV-LAB' :
        initMod === 'materials' ? 'INV-MAT' :
        'INV-DISC'
      );
    }
  }, [isOpen, templateId, defaultModuleType]);

  // Country Quick-Presets
  const applyCountryPreset = (countryKey: 'IN' | 'UAE' | 'US' | 'UK') => {
    if (countryKey === 'IN') {
      const inCountry = countries.find(c => c.country_code === 'IN') || { country_id: 1 };
      const inCurrency = currencies.find(c => c.currency_code === 'INR') || { currency_id: 2 };
      setCountryId(inCountry.country_id);
      setCurrencyId(inCurrency.currency_id);
      setInvoiceType('tax_invoice');
      setInvoicePrefix(moduleType === 'labour' ? 'INV-IN-LAB' : (moduleType === 'materials' ? 'INV-IN-MAT' : 'INV-IN-DISC'));
      setHeaderConfig((prev: any) => ({
        ...prev,
        company_name: 'PMS Construction India Pvt Ltd',
        address: 'Sector 62, Noida, Uttar Pradesh 201309, India',
        tax_id_label: 'GSTIN',
        tax_id_value: '09AAACP1234D1Z8',
        pan_number: 'AAACP1234D',
        invoice_title: 'TAX INVOICE',
      }));
      setCustomerConfig((prev: any) => ({
        ...prev,
        tax_id_label: 'Customer GSTIN',
        show_tax_id: true,
      }));
      setItemColumnsConfig([
        { key: 'index', label: '#', visible: true, width: '5%' },
        { key: 'description', label: moduleType === 'labour' ? 'Labour Trade / Work Description' : (moduleType === 'materials' ? 'Material Description' : 'Discipline Scope / Milestone'), visible: true, width: '40%' },
        { key: 'hsn_sac', label: 'HSN/SAC', visible: true, width: '12%' },
        { key: 'quantity', label: moduleType === 'labour' ? 'Hours' : 'Qty', visible: true, width: '12%' },
        { key: 'unit_price', label: 'Rate (₹)', visible: true, width: '13%' },
        { key: 'total_amount', label: 'Taxable Amt', visible: true, width: '18%' },
      ]);
      setPaymentConfig((prev: any) => ({
        ...prev,
        bank_name: 'HDFC Bank Ltd',
        ifsc_code: 'HDFC0000123',
        payment_terms: 'Payment due within 30 days via NEFT/RTGS/IMPS. Subject to Indian GST Laws.',
      }));
    } else if (countryKey === 'UAE') {
      const uaeCountry = countries.find(c => c.country_code === 'AE' || c.country_code === 'UAE') || { country_id: 2 };
      const uaeCurrency = currencies.find(c => c.currency_code === 'AED') || { currency_id: 1 };
      setCountryId(uaeCountry.country_id);
      setCurrencyId(uaeCurrency.currency_id);
      setInvoiceType('tax_invoice');
      setInvoicePrefix('INV-UAE');
      setHeaderConfig((prev: any) => ({
        ...prev,
        company_name: 'PMS Engineering & Contracting LLC',
        address: 'Level 14, Business Bay Tower, P.O. Box 48512, Dubai, UAE',
        tax_id_label: 'TRN / Tax Registration Number',
        tax_id_value: '100234567800003',
        invoice_title: 'TAX INVOICE / فاتورة ضريبية',
      }));
      setCustomerConfig((prev: any) => ({
        ...prev,
        tax_id_label: 'Customer TRN',
        show_tax_id: true,
      }));
      setItemColumnsConfig([
        { key: 'index', label: '#', visible: true, width: '5%' },
        { key: 'description', label: moduleType === 'labour' ? 'Labour Trade Execution' : (moduleType === 'materials' ? 'Material / Equipment Description' : 'Discipline Turnkey Milestone'), visible: true, width: '45%' },
        { key: 'quantity', label: 'Qty', visible: true, width: '12%' },
        { key: 'unit_price', label: 'Rate (AED)', visible: true, width: '15%' },
        { key: 'total_amount', label: 'Amount (AED)', visible: true, width: '23%' },
      ]);
      setPaymentConfig((prev: any) => ({
        ...prev,
        bank_name: 'Emirates NBD',
        iban: 'AE070260001234567890123',
        swift_code: 'EBILAEADXXX',
        payment_terms: 'Payment due within 30 days. UAE VAT 5% Applicable in compliance with FTA regulations.',
      }));
    } else if (countryKey === 'US') {
      const usCountry = countries.find(c => c.country_code === 'US' || c.country_code === 'USA') || { country_id: 9 };
      const usCurrency = currencies.find(c => c.currency_code === 'USD') || { currency_id: 3 };
      setCountryId(usCountry.country_id);
      setCurrencyId(usCurrency.currency_id);
      setInvoiceType('commercial_invoice');
      setInvoicePrefix('INV-US');
      setHeaderConfig((prev: any) => ({
        ...prev,
        company_name: 'PMS Builder America Corp',
        address: '100 Wall Street, Suite 1200, New York, NY 10005, USA',
        tax_id_label: 'EIN / Federal Tax ID',
        tax_id_value: '12-3456789',
        invoice_title: 'COMMERCIAL INVOICE',
      }));
      setCustomerConfig((prev: any) => ({
        ...prev,
        tax_id_label: 'Customer Tax ID / Resale #',
        show_tax_id: true,
        show_shipping_address: true,
      }));
      setItemColumnsConfig([
        { key: 'index', label: '#', visible: true, width: '5%' },
        { key: 'item_code', label: 'Item / Task Code', visible: true, width: '15%' },
        { key: 'description', label: 'Description of Work', visible: true, width: '45%' },
        { key: 'quantity', label: 'Qty', visible: true, width: '10%' },
        { key: 'unit_price', label: 'Price ($)', visible: true, width: '12%' },
        { key: 'total_amount', label: 'Amount ($)', visible: true, width: '13%' },
      ]);
      setPaymentConfig((prev: any) => ({
        ...prev,
        bank_name: 'Chase Bank',
        account_number: '1234567890',
        swift_code: 'CHASUS33XXX',
        payment_terms: 'Net 30 Days. Wire / ACH payment instructions.',
      }));
    } else if (countryKey === 'UK') {
      const ukCountry = countries.find(c => c.country_code === 'GB' || c.country_code === 'UK') || { country_id: 8 };
      const ukCurrency = currencies.find(c => c.currency_code === 'GBP') || { currency_id: 278 };
      setCountryId(ukCountry.country_id);
      setCurrencyId(ukCurrency.currency_id);
      setInvoiceType('tax_invoice');
      setInvoicePrefix('INV-UK');
      setHeaderConfig((prev: any) => ({
        ...prev,
        company_name: 'PMS Construction UK Ltd',
        address: '30 St Mary Axe, London, EC3A 8EP, United Kingdom',
        tax_id_label: 'VAT Reg No',
        tax_id_value: 'GB 987 6543 21',
        invoice_title: 'VAT INVOICE',
      }));
      setCustomerConfig((prev: any) => ({
        ...prev,
        tax_id_label: 'Customer VAT Number',
        show_tax_id: true,
      }));
      setItemColumnsConfig([
        { key: 'index', label: '#', visible: true, width: '5%' },
        { key: 'description', label: 'Description of Goods / Services', visible: true, width: '45%' },
        { key: 'vat_rate', label: 'VAT Rate', visible: true, width: '12%' },
        { key: 'quantity', label: 'Qty', visible: true, width: '10%' },
        { key: 'unit_price', label: 'Net (£)', visible: true, width: '13%' },
        { key: 'total_amount', label: 'Total (£)', visible: true, width: '15%' },
      ]);
      setPaymentConfig((prev: any) => ({
        ...prev,
        bank_name: 'Barclays Bank UK',
        account_number: '12345678',
        ifsc_code: '20-00-00 (Sort Code)',
        iban: 'GB29BARC20000012345678',
        payment_terms: 'Due 30 days from date of invoice. In compliance with HMRC VAT rules.',
      }));
    }
  };

  // Drag & Drop Column Reordering Handlers
  const handleDragStart = (index: number) => {
    setDraggedIndex(index);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (targetIndex: number) => {
    if (draggedIndex === null || draggedIndex === targetIndex) return;
    const reordered = [...itemColumnsConfig];
    const [moved] = reordered.splice(draggedIndex, 1);
    reordered.splice(targetIndex, 0, moved);
    setItemColumnsConfig(reordered);
    setDraggedIndex(null);
  };

  const moveColumn = (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= itemColumnsConfig.length) return;
    const reordered = [...itemColumnsConfig];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);
    setItemColumnsConfig(reordered);
  };

  const addQuickColumn = (label: string, defaultWidth = '12%') => {
    const key = label.toLowerCase().replace(/[^a-z0-9]/g, '_');
    if (itemColumnsConfig.some(c => c.key === key)) return;
    setItemColumnsConfig([...itemColumnsConfig, { key, label, visible: true, width: defaultWidth }]);
  };

  // Drag & Drop Section Reordering Handlers (Mirrors Quotation Builder)
  const handleSectionDragStart = (index: number) => {
    setDraggedSectionIndex(index);
  };

  const handleSectionDragOver = (e: React.DragEvent, index?: number) => {
    e.preventDefault();
    if (index !== undefined && dragOverSectionIndex !== index) {
      setDragOverSectionIndex(index);
    }
  };

  const handleSectionDrop = (targetIndex: number) => {
    if (draggedSectionIndex === null || draggedSectionIndex === targetIndex) {
      setDraggedSectionIndex(null);
      setDragOverSectionIndex(null);
      return;
    }
    const reordered = [...sectionsConfig];
    const [moved] = reordered.splice(draggedSectionIndex, 1);
    reordered.splice(targetIndex, 0, moved);
    setSectionsConfig(reordered);
    setDraggedSectionIndex(null);
    setDragOverSectionIndex(null);
  };

  const moveSection = (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= sectionsConfig.length) return;
    const reordered = [...sectionsConfig];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);
    setSectionsConfig(reordered);
  };

  const toggleSectionVisibility = (index: number) => {
    const reordered = [...sectionsConfig];
    reordered[index] = { ...reordered[index], visible: !reordered[index].visible };
    setSectionsConfig(reordered);
  };

  const resetSectionsToDefault = () => {
    setSectionsConfig(DEFAULT_INVOICE_SECTIONS);
  };

  if (!isOpen) return null;

  const handleSave = async () => {
    if (!templateName.trim()) {
      alert('Template Name is required.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        template_name: templateName,
        country_id: Number(countryId),
        module_type: moduleType,
        document_type: documentType,
        design_style: designStyle,
        color_theme: colorTheme,
        primary_color: primaryColor,
        secondary_color: secondaryColor,
        accent_color: accentColor,
        header_bg: headerBg,
        table_header_bg: tableHeaderBg,
        highlight_color: highlightColor,
        footer_bg: footerBg,
        text_color: textColor,
        border_color: borderColor,
        page_size: pageSize,
        orientation: orientation,
        currency_id: currencyId ? Number(currencyId) : null,
        invoice_type: invoiceType,
        invoice_prefix: invoicePrefix,
        numbering_format: numberingFormat,
        header_config: headerConfig,
        customer_config: customerConfig,
        project_config: projectConfig,
        item_columns_config: itemColumnsConfig,
        payment_config: paymentConfig,
        footer_config: footerConfig,
        sections_config: sectionsConfig,
        is_default: isDefault,
        is_active: isActive,
      };

      let res: any;
      if (templateId) {
        res = await apiRequest(`/invoice-templates/${templateId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        res = await apiRequest('/invoice-templates', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }

      if (!res.success) {
        throw new Error(res.message || 'Failed to save template');
      }

      onSaved();
      onClose();
    } catch (err: any) {
      console.error('Error saving template:', err);
      alert(err.message || 'Failed to save template');
    } finally {
      setSaving(false);
    }
  };

  const selectedCurrency = currencies.find(c => c.currency_id === currencyId) || { symbol: '₹', currency_code: 'INR' };
  const curSym = selectedCurrency.symbol || '₹';

  const inputStyle = {
    width: '100%',
    padding: '0.55rem 0.75rem',
    borderRadius: '8px',
    border: '1px solid var(--input-border, #cbd5e1)',
    backgroundColor: 'var(--input-bg, #ffffff)',
    color: 'var(--input-text, #0f172a)',
    fontSize: '0.85rem',
  };

  const labelStyle = {
    display: 'block',
    fontSize: '0.82rem',
    fontWeight: 600,
    color: 'var(--text-primary, #334155)',
    marginBottom: '0.35rem',
  };

  if (!isOpen) return null;

  const content = (
    <div
      style={{
        width: '100%',
        maxWidth: isFullPage ? '100%' : (showSplitPreview || activeTab === 'preview' ? '1380px' : '980px'),
        height: isFullPage ? 'auto' : '90vh',
        minHeight: isFullPage ? '82vh' : undefined,
        backgroundColor: 'var(--bg-card, #ffffff)',
        borderRadius: '16px',
        display: 'flex',
        flexDirection: 'column',
        boxShadow: isFullPage ? '0 4px 20px rgba(0, 0, 0, 0.06)' : '0 25px 50px -12px rgba(0, 0, 0, 0.35)',
        border: '1px solid var(--border-color, #e2e8f0)',
        overflow: 'hidden',
        transition: 'max-width 0.2s ease',
        marginBottom: isFullPage ? '2rem' : 0,
      }}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Header */}
      <div
        style={{
          padding: '1.15rem 1.75rem',
          borderBottom: '1px solid var(--border-color, #e2e8f0)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: 'var(--bg-secondary, #f8fafc)',
          flexWrap: 'wrap',
          gap: '1rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
          {isFullPage && (
            <button
              type="button"
              onClick={onClose}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                padding: '0.5rem 0.85rem',
                borderRadius: '8px',
                border: '1px solid var(--border-color, #cbd5e1)',
                backgroundColor: 'var(--bg-card, #ffffff)',
                color: 'var(--text-primary, #0f172a)',
                fontSize: '0.84rem',
                fontWeight: 600,
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
              title="Return to Templates List"
            >
              <ArrowLeft size={16} /> Back
            </button>
          )}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-primary, #0f172a)' }}>
                {templateId ? 'Edit Invoice Template' : 'Design Dynamic Invoice Template'}
              </h2>
              <span style={{ fontSize: '0.72rem', fontWeight: 700, padding: '0.15rem 0.5rem', borderRadius: '12px', background: 'rgba(79, 70, 229, 0.15)', color: '#6366f1', textTransform: 'uppercase' }}>
                {moduleType} Module
              </span>
            </div>
            <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: 'var(--text-secondary, #64748b)' }}>
              Configure country-specific layout, government tax rules, currency symbols, and drag-and-drop table columns.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <button
            onClick={() => {
              if (activeTab !== 'preview') setPreviewMode('clean_preview');
              setActiveTab(activeTab === 'preview' ? 'columns' : 'preview');
            }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.45rem 0.85rem',
                borderRadius: '8px',
                border: '1px solid var(--border-color, #cbd5e1)',
                backgroundColor: activeTab === 'preview' ? '#4f46e5' : 'var(--bg-card, #ffffff)',
                color: activeTab === 'preview' ? '#ffffff' : 'var(--text-primary, #334155)',
                fontWeight: 600,
                fontSize: '0.82rem',
                cursor: 'pointer',
              }}
            >
              <Eye size={15} /> {activeTab === 'preview' ? 'Exit Preview' : 'Live A4 Preview'}
            </button>

            <button
              onClick={handleSave}
              disabled={saving}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                padding: '0.5rem 1.25rem',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: '#4f46e5',
                color: '#ffffff',
                fontWeight: 600,
                fontSize: '0.85rem',
                cursor: saving ? 'not-allowed' : 'pointer',
                boxShadow: '0 2px 8px rgba(79, 70, 229, 0.35)',
              }}
            >
              <Save size={16} /> {saving ? 'Saving...' : 'Save Template'}
            </button>

            <button
              onClick={onClose}
              style={{
                padding: '0.45rem',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: 'transparent',
                color: 'var(--text-secondary, #64748b)',
                cursor: 'pointer',
              }}
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Quick Country Government Presets Bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.65rem',
            padding: '0.55rem 1.75rem',
            backgroundColor: 'var(--bg-secondary, #f1f5f9)',
            borderBottom: '1px solid var(--border-color, #e2e8f0)',
            fontSize: '0.8rem',
            flexWrap: 'wrap',
          }}
        >
          <span style={{ fontWeight: 700, color: 'var(--text-secondary, #334155)', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
            <Globe size={14} color="#6366f1" /> Country Presets:
          </span>
          <button
            type="button"
            onClick={() => applyCountryPreset('IN')}
            style={{ padding: '0.25rem 0.65rem', borderRadius: '6px', border: '1px solid var(--border-color, #cbd5e1)', background: 'var(--bg-card, #ffffff)', color: 'var(--text-primary, #0f172a)', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.3rem' }}
          >
            🇮🇳 India GST
          </button>
          <button
            type="button"
            onClick={() => applyCountryPreset('UAE')}
            style={{ padding: '0.25rem 0.65rem', borderRadius: '6px', border: '1px solid var(--border-color, #cbd5e1)', background: 'var(--bg-card, #ffffff)', color: 'var(--text-primary, #0f172a)', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.3rem' }}
          >
            🇦🇪 UAE VAT (5%)
          </button>
          <button
            type="button"
            onClick={() => applyCountryPreset('UK')}
            style={{ padding: '0.25rem 0.65rem', borderRadius: '6px', border: '1px solid var(--border-color, #cbd5e1)', background: 'var(--bg-card, #ffffff)', color: 'var(--text-primary, #0f172a)', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.3rem' }}
          >
            🇬🇧 UK VAT (HMRC)
          </button>
          <button
            type="button"
            onClick={() => applyCountryPreset('US')}
            style={{ padding: '0.25rem 0.65rem', borderRadius: '6px', border: '1px solid var(--border-color, #cbd5e1)', background: 'var(--bg-card, #ffffff)', color: 'var(--text-primary, #0f172a)', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.3rem' }}
          >
            🇺🇸 US Commercial (EIN)
          </button>
        </div>

        {/* Tab Navigation */}
        <div
          className="no-scrollbar"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: '0.35rem',
            padding: '0.5rem 1.25rem',
            borderBottom: '1px solid var(--border-color, #e2e8f0)',
            backgroundColor: 'var(--bg-secondary, #f8fafc)',
            overflowX: 'auto',
            scrollbarWidth: 'none',
            msOverflowStyle: 'none',
            WebkitOverflowScrolling: 'touch',
          }}
        >
          {[
            { id: 'basic', label: 'Basic Setup', icon: Layout },
            { id: 'sections', label: 'Section Layout', icon: Layers },
            { id: 'header', label: 'Header & Tax ID', icon: Building2 },
            { id: 'customer', label: 'Customer Fields', icon: User },
            { id: 'columns', label: 'Table Columns', icon: FileText },
            { id: 'payment', label: 'Bank & Payment', icon: CreditCard },
            { id: 'footer', label: 'Footer & Signatory', icon: ShieldCheck },
            { id: 'preview', label: 'Live A4 Preview', icon: Eye },
          ].map((tab) => {
            const Icon = tab.icon;
            const isTabActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  padding: '0.45rem 0.75rem',
                  borderRadius: '6px',
                  border: isTabActive ? '1px solid #4f46e5' : '1px solid transparent',
                  backgroundColor: isTabActive ? '#4f46e5' : 'transparent',
                  color: isTabActive ? '#ffffff' : 'var(--text-secondary, #64748b)',
                  fontWeight: isTabActive ? 600 : 500,
                  fontSize: '0.82rem',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  transition: 'all 0.15s ease',
                }}
              >
                <Icon size={14} color={isTabActive ? '#ffffff' : 'currentColor'} />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Modal Body / Tab Content */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '1.5rem', backgroundColor: activeTab === 'preview' ? 'var(--bg-primary, #f1f5f9)' : 'var(--bg-card, #ffffff)' }}>
          <div style={activeTab !== 'preview' && showSplitPreview ? { display: 'grid', gridTemplateColumns: 'minmax(400px, 1fr) 460px', gap: '1.5rem', alignItems: 'start' } : undefined}>
          <div>
          {/* TAB 1: BASIC SETUP */}
          {activeTab === 'basic' && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.25rem' }}>
              <div style={{ gridColumn: 'span 2' }}>
                <label style={labelStyle}>
                  Template Name *
                </label>
                <input
                  type="text"
                  value={templateName}
                  onChange={(e) => setTemplateName(e.target.value)}
                  placeholder="e.g. UAE Tax Invoice (VAT Standard) or India Labour Invoice"
                  style={inputStyle}
                />
              </div>

              {/* Document Category / Purpose */}
              <div style={{ gridColumn: 'span 2' }}>
                <label style={labelStyle}>Document Category & Purpose *</label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.75rem', marginTop: '0.25rem' }}>
                  {[
                    { id: 'invoice', label: 'Tax / Commercial Invoice', desc: 'Official customer billing with line items & tax authority compliance', prefix: 'INV', title: 'TAX INVOICE' },
                    { id: 'demand', label: 'Payment Demand Note', desc: 'Milestone payment request with inspection & certification', prefix: 'DMD', title: 'PAYMENT DEMAND NOTE' },
                    { id: 'receipt', label: 'Receipt Voucher', desc: 'Payment confirmation voucher with settlement breakdown', prefix: 'RCP', title: 'RECEIPT VOUCHER' },
                  ].map(doc => {
                    const isSel = documentType === doc.id;
                    return (
                      <div
                        key={doc.id}
                        onClick={() => {
                          setDocumentType(doc.id as any);
                          if (!templateId) {
                            setInvoicePrefix(`${doc.prefix}-${countryId === 1 ? 'IN' : 'UAE'}`);
                            setHeaderConfig({ ...headerConfig, invoice_title: doc.title });
                          }
                        }}
                        style={{
                          border: isSel ? '2px solid #4f46e5' : '1px solid var(--border-color, #cbd5e1)',
                          backgroundColor: isSel ? 'rgba(79, 70, 229, 0.06)' : 'var(--bg-card, #ffffff)',
                          borderRadius: '8px',
                          padding: '0.75rem',
                          cursor: 'pointer',
                          transition: 'all 0.15s ease',
                        }}
                      >
                        <div style={{ fontWeight: 700, fontSize: '0.85rem', color: isSel ? '#4f46e5' : 'var(--text-primary, #0f172a)' }}>
                          {doc.label}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary, #64748b)', marginTop: '0.2rem' }}>
                          {doc.desc}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Visual Design Style */}
              <div style={{ gridColumn: 'span 2' }}>
                <label style={labelStyle}>Visual Design Style *</label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.65rem', marginTop: '0.25rem' }}>
                  {[
                    { id: 'classic_corporate', label: 'Classic Corporate Invoice', desc: 'Top bar, framed 2-column boxes, traditional formal layout' },
                    { id: 'modern_professional', label: 'Modern Professional Invoice', desc: 'Full-width colored header banner & clean contemporary grid' },
                    { id: 'minimal_clean', label: 'Minimal Clean Invoice', desc: 'Generous whitespace, hairline rules, editorial typography' },
                    { id: 'premium_business', label: 'Premium Business Invoice', desc: 'Executive dark-gold banner with luxury accent border' },
                    { id: 'construction', label: 'Construction Invoice', desc: 'Left vertical accent stripe & field-ready boxed grid' },
                    { id: 'tax_gst', label: 'Tax Invoice (GST)', desc: 'Tax-compliance header box with prominent GSTIN/TRN callout' },
                    { id: 'detailed_service', label: 'Detailed Service Invoice', desc: 'High-density service breakdown with billing period metadata' },
                    { id: 'elegant_colored', label: 'Elegant Colored Invoice', desc: 'Soft tinted header card with rich accent borders' },
                  ].map(st => {
                    const isSel = designStyle === st.id;
                    return (
                      <div
                        key={st.id}
                        onClick={() => setDesignStyle(st.id as any)}
                        style={{
                          border: isSel ? '2px solid #4f46e5' : '1px solid var(--border-color, #cbd5e1)',
                          backgroundColor: isSel ? 'rgba(79, 70, 229, 0.06)' : 'var(--bg-card, #ffffff)',
                          borderRadius: '8px',
                          padding: '0.75rem',
                          cursor: 'pointer',
                          transition: 'all 0.15s ease',
                        }}
                      >
                        <div style={{ fontWeight: 700, fontSize: '0.84rem', color: isSel ? '#4f46e5' : 'var(--text-primary, #0f172a)' }}>
                          {st.label}
                        </div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary, #64748b)', marginTop: '0.2rem' }}>
                          {st.desc}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Color Theme Palette & Custom Branding */}
              <div style={{ gridColumn: 'span 2' }}>
                <label style={labelStyle}>Color Theme Palette & Accent Branding *</label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '0.6rem', marginTop: '0.25rem' }}>
                  {COLOR_PALETTES.map(pal => {
                    const isSel = colorTheme === pal.id;
                    return (
                      <div
                        key={pal.id}
                        onClick={() => selectColorPalette(pal)}
                        style={{
                          border: isSel ? '2px solid #4f46e5' : '1px solid var(--border-color, #cbd5e1)',
                          backgroundColor: isSel ? 'rgba(79, 70, 229, 0.06)' : 'var(--bg-card, #ffffff)',
                          borderRadius: '8px',
                          padding: '0.6rem',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.5rem',
                          transition: 'all 0.15s ease',
                        }}
                      >
                        <div style={{ display: 'flex', gap: '2px', alignItems: 'center' }}>
                          <span style={{ width: '12px', height: '12px', borderRadius: '50%', backgroundColor: pal.primary, border: '1px solid rgba(0,0,0,0.1)' }} />
                          <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: pal.secondary }} />
                        </div>
                        <span style={{ fontSize: '0.76rem', fontWeight: 700, color: isSel ? '#4f46e5' : 'var(--text-primary, #0f172a)' }}>
                          {pal.name}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* Custom Color Pickers */}
                <div style={{ display: 'flex', gap: '1.25rem', marginTop: '0.85rem', padding: '0.75rem 1rem', background: 'var(--bg-secondary, #f8fafc)', borderRadius: '8px', border: '1px solid var(--border-color, #e2e8f0)', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <label style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-secondary, #64748b)' }}>Primary Color:</label>
                    <input
                      type="color"
                      value={primaryColor}
                      onChange={(e) => { setPrimaryColor(e.target.value); setColorTheme('custom'); }}
                      style={{ width: '28px', height: '28px', borderRadius: '6px', border: 'none', cursor: 'pointer', padding: 0 }}
                    />
                    <input
                      type="text"
                      value={primaryColor}
                      onChange={(e) => { setPrimaryColor(e.target.value); setColorTheme('custom'); }}
                      style={{ width: '75px', fontSize: '0.75rem', fontFamily: 'monospace', padding: '0.2rem 0.4rem', borderRadius: '4px', border: '1px solid #cbd5e1' }}
                    />
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <label style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-secondary, #64748b)' }}>Secondary Color:</label>
                    <input
                      type="color"
                      value={secondaryColor}
                      onChange={(e) => { setSecondaryColor(e.target.value); setColorTheme('custom'); }}
                      style={{ width: '28px', height: '28px', borderRadius: '6px', border: 'none', cursor: 'pointer', padding: 0 }}
                    />
                    <input
                      type="text"
                      value={secondaryColor}
                      onChange={(e) => { setSecondaryColor(e.target.value); setColorTheme('custom'); }}
                      style={{ width: '75px', fontSize: '0.75rem', fontFamily: 'monospace', padding: '0.2rem 0.4rem', borderRadius: '4px', border: '1px solid #cbd5e1' }}
                    />
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <label style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-secondary, #64748b)' }}>Accent Tint:</label>
                    <input
                      type="color"
                      value={accentColor}
                      onChange={(e) => { setAccentColor(e.target.value); setColorTheme('custom'); }}
                      style={{ width: '28px', height: '28px', borderRadius: '6px', border: 'none', cursor: 'pointer', padding: 0 }}
                    />
                    <input
                      type="text"
                      value={accentColor}
                      onChange={(e) => { setAccentColor(e.target.value); setColorTheme('custom'); }}
                      style={{ width: '75px', fontSize: '0.75rem', fontFamily: 'monospace', padding: '0.2rem 0.4rem', borderRadius: '4px', border: '1px solid #cbd5e1' }}
                    />
                  </div>
                </div>
              </div>

              <div>
                <label style={labelStyle}>
                  Governing Country *
                </label>
                <select
                  value={countryId}
                  onChange={(e) => setCountryId(Number(e.target.value))}
                  style={inputStyle}
                >
                  {countries.map((c) => (
                    <option key={c.country_id} value={c.country_id}>
                      {c.country_name} ({c.country_code})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label style={labelStyle}>
                  Module Target *
                </label>
                <select
                  value={moduleType}
                  onChange={(e) => setModuleType(e.target.value as any)}
                  style={inputStyle}
                >
                  <option value="discipline">Discipline (Milestone Scope & WBS)</option>
                  <option value="labour">Labour (Trades, Hours & Workforce)</option>
                  <option value="materials">Materials (Items, UOM & Supplies)</option>
                  <option value="all">All Modules (Universal Combined)</option>
                </select>
              </div>

              <div>
                <label style={labelStyle}>
                  Default Billing Currency
                </label>
                <select
                  value={currencyId || ''}
                  onChange={(e) => setCurrencyId(e.target.value ? Number(e.target.value) : null)}
                  style={inputStyle}
                >
                  <option value="">-- Match Project / Customer Currency --</option>
                  {currencies.map((cur) => (
                    <option key={cur.currency_id} value={cur.currency_id}>
                      {cur.currency_code} ({cur.symbol}) - {cur.currency_name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label style={labelStyle}>
                  Invoice Document Type
                </label>
                <select
                  value={invoiceType}
                  onChange={(e) => setInvoiceType(e.target.value as any)}
                  style={inputStyle}
                >
                  <option value="tax_invoice">Tax Invoice (Official Tax Authority Format)</option>
                  <option value="commercial_invoice">Commercial Invoice (Business Billing)</option>
                  <option value="standard_invoice">Standard Progress Invoice</option>
                </select>
              </div>

              <div>
                <label style={labelStyle}>
                  Invoice Number Prefix
                </label>
                <input
                  type="text"
                  value={invoicePrefix}
                  onChange={(e) => setInvoicePrefix(e.target.value)}
                  placeholder="e.g. INV-UAE, INV-IN-LAB, INV-DISC"
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={labelStyle}>
                  Numbering Pattern
                </label>
                <input
                  type="text"
                  value={numberingFormat}
                  onChange={(e) => setNumberingFormat(e.target.value)}
                  placeholder="{PREFIX}-{YYYY}-{SEQ}"
                  style={inputStyle}
                />
              </div>

              <div style={{ display: 'flex', gap: '2rem', gridColumn: 'span 2', marginTop: '0.5rem' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary, #334155)' }}>
                  <input
                    type="checkbox"
                    checked={isDefault}
                    onChange={(e) => setIsDefault(e.target.checked)}
                    style={{ width: '16px', height: '16px', accentColor: '#4f46e5' }}
                  />
                  Set as Default Template for this Country & Module
                </label>

                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary, #334155)' }}>
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    style={{ width: '16px', height: '16px', accentColor: '#4f46e5' }}
                  />
                  Active (Available for Invoice Generation)
                </label>
              </div>
            </div>
          )}

          {/* TAB: SECTION LAYOUT (DRAG & DROP REORDERING) */}
          {activeTab === 'sections' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 700, color: 'var(--text-primary, #1e293b)' }}>
                    Invoice Sections Structure & Drag & Drop Sequence
                  </h3>
                  <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: 'var(--text-secondary, #64748b)' }}>
                    Drag cards by the handle or use arrows to change the vertical layout sequence of your invoice. Toggle visibility or enable letterhead stationery mode.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={resetSectionsToDefault}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    padding: '0.45rem 0.85rem',
                    borderRadius: '6px',
                    border: '1px solid var(--border-color, #cbd5e1)',
                    backgroundColor: 'var(--bg-card, #ffffff)',
                    color: 'var(--text-secondary, #475569)',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                  title="Reset to default sequence"
                >
                  <RotateCcw size={14} /> Reset Sequence
                </button>
              </div>

              {/* Pre-printed Letterhead & Stationery Paper Quick Controls */}
              <div
                style={{
                  backgroundColor: 'rgba(79, 70, 229, 0.05)',
                  border: '1px solid rgba(79, 70, 229, 0.25)',
                  borderRadius: '10px',
                  padding: '1rem 1.25rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.75rem',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Printer size={16} color="#4f46e5" />
                  <span style={{ fontSize: '0.88rem', fontWeight: 700, color: '#312e81' }}>
                    Pre-Printed Letterhead Stationery Settings (Print Middle Details Only)
                  </span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1rem' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary, #1e293b)', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={headerConfig.show_header === false}
                        onChange={(e) => setHeaderConfig({ ...headerConfig, show_header: !e.target.checked })}
                        style={{ width: '16px', height: '16px', accentColor: '#4f46e5' }}
                      />
                      Pre-printed Letterhead Paper (Hide Header on Print)
                    </label>
                    {headerConfig.show_header === false && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginLeft: '1.5rem' }}>
                        <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary, #64748b)' }}>Top Spacing:</span>
                        <input
                          type="number"
                          min={10}
                          max={150}
                          value={headerConfig.letterhead_top_margin_mm || 45}
                          onChange={(e) => setHeaderConfig({ ...headerConfig, letterhead_top_margin_mm: Number(e.target.value) })}
                          style={{ width: '70px', padding: '0.25rem 0.5rem', borderRadius: '4px', border: '1px solid #cbd5e1', fontSize: '0.8rem', textAlign: 'center' }}
                        />
                        <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary, #64748b)' }}>mm</span>
                      </div>
                    )}
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary, #1e293b)', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={footerConfig.show_footer === false}
                        onChange={(e) => setFooterConfig({ ...footerConfig, show_footer: !e.target.checked })}
                        style={{ width: '16px', height: '16px', accentColor: '#4f46e5' }}
                      />
                      Pre-printed Stationery Footer (Hide Footer on Print)
                    </label>
                    {footerConfig.show_footer === false && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginLeft: '1.5rem' }}>
                        <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary, #64748b)' }}>Bottom Spacing:</span>
                        <input
                          type="number"
                          min={10}
                          max={120}
                          value={footerConfig.letterhead_bottom_margin_mm || 30}
                          onChange={(e) => setFooterConfig({ ...footerConfig, letterhead_bottom_margin_mm: Number(e.target.value) })}
                          style={{ width: '70px', padding: '0.25rem 0.5rem', borderRadius: '4px', border: '1px solid #cbd5e1', fontSize: '0.8rem', textAlign: 'center' }}
                        />
                        <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary, #64748b)' }}>mm</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Draggable Section List Cards */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                {sectionsConfig.map((sec, idx) => {
                  const isDraggingThis = draggedSectionIndex === idx;
                  const isDropTarget = dragOverSectionIndex === idx;
                  return (
                    <div
                      key={sec.id || idx}
                      draggable
                      onDragStart={() => handleSectionDragStart(idx)}
                      onDragOver={(e) => handleSectionDragOver(e, idx)}
                      onDrop={() => handleSectionDrop(idx)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.85rem',
                        padding: '0.85rem 1rem',
                        borderRadius: '10px',
                        backgroundColor: isDraggingThis
                          ? 'rgba(79, 70, 229, 0.12)'
                          : isDropTarget
                          ? 'rgba(79, 70, 229, 0.06)'
                          : 'var(--bg-secondary, #f8fafc)',
                        border: isDropTarget ? '2px dashed #4f46e5' : '1px solid var(--border-color, #e2e8f0)',
                        boxShadow: isDraggingThis ? '0 10px 15px -3px rgba(0, 0, 0, 0.1)' : 'none',
                        transition: 'all 0.15s ease',
                        opacity: sec.visible ? 1 : 0.6,
                      }}
                    >
                      {/* Drag Handle */}
                      <div
                        style={{ cursor: 'grab', color: 'var(--text-muted, #94a3b8)', display: 'flex', alignItems: 'center' }}
                        title="Drag to change section order"
                      >
                        <GripVertical size={18} />
                      </div>

                      {/* Move Up & Down Arrows */}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                        <button
                          type="button"
                          onClick={() => moveSection(idx, 'up')}
                          disabled={idx === 0}
                          style={{
                            border: 'none',
                            background: 'transparent',
                            padding: '1px',
                            cursor: idx === 0 ? 'default' : 'pointer',
                            color: idx === 0 ? 'var(--text-muted, #cbd5e1)' : 'var(--text-secondary, #64748b)',
                          }}
                          title="Move Section Up"
                        >
                          <ChevronUp size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveSection(idx, 'down')}
                          disabled={idx === sectionsConfig.length - 1}
                          style={{
                            border: 'none',
                            background: 'transparent',
                            padding: '1px',
                            cursor: idx === sectionsConfig.length - 1 ? 'default' : 'pointer',
                            color: idx === sectionsConfig.length - 1 ? 'var(--text-muted, #cbd5e1)' : 'var(--text-secondary, #64748b)',
                          }}
                          title="Move Section Down"
                        >
                          <ChevronDown size={15} />
                        </button>
                      </div>

                      {/* Sequence Badge */}
                      <div
                        style={{
                          width: '26px',
                          height: '26px',
                          borderRadius: '50%',
                          backgroundColor: '#4f46e5',
                          color: '#ffffff',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '0.78rem',
                          fontWeight: 700,
                        }}
                      >
                        {idx + 1}
                      </div>

                      {/* Section Info */}
                      <div style={{ flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                          <span style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--text-primary, #0f172a)' }}>
                            {sec.title}
                          </span>
                          {sec.type === 'header' && headerConfig.show_header === false && (
                            <span style={{ padding: '0.15rem 0.5rem', borderRadius: '12px', fontSize: '0.7rem', fontWeight: 600, backgroundColor: 'rgba(234, 88, 12, 0.15)', color: '#ea580c' }}>
                              Pre-printed Letterhead Active ({headerConfig.letterhead_top_margin_mm || 45} mm Space)
                            </span>
                          )}
                          {(sec.type === 'terms_footer' || sec.type === 'signatory') && footerConfig.show_footer === false && (
                            <span style={{ padding: '0.15rem 0.5rem', borderRadius: '12px', fontSize: '0.7rem', fontWeight: 600, backgroundColor: 'rgba(234, 88, 12, 0.15)', color: '#ea580c' }}>
                              Stationery Footer Active ({footerConfig.letterhead_bottom_margin_mm || 30} mm Space)
                            </span>
                          )}
                          {!sec.visible && (
                            <span style={{ padding: '0.15rem 0.5rem', borderRadius: '12px', fontSize: '0.7rem', fontWeight: 600, backgroundColor: 'rgba(100, 116, 139, 0.15)', color: '#64748b' }}>
                              Hidden from Invoice
                            </span>
                          )}
                        </div>
                        {sec.description && (
                          <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary, #64748b)', marginTop: '0.2rem' }}>
                            {sec.description}
                          </div>
                        )}
                      </div>

                      {/* Eye Visibility Toggle */}
                      <button
                        type="button"
                        onClick={() => toggleSectionVisibility(idx)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.3rem',
                          padding: '0.4rem 0.65rem',
                          borderRadius: '6px',
                          border: '1px solid var(--border-color, #cbd5e1)',
                          backgroundColor: sec.visible ? 'var(--bg-card, #ffffff)' : 'rgba(239, 68, 68, 0.1)',
                          color: sec.visible ? '#4f46e5' : '#ef4444',
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                        title={sec.visible ? 'Click to hide section' : 'Click to make section visible'}
                      >
                        {sec.visible ? <Eye size={14} /> : <EyeOff size={14} />}
                        {sec.visible ? 'Visible' : 'Hidden'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 2: HEADER & COMPANY TAX ID */}
          {activeTab === 'header' && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.25rem' }}>
              {/* Pre-printed Letterhead Paper Mode Controls */}
              <div
                style={{
                  gridColumn: 'span 2',
                  backgroundColor: headerConfig.show_header === false ? 'rgba(234, 88, 12, 0.08)' : 'rgba(79, 70, 229, 0.04)',
                  border: headerConfig.show_header === false ? '1px solid rgba(234, 88, 12, 0.35)' : '1px solid rgba(79, 70, 229, 0.2)',
                  borderRadius: '10px',
                  padding: '1.1rem 1.25rem',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.75rem' }}>
                  <div>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-primary, #0f172a)', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={headerConfig.show_header !== false}
                        onChange={(e) => setHeaderConfig({ ...headerConfig, show_header: e.target.checked })}
                        style={{ width: '18px', height: '18px', accentColor: '#4f46e5' }}
                      />
                      <span>Print Digital Company Header on Invoices</span>
                    </label>
                    <p style={{ margin: '0.35rem 0 0 1.7rem', fontSize: '0.8rem', color: 'var(--text-secondary, #64748b)' }}>
                      {headerConfig.show_header !== false
                        ? 'Digital company logo, legal name, address, and tax registration will be printed on the paper.'
                        : 'Stationery Letterhead Mode Active: Digital header is removed. Middle invoice details start below the reserved top margin.'}
                    </p>
                  </div>

                  {headerConfig.show_header === false && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', backgroundColor: 'var(--bg-card, #ffffff)', padding: '0.5rem 0.85rem', borderRadius: '8px', border: '1px solid #fed7aa' }}>
                      <span style={{ fontSize: '0.8rem', fontWeight: 600, color: '#9a3412' }}>Top Letterhead Space:</span>
                      <input
                        type="number"
                        min={10}
                        max={150}
                        value={headerConfig.letterhead_top_margin_mm || 45}
                        onChange={(e) => setHeaderConfig({ ...headerConfig, letterhead_top_margin_mm: Number(e.target.value) })}
                        style={{ width: '65px', padding: '0.3rem', borderRadius: '4px', border: '1px solid #cbd5e1', fontSize: '0.82rem', textAlign: 'center', fontWeight: 700 }}
                      />
                      <span style={{ fontSize: '0.8rem', fontWeight: 600, color: '#9a3412' }}>mm</span>
                    </div>
                  )}
                </div>

                {headerConfig.show_header === false && (
                  <div style={{ marginTop: '0.75rem', padding: '0.5rem 0.75rem', borderRadius: '6px', backgroundColor: 'rgba(234, 88, 12, 0.1)', fontSize: '0.76rem', color: '#9a3412', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <AlertCircle size={15} />
                    <span>
                      <strong>Printing onto pre-printed stationery:</strong> Your physical paper already has the company logo and letterhead at the top. The software will leave <strong>{headerConfig.letterhead_top_margin_mm || 45} mm</strong> empty space so customer & line items begin cleanly beneath your paper header.
                    </span>
                  </div>
                )}
              </div>
              <div style={{ gridColumn: 'span 2', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', padding: '0.65rem 0.85rem', backgroundColor: 'var(--bg-primary, #f8fafc)', border: '1px dashed var(--border-color, #cbd5e1)', borderRadius: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                  {(headerConfig.logo_base64 || companyResolved?.effective?.invoice_logo || companyResolved?.effective?.main_logo) ? (
                    <img
                      src={headerConfig.logo_base64 || companyResolved?.effective?.invoice_logo || companyResolved?.effective?.main_logo}
                      alt="Logo"
                      style={{ height: '38px', maxWidth: '85px', objectFit: 'contain', background: '#fff', padding: '2px', borderRadius: '4px' }}
                    />
                  ) : (
                    <Building2 size={22} color="#64748b" />
                  )}
                  <div>
                    <div style={{ fontSize: '0.78rem', fontWeight: 700 }}>Company Logo & Branding</div>
                    <div style={{ fontSize: '0.7rem', color: '#64748b' }}>Auto-synced from Settings → Company Profile</div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center' }}>
                  {companyResolved?.effective && (
                    <button
                      type="button"
                      onClick={() => {
                        const eff = companyResolved.effective;
                        setHeaderConfig({
                          ...headerConfig,
                          company_name: eff.company_name || headerConfig.company_name,
                          address: eff.full_address || eff.address || headerConfig.address,
                          contact: eff.phone || headerConfig.contact,
                          email: eff.email || headerConfig.email,
                          website: eff.website_url || headerConfig.website,
                          tax_id_value: eff.tax_reg_number || eff.gstin || headerConfig.tax_id_value,
                          pan_number: eff.pan || headerConfig.pan_number,
                          logo_base64: eff.invoice_logo || eff.main_logo || headerConfig.logo_base64 || '',
                        });
                      }}
                      style={{ padding: '0.35rem 0.65rem', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#fff', fontSize: '0.74rem', fontWeight: 600, cursor: 'pointer' }}
                    >
                      Sync Company Profile
                    </button>
                  )}
                  <label style={{ padding: '0.35rem 0.65rem', borderRadius: '6px', background: '#4f46e5', color: '#fff', fontSize: '0.74rem', fontWeight: 600, cursor: 'pointer' }}>
                    Upload Logo
                    <input
                      type="file"
                      accept="image/*"
                      hidden
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        const r = new FileReader();
                        r.onload = () => {
                          if (typeof r.result === 'string') setHeaderConfig({ ...headerConfig, logo_base64: r.result });
                        };
                        r.readAsDataURL(f);
                      }}
                    />
                  </label>
                </div>
              </div>

              <div style={{ gridColumn: 'span 2' }}>
                <label style={labelStyle}>
                  Company Name (Header Title)
                </label>
                <input
                  type="text"
                  value={headerConfig.company_name || ''}
                  onChange={(e) => setHeaderConfig({ ...headerConfig, company_name: e.target.value })}
                  style={inputStyle}
                />
              </div>

              <div style={{ gridColumn: 'span 2' }}>
                <label style={labelStyle}>
                  Registered Company Address
                </label>
                <input
                  type="text"
                  value={headerConfig.address || ''}
                  onChange={(e) => setHeaderConfig({ ...headerConfig, address: e.target.value })}
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={labelStyle}>
                  Tax Registration Label
                </label>
                <input
                  type="text"
                  value={headerConfig.tax_id_label || ''}
                  onChange={(e) => setHeaderConfig({ ...headerConfig, tax_id_label: e.target.value })}
                  placeholder="e.g. GSTIN, TRN, VAT Reg No, EIN"
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={labelStyle}>
                  Company Tax ID Number
                </label>
                <input
                  type="text"
                  value={headerConfig.tax_id_value || ''}
                  onChange={(e) => setHeaderConfig({ ...headerConfig, tax_id_value: e.target.value })}
                  placeholder="e.g. 09AAACP1234D1Z8 or 100234567800003"
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={labelStyle}>
                  Invoice Document Title
                </label>
                <input
                  type="text"
                  value={headerConfig.invoice_title || ''}
                  onChange={(e) => setHeaderConfig({ ...headerConfig, invoice_title: e.target.value })}
                  placeholder="TAX INVOICE / فاتورة ضريبية"
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={labelStyle}>
                  Corporate / PAN / Resale ID (Optional)
                </label>
                <input
                  type="text"
                  value={headerConfig.pan_number || ''}
                  onChange={(e) => setHeaderConfig({ ...headerConfig, pan_number: e.target.value })}
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={labelStyle}>
                  Phone Contact
                </label>
                <input
                  type="text"
                  value={headerConfig.contact || ''}
                  onChange={(e) => setHeaderConfig({ ...headerConfig, contact: e.target.value })}
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={labelStyle}>
                  Billing Email
                </label>
                <input
                  type="text"
                  value={headerConfig.email || ''}
                  onChange={(e) => setHeaderConfig({ ...headerConfig, email: e.target.value })}
                  style={inputStyle}
                />
              </div>
            </div>
          )}

          {/* TAB 3: CUSTOMER & PROJECT FIELDS */}
          {activeTab === 'customer' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
              <div>
                <h3 style={{ margin: '0 0 0.75rem', fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary, #1e293b)' }}>
                  Customer Details Visibility
                </h3>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem', color: 'var(--text-primary, #334155)' }}>
                    <input
                      type="checkbox"
                      checked={customerConfig.show_customer_name !== false}
                      onChange={(e) => setCustomerConfig({ ...customerConfig, show_customer_name: e.target.checked })}
                      style={{ width: '16px', height: '16px', accentColor: '#4f46e5' }}
                    />
                    Customer Name
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem', color: 'var(--text-primary, #334155)' }}>
                    <input
                      type="checkbox"
                      checked={customerConfig.show_billing_address !== false}
                      onChange={(e) => setCustomerConfig({ ...customerConfig, show_billing_address: e.target.checked })}
                      style={{ width: '16px', height: '16px', accentColor: '#4f46e5' }}
                    />
                    Billing Address
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem', color: 'var(--text-primary, #334155)' }}>
                    <input
                      type="checkbox"
                      checked={customerConfig.show_tax_id !== false}
                      onChange={(e) => setCustomerConfig({ ...customerConfig, show_tax_id: e.target.checked })}
                      style={{ width: '16px', height: '16px', accentColor: '#4f46e5' }}
                    />
                    Customer Tax Registration (GSTIN/TRN/VAT)
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem', color: 'var(--text-primary, #334155)' }}>
                    <input
                      type="checkbox"
                      checked={customerConfig.show_contact !== false}
                      onChange={(e) => setCustomerConfig({ ...customerConfig, show_contact: e.target.checked })}
                      style={{ width: '16px', height: '16px', accentColor: '#4f46e5' }}
                    />
                    Phone & Email
                  </label>
                </div>
              </div>

              <div>
                <h3 style={{ margin: '0 0 0.75rem', fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary, #1e293b)' }}>
                  Project Details Visibility
                </h3>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem', color: 'var(--text-primary, #334155)' }}>
                    <input
                      type="checkbox"
                      checked={projectConfig.show_project_name !== false}
                      onChange={(e) => setProjectConfig({ ...projectConfig, show_project_name: e.target.checked })}
                      style={{ width: '16px', height: '16px', accentColor: '#4f46e5' }}
                    />
                    Project Name
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem', color: 'var(--text-primary, #334155)' }}>
                    <input
                      type="checkbox"
                      checked={projectConfig.show_project_code !== false}
                      onChange={(e) => setProjectConfig({ ...projectConfig, show_project_code: e.target.checked })}
                      style={{ width: '16px', height: '16px', accentColor: '#4f46e5' }}
                    />
                    Project Code
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem', color: 'var(--text-primary, #334155)' }}>
                    <input
                      type="checkbox"
                      checked={projectConfig.show_work_order_ref !== false}
                      onChange={(e) => setProjectConfig({ ...projectConfig, show_work_order_ref: e.target.checked })}
                      style={{ width: '16px', height: '16px', accentColor: '#4f46e5' }}
                    />
                    Quotation / Contract Ref
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem', color: 'var(--text-primary, #334155)' }}>
                    <input
                      type="checkbox"
                      checked={projectConfig.show_billing_period !== false}
                      onChange={(e) => setProjectConfig({ ...projectConfig, show_billing_period: e.target.checked })}
                      style={{ width: '16px', height: '16px', accentColor: '#4f46e5' }}
                    />
                    Billing Period / Completion Dates
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: TABLE COLUMNS (DRAG & DROP REORDERING) */}
          {activeTab === 'columns' && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary, #1e293b)' }}>
                    Line Item Columns Order & Dimensions
                  </h3>
                  <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: 'var(--text-secondary, #64748b)' }}>
                    Drag columns by handle or use arrows to change print sequence. Checkbox toggles visibility.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setItemColumnsConfig([
                      ...itemColumnsConfig,
                      { key: `custom_${Date.now()}`, label: 'Custom Column', visible: true, width: '15%' },
                    ]);
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    padding: '0.45rem 0.85rem',
                    borderRadius: '6px',
                    border: '1px solid var(--border-color, #cbd5e1)',
                    backgroundColor: 'var(--bg-card, #ffffff)',
                    color: 'var(--text-primary, #0f172a)',
                    fontSize: '0.82rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  <Plus size={14} /> Add Custom Column
                </button>
              </div>

              {/* Quick Column Adder Chips */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary, #64748b)' }}>Quick Add:</span>
                {[
                  { label: 'HSN / SAC Code', width: '12%' },
                  { label: 'Unit / UOM', width: '10%' },
                  { label: 'Item Code', width: '12%' },
                  { label: 'Discount (%)', width: '10%' },
                  { label: 'VAT Rate (%)', width: '10%' },
                  { label: 'Task / Milestone Ref', width: '16%' },
                ].map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() => addQuickColumn(chip.label, chip.width)}
                    style={{
                      padding: '0.25rem 0.55rem',
                      borderRadius: '12px',
                      border: '1px solid var(--border-color, #cbd5e1)',
                      background: 'var(--bg-secondary, #f8fafc)',
                      fontSize: '0.74rem',
                      fontWeight: 600,
                      color: 'var(--text-primary, #475569)',
                      cursor: 'pointer',
                    }}
                  >
                    + {chip.label}
                  </button>
                ))}
              </div>

              {/* Drag and drop reorderable column cards */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                {itemColumnsConfig.map((col, idx) => (
                  <div
                    key={col.key || idx}
                    draggable
                    onDragStart={() => handleDragStart(idx)}
                    onDragOver={handleDragOver}
                    onDrop={() => handleDrop(idx)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.75rem',
                      padding: '0.65rem 0.85rem',
                      borderRadius: '8px',
                      backgroundColor: draggedIndex === idx ? 'rgba(79, 70, 229, 0.15)' : 'var(--bg-secondary, #f8fafc)',
                      border: '1px solid var(--border-color, #e2e8f0)',
                      transition: 'background-color 0.15s ease',
                    }}
                  >
                    {/* Drag Handle */}
                    <div style={{ cursor: 'grab', color: 'var(--text-muted, #94a3b8)', display: 'flex', alignItems: 'center' }} title="Drag to reorder">
                      <GripVertical size={16} />
                    </div>

                    {/* Move Up & Move Down Buttons */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1px' }}>
                      <button
                        type="button"
                        onClick={() => moveColumn(idx, 'up')}
                        disabled={idx === 0}
                        style={{ border: 'none', background: 'transparent', padding: 0, cursor: idx === 0 ? 'default' : 'pointer', color: idx === 0 ? 'var(--text-muted, #cbd5e1)' : 'var(--text-secondary, #64748b)' }}
                        title="Move Up"
                      >
                        <ChevronUp size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveColumn(idx, 'down')}
                        disabled={idx === itemColumnsConfig.length - 1}
                        style={{ border: 'none', background: 'transparent', padding: 0, cursor: idx === itemColumnsConfig.length - 1 ? 'default' : 'pointer', color: idx === itemColumnsConfig.length - 1 ? 'var(--text-muted, #cbd5e1)' : 'var(--text-secondary, #64748b)' }}
                        title="Move Down"
                      >
                        <ChevronDown size={14} />
                      </button>
                    </div>

                    {/* Visibility Checkbox */}
                    <input
                      type="checkbox"
                      checked={col.visible !== false}
                      onChange={(e) => {
                        const updated = [...itemColumnsConfig];
                        updated[idx].visible = e.target.checked;
                        setItemColumnsConfig(updated);
                      }}
                      style={{ width: '16px', height: '16px', accentColor: '#4f46e5' }}
                      title="Visible in PDF and invoice table"
                    />

                    {/* Label Input */}
                    <div style={{ flex: 1 }}>
                      <input
                        type="text"
                        value={col.label}
                        onChange={(e) => {
                          const updated = [...itemColumnsConfig];
                          updated[idx].label = e.target.value;
                          setItemColumnsConfig(updated);
                        }}
                        placeholder="Column Heading Label"
                        style={{
                          width: '100%',
                          padding: '0.45rem 0.65rem',
                          borderRadius: '6px',
                          border: '1px solid var(--input-border, #cbd5e1)',
                          fontSize: '0.82rem',
                          fontWeight: 600,
                          backgroundColor: 'var(--input-bg, #ffffff)',
                          color: 'var(--input-text, #0f172a)',
                        }}
                      />
                    </div>

                    {/* Width Input */}
                    <input
                      type="text"
                      value={col.width || '15%'}
                      onChange={(e) => {
                        const updated = [...itemColumnsConfig];
                        updated[idx].width = e.target.value;
                        setItemColumnsConfig(updated);
                      }}
                      placeholder="e.g. 20%"
                      style={{
                        width: '90px',
                        padding: '0.45rem 0.65rem',
                        borderRadius: '6px',
                        border: '1px solid var(--input-border, #cbd5e1)',
                        fontSize: '0.82rem',
                        textAlign: 'center',
                        backgroundColor: 'var(--input-bg, #ffffff)',
                        color: 'var(--input-text, #0f172a)',
                      }}
                      title="Column Width in %"
                    />

                    {/* Delete Column Button */}
                    <button
                      type="button"
                      onClick={() => {
                        setItemColumnsConfig(itemColumnsConfig.filter((_, i) => i !== idx));
                      }}
                      style={{
                        padding: '0.4rem',
                        borderRadius: '6px',
                        border: 'none',
                        backgroundColor: 'rgba(239, 68, 68, 0.15)',
                        color: '#ef4444',
                        cursor: 'pointer',
                      }}
                      title="Remove Column"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 5: BANK & PAYMENT DETAILS */}
          {activeTab === 'payment' && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.25rem' }}>
              <div>
                <label style={labelStyle}>
                  Bank Name
                </label>
                <input
                  type="text"
                  value={paymentConfig.bank_name || ''}
                  onChange={(e) => setPaymentConfig({ ...paymentConfig, bank_name: e.target.value })}
                  placeholder="e.g. Emirates NBD / HDFC Bank / Chase Bank"
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={labelStyle}>
                  Account Beneficiary Name
                </label>
                <input
                  type="text"
                  value={paymentConfig.account_name || ''}
                  onChange={(e) => setPaymentConfig({ ...paymentConfig, account_name: e.target.value })}
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={labelStyle}>
                  Account Number
                </label>
                <input
                  type="text"
                  value={paymentConfig.account_number || ''}
                  onChange={(e) => setPaymentConfig({ ...paymentConfig, account_number: e.target.value })}
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={labelStyle}>
                  IFSC / Sort Code
                </label>
                <input
                  type="text"
                  value={paymentConfig.ifsc_code || ''}
                  onChange={(e) => setPaymentConfig({ ...paymentConfig, ifsc_code: e.target.value })}
                  placeholder="e.g. HDFC0000123 or 20-00-00"
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={labelStyle}>
                  IBAN (International Bank Account No)
                </label>
                <input
                  type="text"
                  value={paymentConfig.iban || ''}
                  onChange={(e) => setPaymentConfig({ ...paymentConfig, iban: e.target.value })}
                  placeholder="e.g. AE070260001234567890123"
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={labelStyle}>
                  SWIFT / BIC Code
                </label>
                <input
                  type="text"
                  value={paymentConfig.swift_code || ''}
                  onChange={(e) => setPaymentConfig({ ...paymentConfig, swift_code: e.target.value })}
                  placeholder="e.g. EBILAEADXXX"
                  style={inputStyle}
                />
              </div>

              <div style={{ gridColumn: 'span 2' }}>
                <label style={labelStyle}>
                  Payment Terms / Instructions
                </label>
                <textarea
                  rows={2}
                  value={paymentConfig.payment_terms || ''}
                  onChange={(e) => setPaymentConfig({ ...paymentConfig, payment_terms: e.target.value })}
                  placeholder="Net 30 Days. Please transfer to the above account."
                  style={inputStyle}
                />
              </div>
            </div>
          )}

          {/* TAB 6: FOOTER & SIGNATORY */}
          {activeTab === 'footer' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              {/* Pre-printed Stationery Paper Footer Controls */}
              <div
                style={{
                  backgroundColor: footerConfig.show_footer === false ? 'rgba(234, 88, 12, 0.08)' : 'rgba(79, 70, 229, 0.04)',
                  border: footerConfig.show_footer === false ? '1px solid rgba(234, 88, 12, 0.35)' : '1px solid rgba(79, 70, 229, 0.2)',
                  borderRadius: '10px',
                  padding: '1.1rem 1.25rem',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.75rem' }}>
                  <div>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-primary, #0f172a)', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={footerConfig.show_footer !== false}
                        onChange={(e) => setFooterConfig({ ...footerConfig, show_footer: e.target.checked })}
                        style={{ width: '18px', height: '18px', accentColor: '#4f46e5' }}
                      />
                      <span>Print Terms & Authorized Signatory on Invoices</span>
                    </label>
                    <p style={{ margin: '0.35rem 0 0 1.7rem', fontSize: '0.8rem', color: 'var(--text-secondary, #64748b)' }}>
                      {footerConfig.show_footer !== false
                        ? 'Standard terms, conditions, closing thank-you note and signature box will be printed.'
                        : 'Stationery Footer Mode Active: Digital footer is omitted. An empty margin is reserved for your pre-printed stationery footer.'}
                    </p>
                  </div>

                  {footerConfig.show_footer === false && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', backgroundColor: 'var(--bg-card, #ffffff)', padding: '0.5rem 0.85rem', borderRadius: '8px', border: '1px solid #fed7aa' }}>
                      <span style={{ fontSize: '0.8rem', fontWeight: 600, color: '#9a3412' }}>Bottom Spacing:</span>
                      <input
                        type="number"
                        min={10}
                        max={120}
                        value={footerConfig.letterhead_bottom_margin_mm || 30}
                        onChange={(e) => setFooterConfig({ ...footerConfig, letterhead_bottom_margin_mm: Number(e.target.value) })}
                        style={{ width: '65px', padding: '0.3rem', borderRadius: '4px', border: '1px solid #cbd5e1', fontSize: '0.82rem', textAlign: 'center', fontWeight: 700 }}
                      />
                      <span style={{ fontSize: '0.8rem', fontWeight: 600, color: '#9a3412' }}>mm</span>
                    </div>
                  )}
                </div>

                {footerConfig.show_footer === false && (
                  <div style={{ marginTop: '0.75rem', padding: '0.5rem 0.75rem', borderRadius: '6px', backgroundColor: 'rgba(234, 88, 12, 0.1)', fontSize: '0.76rem', color: '#9a3412', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <AlertCircle size={15} />
                    <span>
                      <strong>Pre-printed stationery paper:</strong> Bottom terms and signatures will be omitted to leave <strong>{footerConfig.letterhead_bottom_margin_mm || 30} mm</strong> clear space on physical letterhead paper.
                    </span>
                  </div>
                )}
              </div>
              <div>
                <label style={labelStyle}>
                  Standard Terms and Conditions
                </label>
                <textarea
                  rows={4}
                  value={footerConfig.terms_and_conditions || ''}
                  onChange={(e) => setFooterConfig({ ...footerConfig, terms_and_conditions: e.target.value })}
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={labelStyle}>
                  Authorized Signatory Label
                </label>
                <input
                  type="text"
                  value={footerConfig.signatory_label || ''}
                  onChange={(e) => setFooterConfig({ ...footerConfig, signatory_label: e.target.value })}
                  placeholder="For Company Name\nAuthorized Signatory"
                  style={inputStyle}
                />
              </div>

              <div>
                <label style={labelStyle}>
                  Thank You / Closing Message
                </label>
                <input
                  type="text"
                  value={footerConfig.thank_you_message || ''}
                  onChange={(e) => setFooterConfig({ ...footerConfig, thank_you_message: e.target.value })}
                  style={inputStyle}
                />
              </div>
            </div>
          )}

          </div>{/* End Left Form Column */}

          {/* RIGHT COLUMN: IMMEDIATE LIVE INVOICE PREVIEW */}
          {activeTab !== 'preview' && showSplitPreview && (
            <div style={{ position: 'sticky', top: '0.25rem', backgroundColor: 'var(--bg-primary, #f1f5f9)', border: '1px solid var(--border-color, #e2e8f0)', borderRadius: '10px', padding: '0.9rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.65rem' }}>
                <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#4f46e5', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <Eye size={14} /> Immediate Live Preview
                </span>
                <button
                  type="button"
                  onClick={() => setShowSplitPreview(false)}
                  style={{ fontSize: '0.72rem', border: 'none', background: 'transparent', color: '#64748b', cursor: 'pointer' }}
                >
                  Hide
                </button>
              </div>
              <div style={{ background: '#ffffff', color: textColor, border: `1px solid ${borderColor}`, borderRadius: '6px', padding: '1rem', fontSize: '0.72rem', boxShadow: '0 4px 14px rgba(0,0,0,0.08)', display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                {/* Header */}
                {headerConfig.show_header !== false && (
                  <div style={{ background: designStyle.includes('modern') || designStyle === 'premium_business' ? headerBg : 'transparent', color: designStyle.includes('modern') || designStyle === 'premium_business' ? '#fff' : textColor, borderBottom: `2px solid ${primaryColor}`, padding: '0.6rem', borderRadius: '4px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'flex-start' }}>
                      {headerConfig.show_logo !== false && (headerConfig.logo_base64 || companyResolved?.effective?.invoice_logo || companyResolved?.effective?.main_logo) && (
                        <img src={headerConfig.logo_base64 || companyResolved?.effective?.invoice_logo || companyResolved?.effective?.main_logo} alt="Logo" style={{ maxHeight: '36px', maxWidth: '72px', objectFit: 'contain', background: '#fff', padding: '2px', borderRadius: '3px' }} />
                      )}
                      <div>
                        <div style={{ fontWeight: 800, fontSize: '0.9rem' }}>{headerConfig.company_name || companyResolved?.effective?.company_name || 'Company Name'}</div>
                        <div style={{ fontSize: '0.68rem', opacity: 0.85 }}>{headerConfig.address || companyResolved?.effective?.full_address || 'Company Address'}</div>
                        <div style={{ fontSize: '0.66rem', opacity: 0.85 }}>
                          {[headerConfig.contact && `Ph: ${headerConfig.contact}`, headerConfig.email && `Email: ${headerConfig.email}`].filter(Boolean).join(' • ')}
                        </div>
                        {headerConfig.tax_id_value && <div style={{ fontSize: '0.68rem', fontWeight: 700 }}>{headerConfig.tax_id_label || 'Tax ID'}: {headerConfig.tax_id_value}</div>}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontWeight: 900, fontSize: '0.88rem', color: designStyle.includes('modern') || designStyle === 'premium_business' ? '#fff' : primaryColor }}>{headerConfig.invoice_title || 'TAX INVOICE'}</div>
                      <div style={{ fontWeight: 700 }}>#{invoicePrefix}-2026-0001</div>
                    </div>
                  </div>
                )}

                {/* Customer & Project */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', background: accentColor, padding: '0.5rem', borderRadius: '4px' }}>
                  <div>
                    <div style={{ fontWeight: 700, color: primaryColor, fontSize: '0.66rem' }}>BILLED TO</div>
                    <div style={{ fontWeight: 700 }}>{customerConfig.show_name !== false ? 'Al Noor Construction LLC' : 'Customer'}</div>
                    {customerConfig.show_address !== false && <div style={{ fontSize: '0.66rem', color: '#475569' }}>Business Bay, Tower B</div>}
                    {customerConfig.show_tax_id !== false && <div style={{ fontSize: '0.66rem' }}>Tax ID: 1004567890</div>}
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontWeight: 700, color: primaryColor, fontSize: '0.66rem' }}>PROJECT</div>
                    <div style={{ fontWeight: 700 }}>PRJ-2026-001</div>
                    <div style={{ fontSize: '0.66rem', color: '#475569' }}>Date: {new Date().toLocaleDateString()}</div>
                  </div>
                </div>

                {/* Columns Preview */}
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.68rem' }}>
                  <thead>
                    <tr style={{ background: tableHeaderBg, color: '#fff' }}>
                      {itemColumnsConfig.filter((c) => c.visible).map((c) => (
                        <th key={c.key} style={{ padding: '0.35rem 0.4rem', textAlign: c.align || 'left' }}>{c.label}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    <tr style={{ borderBottom: `1px solid ${borderColor}` }}>
                      {itemColumnsConfig.filter((c) => c.visible).map((c, idx) => (
                        <td key={c.key} style={{ padding: '0.35rem 0.4rem', textAlign: c.align || 'left' }}>
                          {c.key === 'sr_no' ? '1' : c.key === 'description' ? 'Civil & Structural Works' : c.key === 'qty' ? '1' : idx === itemColumnsConfig.filter((x) => x.visible).length - 1 ? '50,000.00' : '50,000'}
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>

                {/* Totals */}
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <div style={{ width: '190px', fontSize: '0.7rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Subtotal:</span><span>50,000.00</span></div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Tax (5%):</span><span>2,500.00</span></div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, color: primaryColor, borderTop: `1px solid ${borderColor}`, paddingTop: '2px', marginTop: '2px' }}>
                      <span>Grand Total:</span><span>52,500.00</span>
                    </div>
                  </div>
                </div>

                {/* Bank & Footer */}
                {paymentConfig.show_bank_details !== false && (
                  <div style={{ fontSize: '0.66rem', background: footerBg, padding: '0.4rem', borderRadius: '4px', border: `1px solid ${borderColor}` }}>
                    <strong>Bank:</strong> {paymentConfig.bank_name || companyResolved?.bank?.bank_name || 'HDFC / Emirates NBD'} • <strong>A/C:</strong> {paymentConfig.account_number || companyResolved?.bank?.account_number || 'XXXX1234'}
                  </div>
                )}
                {footerConfig.show_footer !== false && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', fontSize: '0.64rem', color: '#64748b', borderTop: `1px solid ${borderColor}`, paddingTop: '0.4rem' }}>
                    <div style={{ maxWidth: '60%', whiteSpace: 'pre-line' }}>{footerConfig.terms_and_conditions}</div>
                    <div style={{ textAlign: 'right', fontWeight: 700, color: textColor, whiteSpace: 'pre-line' }}>{footerConfig.signatory_label}</div>
                  </div>
                )}
              </div>
            </div>
          )}
          </div>{/* End Split Grid Wrapper */}

          {/* TAB: LIVE A4 DOCUMENT PREVIEW WITH DRAG & DROP & LETTERHEAD */}
          {activeTab === 'preview' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', alignItems: 'center' }}>
              {/* Preview Control Toolbar */}
              <div
                style={{
                  width: '100%',
                  maxWidth: '820px',
                  backgroundColor: 'var(--bg-card, #ffffff)',
                  border: '1px solid var(--border-color, #e2e8f0)',
                  borderRadius: '10px',
                  padding: '0.75rem 1.25rem',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '0.75rem',
                  boxShadow: '0 1px 3px rgba(0, 0, 0, 0.05)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <button
                    type="button"
                    onClick={() => setPreviewMode('visual_drag')}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.35rem',
                      padding: '0.45rem 0.85rem',
                      borderRadius: '6px',
                      border: 'none',
                      backgroundColor: previewMode === 'visual_drag' ? '#4f46e5' : '#f1f5f9',
                      color: previewMode === 'visual_drag' ? '#ffffff' : '#475569',
                      fontSize: '0.8rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    <GripVertical size={14} /> Visual Drag & Reorder Mode
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewMode('clean_preview')}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.35rem',
                      padding: '0.45rem 0.85rem',
                      borderRadius: '6px',
                      border: 'none',
                      backgroundColor: previewMode === 'clean_preview' ? '#4f46e5' : '#f1f5f9',
                      color: previewMode === 'clean_preview' ? '#ffffff' : '#475569',
                      fontSize: '0.8rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    <Eye size={14} /> Clean Document Preview
                  </button>
                </div>

                {/* Quick Letterhead Toggles on Toolbar */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-primary, #1e293b)', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={headerConfig.show_header === false}
                      onChange={(e) => setHeaderConfig({ ...headerConfig, show_header: !e.target.checked })}
                      style={{ width: '15px', height: '15px', accentColor: '#4f46e5' }}
                    />
                    Pre-printed Letterhead ({headerConfig.letterhead_top_margin_mm || 45} mm)
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-primary, #1e293b)', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={footerConfig.show_footer === false}
                      onChange={(e) => setFooterConfig({ ...footerConfig, show_footer: !e.target.checked })}
                      style={{ width: '15px', height: '15px', accentColor: '#4f46e5' }}
                    />
                    Hide Footer ({footerConfig.letterhead_bottom_margin_mm || 30} mm)
                  </label>
                </div>
              </div>

              {/* A4 Paper Document Canvas */}
              <div
                style={{
                  width: '100%',
                  maxWidth: '820px',
                  backgroundColor: '#ffffff',
                  boxShadow: '0 4px 20px rgba(0, 0, 0, 0.08)',
                  borderRadius: '8px',
                  padding: '2.5rem',
                  border: '1px solid #cbd5e1',
                  color: '#0f172a',
                  fontFamily: 'system-ui, -apple-system, sans-serif',
                  boxSizing: 'border-box',
                }}
              >
                {sectionsConfig.map((sec, secIdx) => {
                  if (!sec.visible && previewMode === 'clean_preview') return null;
                  const isDragging = draggedSectionIndex === secIdx;
                  const isOver = dragOverSectionIndex === secIdx;

                  return (
                    <div
                      key={sec.id || secIdx}
                      draggable={previewMode === 'visual_drag'}
                      onDragStart={() => handleSectionDragStart(secIdx)}
                      onDragOver={(e) => handleSectionDragOver(e, secIdx)}
                      onDrop={() => handleSectionDrop(secIdx)}
                      style={{
                        marginBottom: '1.35rem',
                        position: 'relative',
                        border: previewMode === 'visual_drag' ? (isOver ? '2px dashed #4f46e5' : '1px dashed #cbd5e1') : 'none',
                        borderRadius: previewMode === 'visual_drag' ? '8px' : '0',
                        padding: previewMode === 'visual_drag' ? '0.75rem' : '0',
                        backgroundColor: previewMode === 'visual_drag' ? (isDragging ? 'rgba(79, 70, 229, 0.08)' : (isOver ? 'rgba(79, 70, 229, 0.04)' : (!sec.visible ? '#f8fafc' : 'transparent'))) : 'transparent',
                        opacity: !sec.visible ? 0.45 : 1,
                        transition: 'all 0.15s ease',
                      }}
                    >
                      {/* Floating Section Toolbar in visual_drag mode */}
                      {previewMode === 'visual_drag' && (
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.65rem', paddingBottom: '0.4rem', borderBottom: '1px solid #e2e8f0' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', cursor: 'grab' }}>
                            <GripVertical size={15} color="#6366f1" />
                            <span style={{ fontSize: '0.76rem', fontWeight: 800, color: '#334155', textTransform: 'uppercase' }}>
                              #{secIdx + 1} {sec.title}
                            </span>
                            {!sec.visible && <span style={{ fontSize: '0.7rem', color: '#ef4444', fontWeight: 700 }}>(HIDDEN)</span>}
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                            <button
                              type="button"
                              onClick={() => moveSection(secIdx, 'up')}
                              disabled={secIdx === 0}
                              style={{ border: 'none', background: '#f1f5f9', borderRadius: '4px', padding: '2px 4px', cursor: secIdx === 0 ? 'default' : 'pointer' }}
                              title="Move Section Up"
                            >
                              <ChevronUp size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveSection(secIdx, 'down')}
                              disabled={secIdx === sectionsConfig.length - 1}
                              style={{ border: 'none', background: '#f1f5f9', borderRadius: '4px', padding: '2px 4px', cursor: secIdx === sectionsConfig.length - 1 ? 'default' : 'pointer' }}
                              title="Move Section Down"
                            >
                              <ChevronDown size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleSectionVisibility(secIdx)}
                              style={{ border: 'none', background: sec.visible ? '#f1f5f9' : '#fee2e2', color: sec.visible ? '#334155' : '#ef4444', borderRadius: '4px', padding: '2px 6px', fontSize: '0.72rem', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '2px' }}
                              title={sec.visible ? 'Hide section' : 'Show section'}
                            >
                              {sec.visible ? <Eye size={13} /> : <EyeOff size={13} />}
                              {sec.visible ? 'Hide' : 'Show'}
                            </button>
                          </div>
                        </div>
                      )}

                      {/* RENDER SPECIFIC SECTION BODY */}
                      {sec.type === 'header' && (
                        headerConfig.show_header === false ? (
                          <div>
                            <div
                              style={{
                                minHeight: `${headerConfig.letterhead_top_margin_mm || 45}mm`,
                                border: '2px dashed #f97316',
                                borderRadius: '8px',
                                backgroundColor: 'rgba(249, 115, 22, 0.05)',
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'center',
                                justifyContent: 'center',
                                padding: '1.25rem',
                                textAlign: 'center',
                                boxSizing: 'border-box',
                              }}
                            >
                              <div style={{ fontSize: '0.86rem', fontWeight: 800, color: '#c2410c', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                <Printer size={16} /> PRE-PRINTED COMPANY LETTERHEAD RESERVED SPACE ({headerConfig.letterhead_top_margin_mm || 45} mm)
                              </div>
                              <div style={{ fontSize: '0.75rem', color: '#9a3412', marginTop: '0.25rem', maxWidth: '460px' }}>
                                Digital company header is removed. Middle details will print on physical company letterhead beneath your pre-printed branding.
                              </div>
                            </div>
                            {headerConfig.show_meta_inline !== false && (
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.65rem 1rem', backgroundColor: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0', marginTop: '0.75rem', fontSize: '0.82rem' }}>
                                <div>
                                  <span style={{ fontSize: '1rem', fontWeight: 900, color: '#4f46e5', textTransform: 'uppercase' }}>
                                    {headerConfig.invoice_title || 'TAX INVOICE'}
                                  </span>
                                  <span style={{ marginLeft: '0.75rem', fontWeight: 700, color: '#0f172a' }}>
                                    #{invoicePrefix}-2026-0001
                                  </span>
                                </div>
                                <div style={{ display: 'flex', gap: '1rem', color: '#475569', fontSize: '0.78rem' }}>
                                  <span>Date: <strong>26/11/2026</strong></span>
                                  <span>Due: <strong style={{ color: '#ef4444' }}>26/12/2026</strong></span>
                                  <span style={{ color: '#16a34a', fontWeight: 700, textTransform: 'uppercase' }}>{invoiceType.replace('_', ' ')}</span>
                                </div>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: `2px solid ${primaryColor}`, paddingBottom: '1.25rem', gap: '1rem' }}>
                            <div style={{ display: 'flex', gap: '0.85rem', alignItems: 'flex-start' }}>
                              {headerConfig.show_logo !== false && (headerConfig.logo_base64 || companyResolved?.effective?.invoice_logo || companyResolved?.effective?.main_logo) && (
                                <img
                                  src={headerConfig.logo_base64 || companyResolved?.effective?.invoice_logo || companyResolved?.effective?.main_logo}
                                  alt="Company Logo"
                                  style={{ maxHeight: '56px', maxWidth: '110px', objectFit: 'contain' }}
                                />
                              )}
                              <div>
                                <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#0f172a', letterSpacing: '-0.02em' }}>
                                  {headerConfig.company_name || companyResolved?.effective?.company_name || 'Company Name'}
                                </div>
                                <div style={{ fontSize: '0.82rem', color: '#475569', marginTop: '0.2rem', maxWidth: '380px' }}>
                                  {headerConfig.address || companyResolved?.effective?.full_address || 'Company Address Line'}
                                </div>
                                {(headerConfig.contact || headerConfig.email || headerConfig.website) && (
                                  <div style={{ fontSize: '0.76rem', color: '#475569', marginTop: '0.2rem' }}>
                                    {[
                                      headerConfig.contact ? `Ph: ${headerConfig.contact}` : '',
                                      headerConfig.email ? `Email: ${headerConfig.email}` : '',
                                      headerConfig.website || '',
                                    ].filter(Boolean).join(' • ')}
                                  </div>
                                )}
                                {headerConfig.tax_id_label && (
                                  <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#1e293b', marginTop: '0.3rem' }}>
                                    {headerConfig.tax_id_label}: <span style={{ color: primaryColor }}>{headerConfig.tax_id_value || 'PENDING-REG'}</span>
                                  </div>
                                )}
                                {headerConfig.pan_number && (
                                  <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
                                    PAN / Reg: {headerConfig.pan_number}
                                  </div>
                                )}
                              </div>
                            </div>

                            <div style={{ textAlign: 'right' }}>
                              <div style={{ fontSize: '1.3rem', fontWeight: 900, color: '#4f46e5', textTransform: 'uppercase' }}>
                                {headerConfig.invoice_title || 'TAX INVOICE'}
                              </div>
                              <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0f172a', marginTop: '0.25rem' }}>
                                #{invoicePrefix}-2026-0001
                              </div>
                              <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '0.2rem' }}>
                                Date: 26/11/2026
                              </div>
                              <div style={{ fontSize: '0.8rem', color: '#ef4444', fontWeight: 600 }}>
                                Due Date: 26/12/2026
                              </div>
                            </div>
                          </div>
                        )
                      )}

                      {sec.type === 'customer_project' && (
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem', backgroundColor: '#f8fafc', padding: '1rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                          <div>
                            <div style={{ fontSize: '0.72rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 800, marginBottom: '0.35rem' }}>
                              BILLED TO (CUSTOMER)
                            </div>
                            <div style={{ fontSize: '0.92rem', fontWeight: 800, color: '#0f172a' }}>
                              Sobha Realty & Contracting LLC
                            </div>
                            <div style={{ fontSize: '0.8rem', color: '#475569', marginTop: '0.2rem' }}>
                              Business Bay, Downtown, Dubai, UAE
                            </div>
                            {customerConfig.show_tax_id && (
                              <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#1e293b', marginTop: '0.35rem' }}>
                                {customerConfig.tax_id_label || 'Customer Tax ID'}: 100456789000003
                              </div>
                            )}
                          </div>

                          <div>
                            <div style={{ fontSize: '0.72rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 800, marginBottom: '0.35rem' }}>
                              PROJECT & CONTRACT DETAILS
                            </div>
                            <div style={{ fontSize: '0.88rem', fontWeight: 700, color: '#0f172a' }}>
                              Sobha Crystal Towers — Phase 2
                            </div>
                            <div style={{ fontSize: '0.78rem', color: '#475569', marginTop: '0.2rem' }}>
                              Project Code: PRJ-SOBHA-02 | Quotation Ref: QT-2026-0043
                            </div>
                            <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '0.2rem' }}>
                              Module Scope: <strong style={{ textTransform: 'uppercase', color: '#4f46e5' }}>{moduleType}</strong>
                            </div>
                          </div>
                        </div>
                      )}

                      {sec.type === 'items_table' && (
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                          <thead>
                            <tr style={{ backgroundColor: '#1e293b', color: '#ffffff' }}>
                              {itemColumnsConfig.filter(c => c.visible !== false).map((c) => (
                                <th
                                  key={c.key}
                                  style={{
                                    padding: '0.65rem 0.75rem',
                                    textAlign: c.key === 'quantity' || c.key === 'unit_price' || c.key === 'total_amount' ? 'right' : 'left',
                                    width: c.width || 'auto',
                                    fontSize: '0.8rem',
                                    fontWeight: 700,
                                  }}
                                >
                                  {c.label}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {[
                              moduleType === 'labour' ? {
                                desc: 'Masonry & Plastering Workforce Crew (4 Workers, 160 hrs)',
                                hsn: '9985',
                                qty: '160 hrs',
                                rate: `${curSym} 125.00`,
                                amt: `${curSym} 20,000.00`,
                              } : moduleType === 'materials' ? {
                                desc: 'Portland Pozzolana Cement Grade 53 (High Strength)',
                                hsn: '2523',
                                qty: '250 Bags',
                                rate: `${curSym} 380.00`,
                                amt: `${curSym} 95,000.00`,
                              } : {
                                desc: 'WBS Milestone: Architectural & Structural Fitout Framing (100% Verified)',
                                hsn: '9954',
                                qty: '1.00 Lot',
                                rate: `${curSym} 75,000.00`,
                                amt: `${curSym} 75,000.00`,
                              },
                              moduleType === 'labour' ? {
                                desc: 'Steel Reinforcement Crew Execution (2 Workers, 80 hrs)',
                                hsn: '9985',
                                qty: '80 hrs',
                                rate: `${curSym} 150.00`,
                                amt: `${curSym} 12,000.00`,
                              } : moduleType === 'materials' ? {
                                desc: 'Fe-500D TMT Rebars 16mm (Primary Structural Grade)',
                                hsn: '7214',
                                qty: '4.50 Tons',
                                rate: `${curSym} 55,000.00`,
                                amt: `${curSym} 247,500.00`,
                              } : {
                                desc: 'WBS Milestone: Electrical Conduit & Distribution Pre-Wiring',
                                hsn: '9954',
                                qty: '1.00 Lot',
                                rate: `${curSym} 35,000.00`,
                                amt: `${curSym} 35,000.00`,
                              }
                            ].map((row, rIdx) => (
                              <tr key={rIdx} style={{ borderBottom: '1px solid #e2e8f0' }}>
                                {itemColumnsConfig.filter(c => c.visible !== false).map((c) => {
                                  let val: any = '-';
                                  if (c.key === 'index') val = rIdx + 1;
                                  else if (c.key === 'description') val = row.desc;
                                  else if (c.key === 'hsn_sac' || c.key.includes('hsn')) val = row.hsn;
                                  else if (c.key === 'quantity' || c.key.includes('qty')) val = row.qty;
                                  else if (c.key === 'unit_price' || c.key.includes('rate')) val = row.rate;
                                  else if (c.key === 'total_amount' || c.key.includes('amount')) val = row.amt;
                                  else val = '—';

                                  return (
                                    <td
                                      key={c.key}
                                      style={{
                                        padding: '0.65rem 0.75rem',
                                        textAlign: c.key === 'quantity' || c.key === 'unit_price' || c.key === 'total_amount' ? 'right' : 'left',
                                        color: c.key === 'total_amount' ? '#0f172a' : '#334155',
                                        fontWeight: c.key === 'total_amount' ? 700 : 500,
                                      }}
                                    >
                                      {val}
                                    </td>
                                  );
                                })}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}

                      {sec.type === 'totals' && (
                        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                          <div style={{ width: '280px', display: 'flex', flexDirection: 'column', gap: '0.4rem', fontSize: '0.85rem' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', color: '#475569' }}>
                              <span>Subtotal:</span>
                              <span style={{ fontWeight: 600 }}>{curSym} 110,000.00</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', color: '#475569' }}>
                              <span>{headerConfig.tax_id_label?.includes('TRN') ? 'UAE VAT (5%):' : (headerConfig.tax_id_label?.includes('GST') ? 'CGST (9%) + SGST (9%):' : 'Government Tax:')}</span>
                              <span style={{ fontWeight: 600 }}>{curSym} 5,500.00</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '2px solid #0f172a', paddingTop: '0.45rem', fontSize: '1rem', fontWeight: 800, color: '#4f46e5' }}>
                              <span>Total Due:</span>
                              <span>{curSym} 115,500.00</span>
                            </div>
                          </div>
                        </div>
                      )}

                      {sec.type === 'bank_payment' && (
                        <div style={{ backgroundColor: '#f8fafc', padding: '0.9rem', borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '0.8rem' }}>
                          <div style={{ fontWeight: 800, textTransform: 'uppercase', color: '#1e293b', marginBottom: '0.35rem' }}>
                            BANK PAYMENT REMITTANCE INSTRUCTIONS
                          </div>
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.5rem', color: '#475569' }}>
                            <div>Bank: <strong>{paymentConfig.bank_name || 'N/A'}</strong></div>
                            <div>Account: <strong>{paymentConfig.account_number || 'N/A'}</strong></div>
                            {paymentConfig.ifsc_code && <div>IFSC / Sort: <strong>{paymentConfig.ifsc_code}</strong></div>}
                            {paymentConfig.iban && <div>IBAN: <strong>{paymentConfig.iban}</strong></div>}
                            {paymentConfig.swift_code && <div>SWIFT: <strong>{paymentConfig.swift_code}</strong></div>}
                          </div>
                          {paymentConfig.payment_terms && (
                            <div style={{ marginTop: '0.35rem', color: '#64748b', fontSize: '0.78rem' }}>
                              Terms: {paymentConfig.payment_terms}
                            </div>
                          )}
                        </div>
                      )}

                      {sec.type === 'terms_footer' && (
                        footerConfig.show_footer === false ? (
                          <div
                            style={{
                              minHeight: `${footerConfig.letterhead_bottom_margin_mm || 30}mm`,
                              border: '2px dashed #f97316',
                              borderRadius: '8px',
                              backgroundColor: 'rgba(249, 115, 22, 0.05)',
                              display: 'flex',
                              flexDirection: 'column',
                              alignItems: 'center',
                              justifyContent: 'center',
                              padding: '1rem',
                              textAlign: 'center',
                              boxSizing: 'border-box',
                            }}
                          >
                            <div style={{ fontSize: '0.84rem', fontWeight: 800, color: '#c2410c', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                              <Printer size={15} /> PRE-PRINTED STATIONERY FOOTER RESERVED SPACE ({footerConfig.letterhead_bottom_margin_mm || 30} mm)
                            </div>
                            <div style={{ fontSize: '0.74rem', color: '#9a3412', marginTop: '0.2rem' }}>
                              Footer text and signatures omitted. Blank margin reserved for stationery paper.
                            </div>
                          </div>
                        ) : (
                          <div style={{ fontSize: '0.76rem', color: '#64748b', whiteSpace: 'pre-line', borderTop: '1px solid #e2e8f0', paddingTop: '0.75rem' }}>
                            <strong>Terms & Conditions:</strong>
                            <div>{footerConfig.terms_and_conditions}</div>
                            {footerConfig.thank_you_message && (
                              <div style={{ marginTop: '0.5rem', fontWeight: 600, color: '#4f46e5' }}>
                                {footerConfig.thank_you_message}
                              </div>
                            )}
                          </div>
                        )
                      )}

                      {sec.type === 'signatory' && footerConfig.show_footer !== false && (
                        <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: '0.75rem' }}>
                          <div style={{ textAlign: 'center', minWidth: '190px' }}>
                            <div style={{ height: '40px', borderBottom: '1px dashed #94a3b8', marginBottom: '0.35rem' }} />
                            <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#1e293b', whiteSpace: 'pre-line' }}>
                              {footerConfig.signatory_label || 'Authorized Signatory'}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
  );

  if (isFullPage) {
    return content;
  }

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        backgroundColor: 'rgba(0, 0, 0, 0.75)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1.25rem',
      }}
      onClick={onClose}
    >
      {content}
    </div>
  );
};

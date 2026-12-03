import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { apiRequest } from '../services/api';

export interface TerminologyItem {
  id: number;
  terminology_key: string;
  module: string;
  default_label: string;
  custom_label?: string | null;
  singular_label: string;
  plural_label: string;
  description?: string | null;
  terminology_type: 'word' | 'compound' | 'module';
  is_customized: boolean;
  status: 'active' | 'inactive';
}

export interface PhraseItem {
  id: number;
  phrase_key: string;
  module: string;
  default_phrase: string;
  custom_phrase?: string | null;
  is_customized: boolean;
  status: 'active' | 'inactive';
}

interface ResolvedTerminology {
  version: number;
  terms: TerminologyItem[];
  phrases: PhraseItem[];
  map: Record<string, { label: string; singular: string; plural: string; defaultLabel: string; isCustomized: boolean }>;
  phraseMap: Record<string, string>;
}

interface TerminologyContextValue {
  terms: TerminologyItem[];
  phrases: PhraseItem[];
  isLoading: boolean;
  getLabel: (key: string, fallback?: string) => string;
  formatSingular: (key: string, fallback?: string) => string;
  formatPlural: (key: string, fallback?: string) => string;
  getPhrase: (key: string, fallback?: string) => string;
  translateText: (text: string) => string;
  refreshTerminology: () => Promise<void>;
}

const CACHE_KEY = 'pms_terminology_cache_v1';

const TerminologyContext = createContext<TerminologyContextValue | undefined>(undefined);

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const TerminologyProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [data, setData] = useState<ResolvedTerminology>(() => {
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (raw) return JSON.parse(raw);
    } catch {}
    return { version: 0, terms: [], phrases: [], map: {}, phraseMap: {} };
  });
  const [isLoading, setIsLoading] = useState(false);

  const refreshTerminology = useCallback(async () => {
    const token = localStorage.getItem('token') || localStorage.getItem('access_token');
    if (!token) return;
    setIsLoading(true);
    try {
      const res = await apiRequest<ResolvedTerminology>('/terminology/resolved');
      if (res.success && res.data) {
        setData(res.data);
        try {
          localStorage.setItem(CACHE_KEY, JSON.stringify(res.data));
        } catch {}
      }
    } catch {
      // keep cached terminology on network error
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshTerminology();
  }, [refreshTerminology]);

  const getLabel = useCallback(
    (key: string, fallback?: string): string => {
      return data.map[key]?.label || fallback || key;
    },
    [data.map]
  );

  const formatSingular = useCallback(
    (key: string, fallback?: string): string => {
      return data.map[key]?.singular || data.map[key]?.label || fallback || key;
    },
    [data.map]
  );

  const formatPlural = useCallback(
    (key: string, fallback?: string): string => {
      const entry = data.map[key];
      if (entry?.plural) return entry.plural;
      if (entry?.label) return entry.label.endsWith('s') ? entry.label : `${entry.label}s`;
      return fallback || key;
    },
    [data.map]
  );

  const getPhrase = useCallback(
    (key: string, fallback?: string): string => {
      return data.phraseMap[key] || fallback || key;
    },
    [data.phraseMap]
  );

  const customizedRules = useMemo(() => {
    return (data.terms || [])
      .filter((t) => t.is_customized && t.custom_label?.trim() && t.custom_label.trim().toLowerCase() !== t.default_label.toLowerCase())
      .sort((a, b) => b.default_label.length - a.default_label.length);
  }, [data.terms]);

  const translateText = useCallback(
    (text: string): string => {
      if (!text || customizedRules.length === 0) return text;
      let out = text;
      for (const t of customizedRules) {
        const customSing = t.singular_label?.trim() || t.custom_label!.trim();
        const customPlur = t.plural_label?.trim() || `${customSing}s`;
        const defaultPlur = t.default_label.endsWith('s') ? t.default_label : `${t.default_label}s`;
        if (defaultPlur !== t.default_label) {
          out = out.replace(new RegExp(`\\b${escapeRegex(defaultPlur)}\\b`, 'g'), customPlur);
        }
        out = out.replace(new RegExp(`\\b${escapeRegex(t.default_label)}\\b`, 'g'), customSing);
      }
      return out;
    },
    [customizedRules]
  );

  const value = useMemo(
    () => ({
      terms: data.terms || [],
      phrases: data.phrases || [],
      isLoading,
      getLabel,
      formatSingular,
      formatPlural,
      getPhrase,
      translateText,
      refreshTerminology,
    }),
    [data.terms, data.phrases, isLoading, getLabel, formatSingular, formatPlural, getPhrase, translateText, refreshTerminology]
  );

  return <TerminologyContext.Provider value={value}>{children}</TerminologyContext.Provider>;
};

export const useTerminology = (): TerminologyContextValue => {
  const ctx = useContext(TerminologyContext);
  if (!ctx) {
    // Safe fallback if used outside provider
    return {
      terms: [],
      phrases: [],
      isLoading: false,
      getLabel: (k, fb) => fb || k,
      formatSingular: (k, fb) => fb || k,
      formatPlural: (k, fb) => fb || k,
      getPhrase: (k, fb) => fb || k,
      translateText: (t) => t,
      refreshTerminology: async () => {},
    };
  }
  return ctx;
};


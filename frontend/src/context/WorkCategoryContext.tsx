import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { apiRequest } from '../services/api';

export type WorkCategoryType = 'material' | 'labour' | 'discipline' | 'both' | 'all' | string;

export type ClientModuleConfiguration = 'labour_only' | 'materials_only' | 'discipline_only' | 'all_modules';

export interface WorkCategoriesResponse {
  work_category: WorkCategoryType;
  is_labour_enabled: boolean;
  is_material_enabled: boolean;
  is_discipline_enabled: boolean;
  client_module_configuration?: ClientModuleConfiguration;
}

interface WorkCategoryContextType {
  workCategory: WorkCategoryType;
  isMaterialEnabled: boolean;
  isLabourEnabled: boolean;
  isDisciplineEnabled: boolean;
  clientModuleConfiguration: ClientModuleConfiguration;
  isLoading: boolean;
  refreshWorkCategory: () => Promise<void>;
  updateWorkCategory: (category: WorkCategoryType) => Promise<{ success: boolean; message?: string }>;
  updateCategories: (input: {
    is_labour_enabled?: boolean;
    is_material_enabled?: boolean;
    is_discipline_enabled?: boolean;
    client_module_configuration?: ClientModuleConfiguration;
  }) => Promise<{ success: boolean; message?: string }>;
  updateClientModuleConfiguration: (config: ClientModuleConfiguration) => Promise<{ success: boolean; message?: string }>;
}

const WorkCategoryContext = createContext<WorkCategoryContextType | undefined>(undefined);

export const WorkCategoryProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [workCategory, setWorkCategoryState] = useState<WorkCategoryType>(() => {
    return localStorage.getItem('global_work_category') || 'both';
  });
  const [isLabourEnabled, setIsLabourEnabled] = useState<boolean>(() => {
    const saved = localStorage.getItem('is_labour_enabled');
    return saved !== null ? saved === 'true' : true;
  });
  const [isMaterialEnabled, setIsMaterialEnabled] = useState<boolean>(() => {
    const saved = localStorage.getItem('is_material_enabled');
    return saved !== null ? saved === 'true' : true;
  });
  const [isDisciplineEnabled, setIsDisciplineEnabled] = useState<boolean>(() => {
    const saved = localStorage.getItem('is_discipline_enabled');
    return saved !== null ? saved === 'true' : true;
  });
  const [clientModuleConfiguration, setClientModuleConfiguration] = useState<ClientModuleConfiguration>(() => {
    const saved = localStorage.getItem('client_module_configuration') as ClientModuleConfiguration | null;
    if (saved) return saved;
    const l = localStorage.getItem('is_labour_enabled') !== 'false';
    const m = localStorage.getItem('is_material_enabled') !== 'false';
    const d = localStorage.getItem('is_discipline_enabled') !== 'false';
    if (l && !m && !d) return 'labour_only';
    if (!l && m && !d) return 'materials_only';
    if (!l && !m && d) return 'discipline_only';
    return 'all_modules';
  });
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const refreshWorkCategory = useCallback(async () => {
    const token = localStorage.getItem('token') || localStorage.getItem('access_token');
    if (!token) {
      setIsLoading(false);
      return;
    }
    try {
      const res = await apiRequest<WorkCategoriesResponse>('/settings/work-category');
      if (res.success && res.data) {
        const d = res.data;
        const l = Boolean(d.is_labour_enabled);
        const m = Boolean(d.is_material_enabled);
        const disc = d.is_discipline_enabled !== undefined ? Boolean(d.is_discipline_enabled) : true;
        
        let clientConfig: ClientModuleConfiguration = d.client_module_configuration || 'all_modules';
        if (!d.client_module_configuration) {
          if (l && !m && !disc) clientConfig = 'labour_only';
          else if (!l && m && !disc) clientConfig = 'materials_only';
          else if (!l && !m && disc) clientConfig = 'discipline_only';
          else clientConfig = 'all_modules';
        }

        setWorkCategoryState(d.work_category || 'both');
        setIsLabourEnabled(l);
        setIsMaterialEnabled(m);
        setIsDisciplineEnabled(disc);
        setClientModuleConfiguration(clientConfig);

        localStorage.setItem('global_work_category', d.work_category || 'both');
        localStorage.setItem('is_labour_enabled', String(l));
        localStorage.setItem('is_material_enabled', String(m));
        localStorage.setItem('is_discipline_enabled', String(disc));
        localStorage.setItem('client_module_configuration', clientConfig);
        window.dispatchEvent(new CustomEvent('moduleConfigurationChanged', { detail: clientConfig }));
      }
    } catch (e) {
      console.error('Failed to load work category setting:', e);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshWorkCategory();
  }, [refreshWorkCategory]);

  const updateCategories = async (input: {
    is_labour_enabled?: boolean;
    is_material_enabled?: boolean;
    is_discipline_enabled?: boolean;
    client_module_configuration?: ClientModuleConfiguration;
  }): Promise<{ success: boolean; message?: string }> => {
    try {
      const res = await apiRequest<WorkCategoriesResponse>('/settings/work-category', {
        method: 'PUT',
        body: JSON.stringify(input),
      });
      if (res.success && res.data) {
        const d = res.data;
        const l = Boolean(d.is_labour_enabled);
        const m = Boolean(d.is_material_enabled);
        const disc = Boolean(d.is_discipline_enabled);

        let clientConfig: ClientModuleConfiguration = d.client_module_configuration || 'all_modules';
        if (!d.client_module_configuration) {
          if (l && !m && !disc) clientConfig = 'labour_only';
          else if (!l && m && !disc) clientConfig = 'materials_only';
          else if (!l && !m && disc) clientConfig = 'discipline_only';
          else clientConfig = 'all_modules';
        }

        setWorkCategoryState(d.work_category || 'both');
        setIsLabourEnabled(l);
        setIsMaterialEnabled(m);
        setIsDisciplineEnabled(disc);
        setClientModuleConfiguration(clientConfig);

        localStorage.setItem('global_work_category', d.work_category || 'both');
        localStorage.setItem('is_labour_enabled', String(l));
        localStorage.setItem('is_material_enabled', String(m));
        localStorage.setItem('is_discipline_enabled', String(disc));
        localStorage.setItem('client_module_configuration', clientConfig);
        window.dispatchEvent(new CustomEvent('moduleConfigurationChanged', { detail: clientConfig }));
        return { success: true, message: res.message || 'Work category settings updated successfully.' };
      }
      return { success: false, message: res.message || 'Failed to update work category.' };
    } catch (e: any) {
      return { success: false, message: e.message || 'An unexpected error occurred.' };
    }
  };

  const updateClientModuleConfiguration = async (config: ClientModuleConfiguration): Promise<{ success: boolean; message?: string }> => {
    return updateCategories({ client_module_configuration: config });
  };

  const updateWorkCategory = async (category: WorkCategoryType): Promise<{ success: boolean; message?: string }> => {
    try {
      const res = await apiRequest<WorkCategoriesResponse>('/settings/work-category', {
        method: 'PUT',
        body: JSON.stringify({ work_category: category }),
      });
      if (res.success && res.data) {
        const d = res.data;
        setWorkCategoryState(d.work_category || category);
        setIsLabourEnabled(Boolean(d.is_labour_enabled));
        setIsMaterialEnabled(Boolean(d.is_material_enabled));
        setIsDisciplineEnabled(Boolean(d.is_discipline_enabled));

        localStorage.setItem('global_work_category', d.work_category || category);
        localStorage.setItem('is_labour_enabled', String(Boolean(d.is_labour_enabled)));
        localStorage.setItem('is_material_enabled', String(Boolean(d.is_material_enabled)));
        localStorage.setItem('is_discipline_enabled', String(Boolean(d.is_discipline_enabled)));
        return { success: true, message: res.message || 'Work category settings updated successfully.' };
      }
      return { success: false, message: res.message || 'Failed to update work category.' };
    } catch (e: any) {
      return { success: false, message: e.message || 'An unexpected error occurred.' };
    }
  };

  return (
    <WorkCategoryContext.Provider
      value={{
        workCategory,
        isMaterialEnabled,
        isLabourEnabled,
        isDisciplineEnabled,
        clientModuleConfiguration,
        isLoading,
        refreshWorkCategory,
        updateWorkCategory,
        updateCategories,
        updateClientModuleConfiguration,
      }}
    >
      {children}
    </WorkCategoryContext.Provider>
  );
};

export const useWorkCategory = () => {
  const context = useContext(WorkCategoryContext);
  if (!context) {
    throw new Error('useWorkCategory must be used within WorkCategoryProvider');
  }
  return context;
};

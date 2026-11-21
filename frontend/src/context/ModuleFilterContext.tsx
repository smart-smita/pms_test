import React, { createContext, useContext, useState, useEffect } from 'react';

export type ModuleFilterType = 'all' | 'labour' | 'materials' | 'discipline';

interface ModuleFilterContextType {
  moduleFilter: ModuleFilterType;
  setModuleFilter: (filter: ModuleFilterType) => void;
}

const ModuleFilterContext = createContext<ModuleFilterContextType | undefined>(undefined);

export const ModuleFilterProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const getInitialFilter = (): ModuleFilterType => {
    const config = localStorage.getItem('client_module_configuration');
    if (config === 'discipline_only') return 'discipline';
    if (config === 'labour_only') return 'labour';
    if (config === 'materials_only') return 'materials';
    const saved = localStorage.getItem('pms_module_filter');
    return (saved as ModuleFilterType) || 'all';
  };

  const [moduleFilter, setModuleFilterState] = useState<ModuleFilterType>(getInitialFilter);

  useEffect(() => {
    const handleConfigChange = (e: any) => {
      const config = e.detail;
      if (config === 'discipline_only') {
        setModuleFilterState('discipline');
        localStorage.setItem('pms_module_filter', 'discipline');
      } else if (config === 'labour_only') {
        setModuleFilterState('labour');
        localStorage.setItem('pms_module_filter', 'labour');
      } else if (config === 'materials_only') {
        setModuleFilterState('materials');
        localStorage.setItem('pms_module_filter', 'materials');
      }
    };
    window.addEventListener('moduleConfigurationChanged', handleConfigChange);
    return () => window.removeEventListener('moduleConfigurationChanged', handleConfigChange);
  }, []);

  const setModuleFilter = (filter: ModuleFilterType) => {
    const config = localStorage.getItem('client_module_configuration');
    // If the installation is restricted to a single module, enforce that single module
    if (config === 'discipline_only') {
      filter = 'discipline';
    } else if (config === 'labour_only') {
      filter = 'labour';
    } else if (config === 'materials_only') {
      filter = 'materials';
    }

    setModuleFilterState(filter);
    localStorage.setItem('pms_module_filter', filter);
    // Dispatch custom event for immediate reaction across components
    window.dispatchEvent(new CustomEvent('moduleFilterChanged', { detail: filter }));
  };

  return (
    <ModuleFilterContext.Provider value={{ moduleFilter, setModuleFilter }}>
      {children}
    </ModuleFilterContext.Provider>
  );
};

export const useModuleFilter = (): ModuleFilterContextType => {
  const context = useContext(ModuleFilterContext);
  if (!context) {
    throw new Error('useModuleFilter must be used within a ModuleFilterProvider');
  }
  return context;
};

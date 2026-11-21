import React, { useState, useEffect } from 'react';
import { Invoices } from '../../../pages/Invoices';
import { ProjectDisciplineInvoicesTab } from './ProjectDisciplineInvoicesTab';
import { useModuleFilter } from '../../../context/ModuleFilterContext';
import { useWorkCategory } from '../../../context/WorkCategoryContext';
import { apiRequest } from '../../../services/api';

interface InvoicesTabProps {
  projectId?: number;
  onNavigate: (page: string) => void;
}

export const InvoicesTab: React.FC<InvoicesTabProps> = ({ projectId, onNavigate }) => {
  const { moduleFilter } = useModuleFilter();
  const { clientModuleConfiguration } = useWorkCategory();
  const [projectModules, setProjectModules] = useState<string[]>([]);

  useEffect(() => {
    if (projectId) {
      apiRequest<any>(`/projects/${projectId}`).then((res) => {
        if (res.success && res.data) {
          const mods = res.data.modules || (res.data.module_types ? res.data.module_types.split(',') : []);
          setProjectModules(mods);
        }
      }).catch(() => {});
    }
  }, [projectId]);

  const isDiscipline =
    moduleFilter === 'discipline' ||
    clientModuleConfiguration === 'discipline_only' ||
    projectModules.includes('discipline') ||
    (moduleFilter !== 'labour' && moduleFilter !== 'materials');

  if (isDiscipline && projectId) {
    return <ProjectDisciplineInvoicesTab projectId={projectId} onNavigate={onNavigate} />;
  }

  return (
    <Invoices projectId={projectId} hideHeader={true} />
  );
};

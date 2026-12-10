import React from 'react';
import { Tasks } from '../../../pages/Tasks';

interface TaskManagementTabProps {
  projectId?: number;
  quotationId?: number;
  onNavigate?: (page: string) => void;
}

export const TaskManagementTab: React.FC<TaskManagementTabProps> = ({
  projectId,
  quotationId,
  onNavigate,
}) => {
  return <Tasks projectId={projectId} quotationId={quotationId} onNavigate={onNavigate} />;
};

export interface ModuleTerminology {
  wbsLabel: string;
  wbsLabelPlural: string;
  wbsDetailsLabel: string;
  addWbsLabel: string;
  wbsAndTasksLabel: string;
  wbsCostingLabel: string;
  wbsTemplatesLabel: string;
  taskLabel: string;
  taskLabelPlural: string;
  scopeLabel: string;
  isDiscipline: boolean;
  isLabour: boolean;
  isMaterials: boolean;
}

export function getModuleTerminology(
  activeModule?: string,
  projectModules?: string[]
): ModuleTerminology {
  const isDisc =
    activeModule === 'discipline' ||
    (projectModules &&
      projectModules.includes('discipline') &&
      !projectModules.includes('labour') &&
      !projectModules.includes('materials'));

  if (isDisc) {
    return {
      wbsLabel: 'Discipline',
      wbsLabelPlural: 'Disciplines',
      wbsDetailsLabel: 'Discipline Details',
      addWbsLabel: 'Add Discipline',
      wbsAndTasksLabel: 'Disciplines & Tasks',
      wbsCostingLabel: 'Discipline Costing',
      wbsTemplatesLabel: 'Discipline Templates',
      taskLabel: 'Sub-Scope / Task',
      taskLabelPlural: 'Sub-Scopes / Tasks',
      scopeLabel: 'Discipline Scope',
      isDiscipline: true,
      isLabour: false,
      isMaterials: false,
    };
  }

  const isLab = activeModule === 'labour';
  const isMat = activeModule === 'materials';

  return {
    wbsLabel: 'WBS',
    wbsLabelPlural: 'WBS Tasks',
    wbsDetailsLabel: 'WBS Details',
    addWbsLabel: 'Add WBS Task',
    wbsAndTasksLabel: 'WBS & Tasks',
    wbsCostingLabel: 'WBS Costing',
    wbsTemplatesLabel: 'WBS Master Templates',
    taskLabel: 'Task',
    taskLabelPlural: 'Tasks',
    scopeLabel: 'Work Scope',
    isDiscipline: false,
    isLabour: isLab,
    isMaterials: isMat,
  };
}


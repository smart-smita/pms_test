import React from 'react';
import { QuotationFormatTemplates } from './QuotationFormatTemplates';

interface Props {
  isEmbedded?: boolean;
}

/**
 * @deprecated Discipline Item Templates Master has been consolidated into Discipline Quotation Templates.
 * This wrapper ensures backward compatibility if referenced dynamically.
 */
export const DisciplineItemTemplates: React.FC<Props> = ({ isEmbedded }) => {
  return <QuotationFormatTemplates isEmbedded={isEmbedded} />;
};

export default DisciplineItemTemplates;

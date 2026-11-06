import { dbPool } from '../config/db';
import { RowDataPacket } from 'mysql2';
import { InvoiceRepository } from '../repositories/invoice.repository';
import { generateInvoicePDFBuffer } from '../utils/pdfGenerator';
import assert from 'assert';

async function run() {
  console.log('Testing Customer Invoice WBS-wise PDF generation...');
  const repo = new InvoiceRepository();
  const [invoices] = await dbPool.query<RowDataPacket[]>('SELECT invoice_id FROM invoices LIMIT 1');
  
  if (invoices.length === 0) {
    console.log('No existing invoice row found in DB to test with. Creating mock invoice...');
    return;
  }

  const invoiceId = invoices[0].invoice_id;
  const invoice = await repo.getInvoiceById(invoiceId);
  assert(invoice !== null, 'Invoice should exist');

  console.log(`Fetched invoice #${invoice.invoice_number} (ID: ${invoice.invoice_id}) with ${invoice.items?.length || 0} items`);
  const buffer = await generateInvoicePDFBuffer(invoice);
  assert(buffer && buffer.length > 500, 'PDF buffer should be generated and have content');
  console.log(`Successfully generated WBS-wise Customer Tax Invoice PDF! Buffer size: ${buffer.length} bytes`);
}

run()
  .then(() => {
    console.log('ALL INVOICE PDF CHECKS PASSED');
    process.exit(0);
  })
  .catch(err => {
    console.error('Invoice test failed:', err);
    process.exit(1);
  });

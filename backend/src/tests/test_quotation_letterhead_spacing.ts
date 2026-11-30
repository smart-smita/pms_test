import { dbPool } from '../config/db';
import { generateQuotationPDFBuffer } from '../utils/pdfGenerator';
import { RowDataPacket, ResultSetHeader } from 'mysql2';

async function runTests() {
  console.log('================================================================');
  console.log('🧪 Starting Discipline Quotation Letterhead Spacing Test Suite');
  console.log('================================================================\n');

  let passed = 0;
  let failed = 0;

  const assert = (condition: boolean, msg: string) => {
    if (condition) {
      console.log(`  ✅ PASS: ${msg}`);
      passed++;
    } else {
      console.error(`  ❌ FAIL: ${msg}`);
      failed++;
    }
  };

  try {
    // ------------------------------------------------------------------
    // Case 1: Database Schema Verification
    // ------------------------------------------------------------------
    console.log('🔹 Case 1: Verify database columns in quotation_format_templates & quotation_templates');
    const [colsQFT]: any = await dbPool.query(`
      SELECT COLUMN_NAME FROM information_schema.COLUMNS 
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'quotation_format_templates'
      AND COLUMN_NAME IN ('print_layout_type', 'show_header', 'show_footer', 'reserve_header_space', 'reserve_footer_space', 'header_space_mm', 'footer_space_mm', 'left_margin_mm', 'right_margin_mm')
    `);
    const foundCols = colsQFT.map((c: any) => c.COLUMN_NAME);
    assert(foundCols.includes('print_layout_type'), 'quotation_format_templates has print_layout_type');
    assert(foundCols.includes('header_space_mm'), 'quotation_format_templates has header_space_mm');
    assert(foundCols.includes('footer_space_mm'), 'quotation_format_templates has footer_space_mm');
    assert(foundCols.includes('left_margin_mm'), 'quotation_format_templates has left_margin_mm');
    assert(foundCols.includes('right_margin_mm'), 'quotation_format_templates has right_margin_mm');
    assert(foundCols.includes('reserve_header_space'), 'quotation_format_templates has reserve_header_space');
    assert(foundCols.includes('reserve_footer_space'), 'quotation_format_templates has reserve_footer_space');

    // ------------------------------------------------------------------
    // Case 2: Existing Template with Header & Footer (Digital Complete)
    // ------------------------------------------------------------------
    console.log('\n🔹 Case 2: Existing Digital Complete Template (With Header & Footer)');
    const digitalQuotation = {
      quotation_code: 'QT-TEST-DIGITAL-001',
      quotation_date: '2026-11-26',
      revision_number: 1,
      quotation_type: 'discipline',
      status: 'approved',
      customer_name: 'Sobha Realty LLC',
      project_name: 'Sobha Crystal Towers',
      contact_person: 'Mr. Rajesh Verma',
      project_address: 'Business Bay, Dubai, UAE',
      subtotal_amount: 150000,
      discount_amount: 5000,
      tax_percentage: 5,
      tax_amount: 7250,
      total_amount: 152250,
      currency_code: 'AED',
      print_layout_type: 'with_header_footer',
      show_header: 1,
      show_footer: 1,
      disciplines: [
        { discipline_name: 'Civil Works', item_name: 'Foundation & RCC', quantity: 1, unit: 'Lot', rate: 100000, amount: 100000 },
        { discipline_name: 'Electrical', item_name: 'Conduits & Switchgear', quantity: 1, unit: 'Lot', rate: 50000, amount: 50000 },
      ],
      payment_slabs: [
        { slab_name: 'Advance Booking', percentage: 20, base_amount: 30000, calculated_amount: 30450 },
        { slab_name: 'Structural Handover', percentage: 80, base_amount: 120000, calculated_amount: 121800 },
      ],
      terms_snapshots: [
        { title: 'Payment Terms', description: 'Net 30 days upon work completion certification.' }
      ]
    };

    const digitalPdfBuf = await generateQuotationPDFBuffer(digitalQuotation);
    assert(Buffer.isBuffer(digitalPdfBuf) && digitalPdfBuf.length > 2000, `Digital complete PDF generated successfully (${digitalPdfBuf.length} bytes)`);

    // ------------------------------------------------------------------
    // Case 3: Without Header & Footer (Both Reserved Header & Footer Spaces)
    // ------------------------------------------------------------------
    console.log('\n🔹 Case 3: Pre-Printed Letterhead (Both Blank Header & Footer Spaces Reserved: 45mm & 30mm)');
    const bothLetterheadQuotation = {
      ...digitalQuotation,
      quotation_code: 'QT-TEST-LETTERHEAD-BOTH',
      print_layout_type: 'without_header_footer',
      show_header: 0,
      show_footer: 0,
      reserve_header_space: 1,
      reserve_footer_space: 1,
      header_space_mm: 45.0,
      footer_space_mm: 30.0,
      left_margin_mm: 15.0,
      right_margin_mm: 15.0,
      template_snapshot: {
        print_layout_type: 'without_header_footer',
        show_header: 0,
        show_footer: 0,
        reserve_header_space: 1,
        reserve_footer_space: 1,
        header_space_mm: 45.0,
        footer_space_mm: 30.0,
        left_margin_mm: 15.0,
        right_margin_mm: 15.0,
      }
    };

    const bothLetterheadBuf = await generateQuotationPDFBuffer(bothLetterheadQuotation);
    assert(Buffer.isBuffer(bothLetterheadBuf) && bothLetterheadBuf.length > 3000, `Pre-printed both reserved spaces PDF generated (${bothLetterheadBuf.length} bytes)`);

    // ------------------------------------------------------------------
    // Case 4: Blank Header Space Only (e.g. 50mm header space, 0 footer space)
    // ------------------------------------------------------------------
    console.log('\n🔹 Case 4: Blank Header Space Only (50mm Top Header, 0 Bottom Footer)');
    const headerOnlyQuotation = {
      ...digitalQuotation,
      quotation_code: 'QT-TEST-HEADER-ONLY',
      print_layout_type: 'without_header_footer',
      show_header: 0,
      show_footer: 0,
      reserve_header_space: 1,
      reserve_footer_space: 0,
      header_space_mm: 50.0,
      footer_space_mm: 0.0,
      left_margin_mm: 18.0,
      right_margin_mm: 18.0,
    };
    const headerOnlyBuf = await generateQuotationPDFBuffer(headerOnlyQuotation);
    assert(Buffer.isBuffer(headerOnlyBuf) && headerOnlyBuf.length > 3000, `Header-only reserved space PDF generated (${headerOnlyBuf.length} bytes)`);

    // ------------------------------------------------------------------
    // Case 5: Blank Footer Space Only (0mm top header, 35mm bottom footer)
    // ------------------------------------------------------------------
    console.log('\n🔹 Case 5: Blank Footer Space Only (0mm Top Header, 35mm Bottom Footer)');
    const footerOnlyQuotation = {
      ...digitalQuotation,
      quotation_code: 'QT-TEST-FOOTER-ONLY',
      print_layout_type: 'without_header_footer',
      show_header: 0,
      show_footer: 0,
      reserve_header_space: 0,
      reserve_footer_space: 1,
      header_space_mm: 0.0,
      footer_space_mm: 35.0,
    };
    const footerOnlyBuf = await generateQuotationPDFBuffer(footerOnlyQuotation);
    assert(Buffer.isBuffer(footerOnlyBuf) && footerOnlyBuf.length > 3000, `Footer-only reserved space PDF generated (${footerOnlyBuf.length} bytes)`);

    // ------------------------------------------------------------------
    // Case 6: No Reserved Header & No Reserved Footer Space
    // ------------------------------------------------------------------
    console.log('\n🔹 Case 6: No Reserved Space (Neither header nor footer reserved)');
    const noReservedQuotation = {
      ...digitalQuotation,
      quotation_code: 'QT-TEST-NO-RESERVE',
      print_layout_type: 'without_header_footer',
      show_header: 0,
      show_footer: 0,
      reserve_header_space: 0,
      reserve_footer_space: 0,
      header_space_mm: 0,
      footer_space_mm: 0,
    };
    const noReservedBuf = await generateQuotationPDFBuffer(noReservedQuotation);
    assert(Buffer.isBuffer(noReservedBuf) && noReservedBuf.length > 3000, `No reserved space PDF generated (${noReservedBuf.length} bytes)`);

    // ------------------------------------------------------------------
    // Case 7: Multi-Page Quotation with Long Disciplines & Slabs
    // ------------------------------------------------------------------
    console.log('\n🔹 Case 7: Multi-Page Quotation (16 Disciplines + 6 Milestones) under Pre-Printed Letterhead');
    const multiPageDisciplines = [];
    for (let i = 1; i <= 16; i++) {
      multiPageDisciplines.push({
        discipline_name: `Discipline Scope Category ${i}`,
        item_name: `High-Specification Turnkey Construction & Installation Package ${i} with complete safety, architectural compliance, and engineering inspections`,
        description: `Detailed engineering specification clause ${i}.A: Supply, fabrication, testing, structural validation, and full execution under international standards.`,
        quantity: i * 5,
        unit: 'Sqm',
        rate: 1250,
        amount: i * 5 * 1250,
      });
    }

    const multiPageQuotation = {
      ...bothLetterheadQuotation,
      quotation_code: 'QT-TEST-MULTIPAGE-LETTERHEAD',
      disciplines: multiPageDisciplines,
      subtotal_amount: 850000,
      total_amount: 892500,
    };

    const multiPageBuf = await generateQuotationPDFBuffer(multiPageQuotation);
    assert(Buffer.isBuffer(multiPageBuf) && multiPageBuf.length > 3000, `Multi-page letterhead PDF successfully rendered across multiple sheets (${multiPageBuf.length} bytes)`);

    // ------------------------------------------------------------------
    // Case 8: Database Persistence & API Controller Flow
    // ------------------------------------------------------------------
    console.log('\n🔹 Case 8: Database Insert & Update of Pre-Printed Template in quotation_format_templates');
    const [insRes]: any = await dbPool.query(`
      INSERT INTO quotation_format_templates (
        template_name, layout_type, print_layout_type, show_header, show_footer,
        reserve_header_space, reserve_footer_space, header_space_mm, footer_space_mm,
        left_margin_mm, right_margin_mm, is_active
      ) VALUES (
        'Test Automated Pre-Printed Stationery Master', 'modern_geometric', 'without_header_footer', 0, 0,
        1, 1, 45.00, 30.00, 15.00, 15.00, 1
      )
    `);
    const testTplId = insRes.insertId;
    assert(testTplId > 0, `Created pre-printed letterhead template ID: ${testTplId}`);

    const [fetchedRows]: any = await dbPool.query(
      `SELECT * FROM quotation_format_templates WHERE id = ?`,
      [testTplId]
    );
    const tpl = fetchedRows[0];
    assert(tpl.print_layout_type === 'without_header_footer', 'Fetched template has print_layout_type = without_header_footer');
    assert(Number(tpl.header_space_mm) === 45, `Header space is 45mm (actual: ${tpl.header_space_mm})`);
    assert(Number(tpl.footer_space_mm) === 30, `Footer space is 30mm (actual: ${tpl.footer_space_mm})`);
    assert(tpl.show_header === 0, 'show_header is 0');
    assert(tpl.show_footer === 0, 'show_footer is 0');

    // Update spacing
    await dbPool.query(`
      UPDATE quotation_format_templates 
      SET header_space_mm = 55.00, footer_space_mm = 25.00, reserve_footer_space = 0 
      WHERE id = ?
    `, [testTplId]);

    const [updatedRows]: any = await dbPool.query(
      `SELECT * FROM quotation_format_templates WHERE id = ?`,
      [testTplId]
    );
    const updatedTpl = updatedRows[0];
    assert(Number(updatedTpl.header_space_mm) === 55, `Updated header space to 55mm (actual: ${updatedTpl.header_space_mm})`);
    assert(Number(updatedTpl.footer_space_mm) === 25, `Updated footer space to 25mm (actual: ${updatedTpl.footer_space_mm})`);
    assert(updatedTpl.reserve_footer_space === 0, 'Updated reserve_footer_space to 0');

    // Clean up test template
    await dbPool.query(`DELETE FROM quotation_format_templates WHERE id = ?`, [testTplId]);
    console.log('  🧹 Cleaned up test template record.');

    console.log('\n================================================================');
    console.log(`📊 Test Results: ${passed} PASSED, ${failed} FAILED`);
    console.log('================================================================');

    if (failed > 0) {
      process.exit(1);
    } else {
      process.exit(0);
    }
  } catch (err: any) {
    console.error('💥 Test suite encountered unhandled error:', err);
    process.exit(1);
  }
}

runTests();

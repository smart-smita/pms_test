import assert from 'assert';
import { dbPool } from '../config/db';
import { TerminologyService } from '../services/terminology.service';

async function run() {
  console.log('🧪 Running Centralized Terminology & Phrase Management E2E Test...');

  try {
    // 1. Verify seeded registry
    const initial = await TerminologyService.getAllResolved();
    assert.ok(initial.terms.length >= 40, 'Should have 40+ seeded terminology keys');
    assert.ok(initial.phrases.length >= 10, 'Should have 10+ seeded phrase keys');

    // 2. Update WBS -> Discipline
    await TerminologyService.updateTerminology(
      'planning.wbs',
      { custom_label: 'Discipline', singular_label: 'Discipline', plural_label: 'Disciplines' },
      { employee_id: 1, name: 'Test Admin' }
    );

    const label = await TerminologyService.getLabel('planning.wbs');
    assert.strictEqual(label, 'Discipline');

    // 3. Word-boundary replacement test
    const resolved = await TerminologyService.getAllResolved();
    const replaced = TerminologyService.applyTerminology('WBS Management — Select WBS and Total WBSs', resolved);
    assert.strictEqual(replaced, 'Discipline Management — Select Discipline and Total Disciplines');

    // 4. Phrase update test
    await TerminologyService.updatePhrase('phrase.generate_demand', { custom_phrase: 'Create Payment Request' }, { employee_id: 1, name: 'Test Admin' });
    const phrase = await TerminologyService.getPhrase('phrase.generate_demand');
    assert.strictEqual(phrase, 'Create Payment Request');

    // 5. History recorded
    const history = await TerminologyService.getHistory(10);
    assert.ok(history.some((h: any) => h.terminology_key === 'planning.wbs' && h.new_value === 'Discipline'));

    // 6. Reset back to defaults
    await TerminologyService.resetTerminology('planning.wbs', { employee_id: 1, name: 'Test Admin' });
    await TerminologyService.resetPhrase('phrase.generate_demand', { employee_id: 1, name: 'Test Admin' });

    const afterReset = await TerminologyService.getLabel('planning.wbs');
    assert.strictEqual(afterReset, 'WBS');

    console.log('✅ All Terminology, Phrase, Grammar, History & Reset E2E tests PASSED!');
  } finally {
    await dbPool.query(`DELETE FROM terminology_history WHERE changed_by_name = 'Test Admin'`).catch(() => {});
    await dbPool.end();
  }
}

run().catch((err) => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});


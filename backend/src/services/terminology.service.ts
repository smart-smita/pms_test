import { RowDataPacket, ResultSetHeader } from 'mysql2';
import { dbPool } from '../config/db';

export interface TerminologyRow {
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
  updated_at?: string;
}

export interface PhraseRow {
  id: number;
  phrase_key: string;
  module: string;
  default_phrase: string;
  custom_phrase?: string | null;
  is_customized: boolean;
  status: 'active' | 'inactive';
  updated_at?: string;
}

export interface ResolvedTerminologyPayload {
  version: number;
  terms: TerminologyRow[];
  phrases: PhraseRow[];
  map: Record<string, { label: string; singular: string; plural: string; defaultLabel: string; isCustomized: boolean }>;
  phraseMap: Record<string, string>;
}

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export class TerminologyService {
  private static cache: ResolvedTerminologyPayload | null = null;
  private static cacheVersion = 1;

  static invalidateCache() {
    this.cache = null;
    this.cacheVersion += 1;
  }

  static async getAllResolved(): Promise<ResolvedTerminologyPayload> {
    if (this.cache) return this.cache;

    const [tRows] = await dbPool.query<RowDataPacket[]>(
      `SELECT * FROM system_terminology WHERE status = 'active' ORDER BY module ASC, id ASC`
    );
    const [pRows] = await dbPool.query<RowDataPacket[]>(
      `SELECT * FROM system_phrases WHERE status = 'active' ORDER BY module ASC, id ASC`
    );

    const terms: TerminologyRow[] = tRows.map((r) => ({
      ...r,
      is_customized: Boolean(r.is_customized),
    })) as unknown as TerminologyRow[];

    const phrases: PhraseRow[] = pRows.map((r) => ({
      ...r,
      is_customized: Boolean(r.is_customized),
    })) as unknown as PhraseRow[];

    const map: ResolvedTerminologyPayload['map'] = {};
    for (const t of terms) {
      const effective = t.is_customized && t.custom_label?.trim() ? t.custom_label.trim() : t.default_label;
      map[t.terminology_key] = {
        label: effective,
        singular: t.is_customized && t.singular_label?.trim() ? t.singular_label.trim() : t.default_label,
        plural: t.is_customized && t.plural_label?.trim() ? t.plural_label.trim() : t.plural_label || `${effective}s`,
        defaultLabel: t.default_label,
        isCustomized: t.is_customized,
      };
    }

    const phraseMap: Record<string, string> = {};
    for (const p of phrases) {
      phraseMap[p.phrase_key] = p.is_customized && p.custom_phrase?.trim() ? p.custom_phrase.trim() : p.default_phrase;
    }

    this.cache = {
      version: this.cacheVersion,
      terms,
      phrases,
      map,
      phraseMap,
    };
    return this.cache;
  }

  static async getLabel(key: string, fallback?: string): Promise<string> {
    const res = await this.getAllResolved();
    return res.map[key]?.label || fallback || key;
  }

  static async getPhrase(key: string, fallback?: string): Promise<string> {
    const res = await this.getAllResolved();
    return res.phraseMap[key] || fallback || key;
  }

  /** Word-boundary-aware terminology replacement for backend PDFs, emails & reports */
  static applyTerminology(text: string, resolved: ResolvedTerminologyPayload): string {
    if (!text) return text;
    let out = text;
    const customized = resolved.terms
      .filter((t) => t.is_customized && t.custom_label?.trim() && t.custom_label.trim().toLowerCase() !== t.default_label.toLowerCase())
      .sort((a, b) => b.default_label.length - a.default_label.length);

    for (const t of customized) {
      const customSing = t.singular_label?.trim() || t.custom_label!.trim();
      const customPlur = t.plural_label?.trim() || `${customSing}s`;
      const defaultPlur = t.default_label.endsWith('s') ? t.default_label : `${t.default_label}s`;

      if (defaultPlur !== t.default_label) {
        const plurRe = new RegExp(`\\b${escapeRegex(defaultPlur)}\\b`, 'g');
        out = out.replace(plurRe, customPlur);
      }
      const singRe = new RegExp(`\\b${escapeRegex(t.default_label)}\\b`, 'g');
      out = out.replace(singRe, customSing);
    }
    return out;
  }

  static async updateTerminology(
    key: string,
    data: { custom_label?: string; singular_label?: string; plural_label?: string; description?: string },
    user?: { employee_id?: number; name?: string }
  ): Promise<TerminologyRow | null> {
    const [rows] = await dbPool.query<RowDataPacket[]>(
      `SELECT * FROM system_terminology WHERE terminology_key = ? LIMIT 1`,
      [key]
    );
    if (!rows.length) return null;
    const existing = rows[0];

    const custom = data.custom_label?.trim() || null;
    const isCustomized = Boolean(custom && custom !== existing.default_label);
    const singular = data.singular_label?.trim() || custom || existing.default_label;
    const plural = data.plural_label?.trim() || (custom ? `${custom}s` : existing.plural_label);

    await dbPool.query(
      `UPDATE system_terminology SET
        custom_label = ?, singular_label = ?, plural_label = ?,
        description = COALESCE(?, description),
        is_customized = ?, updated_by = ?
      WHERE terminology_key = ?`,
      [custom, singular, plural, data.description ?? null, isCustomized ? 1 : 0, user?.employee_id || null, key]
    );

    const prevVal = existing.is_customized && existing.custom_label ? existing.custom_label : existing.default_label;
    const newVal = custom || existing.default_label;
    if (prevVal !== newVal) {
      await dbPool.query(
        `INSERT INTO terminology_history (entity_type, terminology_key, module, previous_value, new_value, changed_by, changed_by_name)
         VALUES ('terminology', ?, ?, ?, ?, ?, ?)`,
        [key, existing.module, prevVal, newVal, user?.employee_id || null, user?.name || 'Administrator']
      );
    }

    this.invalidateCache();
    const [updated] = await dbPool.query<RowDataPacket[]>(`SELECT * FROM system_terminology WHERE terminology_key = ?`, [key]);
    return { ...updated[0], is_customized: Boolean(updated[0].is_customized) } as unknown as TerminologyRow;
  }

  static async resetTerminology(key: string, user?: { employee_id?: number; name?: string }): Promise<TerminologyRow | null> {
    const [rows] = await dbPool.query<RowDataPacket[]>(
      `SELECT * FROM system_terminology WHERE terminology_key = ? LIMIT 1`,
      [key]
    );
    if (!rows.length) return null;
    const existing = rows[0];
    const defaultPlural = existing.default_label.endsWith('s') ? existing.default_label : `${existing.default_label}s`;

    await dbPool.query(
      `UPDATE system_terminology SET
        custom_label = NULL, singular_label = default_label, plural_label = ?,
        is_customized = 0, updated_by = ?
      WHERE terminology_key = ?`,
      [defaultPlural, user?.employee_id || null, key]
    );

    if (existing.is_customized && existing.custom_label) {
      await dbPool.query(
        `INSERT INTO terminology_history (entity_type, terminology_key, module, previous_value, new_value, changed_by, changed_by_name)
         VALUES ('terminology', ?, ?, ?, ?, ?, ?)`,
        [key, existing.module, existing.custom_label, existing.default_label, user?.employee_id || null, user?.name || 'Administrator']
      );
    }

    this.invalidateCache();
    const [updated] = await dbPool.query<RowDataPacket[]>(`SELECT * FROM system_terminology WHERE terminology_key = ?`, [key]);
    return { ...updated[0], is_customized: Boolean(updated[0].is_customized) } as unknown as TerminologyRow;
  }

  static async resetAll(user?: { employee_id?: number; name?: string }): Promise<void> {
    await dbPool.query(
      `UPDATE system_terminology SET custom_label = NULL, singular_label = default_label, is_customized = 0, updated_by = ?`,
      [user?.employee_id || null]
    );
    await dbPool.query(
      `UPDATE system_phrases SET custom_phrase = NULL, is_customized = 0, updated_by = ?`,
      [user?.employee_id || null]
    );
    await dbPool.query(
      `INSERT INTO terminology_history (entity_type, terminology_key, module, previous_value, new_value, changed_by, changed_by_name)
       VALUES ('terminology', 'ALL', 'Administration', 'Customizations', 'Reset to System Defaults', ?, ?)`,
      [user?.employee_id || null, user?.name || 'Administrator']
    );
    this.invalidateCache();
  }

  static async updatePhrase(
    key: string,
    data: { custom_phrase?: string },
    user?: { employee_id?: number; name?: string }
  ): Promise<PhraseRow | null> {
    const [rows] = await dbPool.query<RowDataPacket[]>(`SELECT * FROM system_phrases WHERE phrase_key = ? LIMIT 1`, [key]);
    if (!rows.length) return null;
    const existing = rows[0];
    const custom = data.custom_phrase?.trim() || null;
    const isCustomized = Boolean(custom && custom !== existing.default_phrase);

    await dbPool.query(
      `UPDATE system_phrases SET custom_phrase = ?, is_customized = ?, updated_by = ? WHERE phrase_key = ?`,
      [custom, isCustomized ? 1 : 0, user?.employee_id || null, key]
    );

    const prevVal = existing.is_customized && existing.custom_phrase ? existing.custom_phrase : existing.default_phrase;
    const newVal = custom || existing.default_phrase;
    if (prevVal !== newVal) {
      await dbPool.query(
        `INSERT INTO terminology_history (entity_type, terminology_key, module, previous_value, new_value, changed_by, changed_by_name)
         VALUES ('phrase', ?, ?, ?, ?, ?, ?)`,
        [key, existing.module, prevVal, newVal, user?.employee_id || null, user?.name || 'Administrator']
      );
    }

    this.invalidateCache();
    const [updated] = await dbPool.query<RowDataPacket[]>(`SELECT * FROM system_phrases WHERE phrase_key = ?`, [key]);
    return { ...updated[0], is_customized: Boolean(updated[0].is_customized) } as unknown as PhraseRow;
  }

  static async resetPhrase(key: string, user?: { employee_id?: number; name?: string }): Promise<PhraseRow | null> {
    const [rows] = await dbPool.query<RowDataPacket[]>(`SELECT * FROM system_phrases WHERE phrase_key = ? LIMIT 1`, [key]);
    if (!rows.length) return null;
    const existing = rows[0];

    await dbPool.query(
      `UPDATE system_phrases SET custom_phrase = NULL, is_customized = 0, updated_by = ? WHERE phrase_key = ?`,
      [user?.employee_id || null, key]
    );
    if (existing.is_customized && existing.custom_phrase) {
      await dbPool.query(
        `INSERT INTO terminology_history (entity_type, terminology_key, module, previous_value, new_value, changed_by, changed_by_name)
         VALUES ('phrase', ?, ?, ?, ?, ?, ?)`,
        [key, existing.module, existing.custom_phrase, existing.default_phrase, user?.employee_id || null, user?.name || 'Administrator']
      );
    }

    this.invalidateCache();
    const [updated] = await dbPool.query<RowDataPacket[]>(`SELECT * FROM system_phrases WHERE phrase_key = ?`, [key]);
    return { ...updated[0], is_customized: Boolean(updated[0].is_customized) } as unknown as PhraseRow;
  }

  static async getHistory(limit = 100) {
    const [rows] = await dbPool.query<RowDataPacket[]>(
      `SELECT * FROM terminology_history ORDER BY changed_at DESC, history_id DESC LIMIT ?`,
      [Number(limit)]
    );
    return rows;
  }

  static async importConfig(
    payload: { terms?: Array<{ terminology_key: string; custom_label?: string; singular_label?: string; plural_label?: string }>; phrases?: Array<{ phrase_key: string; custom_phrase?: string }> },
    user?: { employee_id?: number; name?: string }
  ): Promise<{ updatedTerms: number; updatedPhrases: number }> {
    let updatedTerms = 0;
    let updatedPhrases = 0;
    if (Array.isArray(payload.terms)) {
      for (const t of payload.terms) {
        if (t.terminology_key && typeof t.terminology_key === 'string') {
          const res = await this.updateTerminology(t.terminology_key, t, user);
          if (res) updatedTerms += 1;
        }
      }
    }
    if (Array.isArray(payload.phrases)) {
      for (const p of payload.phrases) {
        if (p.phrase_key && typeof p.phrase_key === 'string') {
          const res = await this.updatePhrase(p.phrase_key, p, user);
          if (res) updatedPhrases += 1;
        }
      }
    }
    this.invalidateCache();
    return { updatedTerms, updatedPhrases };
  }
}


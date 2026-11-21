import { Request, Response } from 'express';
import { RowDataPacket } from 'mysql2';
import { dbPool } from '../config/db';

export class ConfigController {
  async getBootstrapConfig(req: Request, res: Response) {
    try {
      // 1. Fetch Countries
      const [countries] = await dbPool.query<RowDataPacket[]>(
        `SELECT * FROM countries WHERE status = 1 ORDER BY country_id ASC`
      );

      const reqCountryId = req.query.country_id ? parseInt(req.query.country_id as string, 10) : undefined;
      const selectedCountry =
        countries.find((c: any) => c.country_id === reqCountryId) ||
        countries.find((c: any) => c.country_code === 'IN') ||
        countries[0] ||
        null;

      const targetCountryId = selectedCountry ? selectedCountry.country_id : 1;

      // 2. Fetch States for country
      const [states] = await dbPool.query<RowDataPacket[]>(
        `SELECT * FROM states WHERE country_id = ? AND status = 1 ORDER BY state_name ASC`,
        [targetCountryId]
      );

      // 3. Fetch Currencies
      const [currencies] = await dbPool.query<RowDataPacket[]>(
        `SELECT * FROM currencies WHERE status = 1 ORDER BY is_base DESC, currency_name ASC`
      );

      // 4. Fetch Taxes with Slabs
      const [taxes] = await dbPool.query<RowDataPacket[]>(
        `SELECT * FROM taxes WHERE (country_id = ? OR country_id IS NULL) AND status = 1 ORDER BY tax_id ASC`,
        [targetCountryId]
      );

      const taxIds = taxes.map((t: any) => t.tax_id);
      let taxSlabs: any[] = [];
      if (taxIds.length > 0) {
        const [slabRows] = await dbPool.query<RowDataPacket[]>(
          `SELECT * FROM tax_slabs WHERE tax_id IN (?) AND status = 1 ORDER BY sort_order ASC`,
          [taxIds]
        );
        taxSlabs = slabRows as any[];
      }

      const taxesWithSlabs = taxes.map((t: any) => ({
        ...t,
        slabs: taxSlabs.filter((s: any) => s.tax_id === t.tax_id),
      }));

      // 5. Fetch Payment Modes
      const [paymentModes] = await dbPool.query<RowDataPacket[]>(
        `SELECT * FROM payment_modes WHERE status = 1 ORDER BY is_system DESC, id ASC`
      );

      // 6. Fetch Units
      const [units] = await dbPool.query<RowDataPacket[]>(
        `SELECT * FROM measurement_units WHERE status = 'active' ORDER BY system_type ASC, unit_name ASC`
      );

      // 7. Fetch Time Zones
      const [timeZones] = await dbPool.query<RowDataPacket[]>(
        `SELECT * FROM time_zones WHERE (country_id = ? OR country_id IS NULL) AND status = 1 ORDER BY utc_offset ASC`,
        [targetCountryId]
      );

      // 8. Fetch Number Series
      const [numberSeries] = await dbPool.query<RowDataPacket[]>(
        `SELECT * FROM number_series ORDER BY series_code ASC`
      );

      // 9. Fetch Company Profile
      const [settingRows] = await dbPool.query<RowDataPacket[]>(
        `SELECT setting_key, setting_value FROM system_settings WHERE setting_group = 'company_profile'`
      );
      const companyProfile: Record<string, string> = {};
      for (const r of settingRows as any[]) {
        companyProfile[r.setting_key] = r.setting_value;
      }

      res.json({
        success: true,
        data: {
          selected_country: selectedCountry,
          countries,
          states,
          currencies,
          taxes: taxesWithSlabs,
          payment_modes: paymentModes,
          units,
          time_zones: timeZones,
          number_series: numberSeries,
          company_profile: companyProfile,
        },
      });
    } catch (err: any) {
      console.error('Error fetching bootstrap config:', err);
      res.status(500).json({ success: false, message: err.message });
    }
  }
}


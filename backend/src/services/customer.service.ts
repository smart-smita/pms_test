import { CustomerRepository, CustomerRow } from '../repositories/customer.repository';
import { AuditService } from './audit.service';
import { dbPool } from '../config/db';
import bcrypt from 'bcrypt';

export class CustomerService {
  private repo = new CustomerRepository();

  async getCustomers(filters: { search?: string; status?: string; companyId?: number } = {}): Promise<CustomerRow[]> {
    return this.repo.findAll(filters);
  }

  async getCustomerById(id: number): Promise<CustomerRow> {
    const c = await this.repo.findById(id);
    if (!c) throw new Error('Customer not found');
    return c;
  }

  async createCustomer(
    data: {
      customer_code?: string;
      customer_name: string;
      contact_person?: string | null;
      contact_number?: string | null;
      phone_country_code?: string | null;
      email?: string | null;
      billing_email?: string | null;
      additional_recipients?: string | null;
      cc_recipients?: string | null;
      country_id?: number | null;
      state?: string | null;
      city?: string | null;
      postal_code?: string | null;
      tax_identifier_type?: string | null;
      tax_identifier_value?: string | null;
      business_reg_type?: string | null;
      business_reg_value?: string | null;
      community_id?: number | null;
      nationality_id?: number | null;
      address?: string | null;
      gst_number?: string | null;
      pan_number?: string | null;
      billing_state?: string | null;
      currency_id?: number | null;
      status?: 'active' | 'inactive';
    },
    createdBy?: number,
    ipAddress?: string
  ): Promise<CustomerRow> {
    const trimmedName = data.customer_name?.trim();
    if (!trimmedName || trimmedName.length < 2) {
      throw new Error('Customer / Company name is required (at least 2 characters)');
    }

    // Email format validation
    if (data.email?.trim()) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(data.email.trim())) {
        throw new Error('Please enter a valid email address');
      }
    }

    // Auto-generate code if not supplied
    const code = data.customer_code?.trim() || (await this.repo.generateCode());

    // Uniqueness check on code
    const existing = await this.repo.findByCode(code);
    if (existing) throw new Error(`Customer code '${code}' is already in use`);

    // Email uniqueness (if provided)
    if (data.email?.trim()) {
      const byEmail = await this.repo.findByEmail(data.email.trim());
      if (byEmail) throw new Error(`A customer with email '${data.email.trim()}' already exists`);
    }

    const id = await this.repo.create({
      ...data,
      customer_name: trimmedName,
      customer_code: code,
      email: data.email?.trim() || null,
      contact_number: data.contact_number?.trim() || null,
      contact_person: data.contact_person?.trim() || null,
      created_by: createdBy || null,
    });

    await AuditService.log({
      userId: createdBy,
      action: 'CREATE',
      module: 'customers',
      description: `Customer '${trimmedName}' (${code}) created`,
      recordId: id,
      ipAddress,
    });

    return (await this.repo.findById(id))!;
  }

  async updateCustomer(
    id: number,
    data: Partial<CustomerRow>,
    updatedBy?: number,
    ipAddress?: string
  ): Promise<CustomerRow> {
    const customer = await this.repo.findById(id);
    if (!customer) throw new Error('Customer not found');

    if (data.customer_name !== undefined) {
      const trimmedName = data.customer_name?.trim();
      if (!trimmedName || trimmedName.length < 2) {
        throw new Error('Customer / Company name must be at least 2 characters');
      }
      data.customer_name = trimmedName;
    }

    // Email format & uniqueness on update
    if (data.email !== undefined && data.email !== null) {
      const trimmedEmail = data.email.trim();
      if (trimmedEmail) {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(trimmedEmail)) {
          throw new Error('Please enter a valid email address');
        }
        if (trimmedEmail !== customer.email) {
          const byEmail = await this.repo.findByEmail(trimmedEmail, id);
          if (byEmail) throw new Error(`A customer with email '${trimmedEmail}' already exists`);
        }
      }
      data.email = trimmedEmail || null;
    }

    await this.repo.update(id, { ...data, updated_by: updatedBy || null });

    await AuditService.log({
      userId: updatedBy,
      action: 'UPDATE',
      module: 'customers',
      description: `Customer '${customer.customer_name}' updated`,
      recordId: id,
      ipAddress,
    });

    return (await this.repo.findById(id))!;
  }

  async deleteCustomer(id: number, deletedBy?: number, ipAddress?: string): Promise<void> {
    const customer = await this.repo.findById(id);
    if (!customer) throw new Error('Customer not found');

    const projectCount = await this.repo.getProjectCount(id);
    if (projectCount > 0) {
      throw new Error(
        `Cannot delete customer '${customer.customer_name}' because it has ${projectCount} linked project(s). Remove or reassign those projects first.`
      );
    }

    await this.repo.delete(id);

    await AuditService.log({
      userId: deletedBy,
      action: 'DELETE',
      module: 'customers',
      description: `Customer '${customer.customer_name}' (${customer.customer_code}) deleted`,
      recordId: id,
      ipAddress,
    });
  }

  async upsertPortalAccount(
    customerId: number,
    data: { login_identifier?: string; password?: string; status?: 'active' | 'inactive' },
    actorUserId?: number,
    ipAddress?: string
  ) {
    const customer = await this.repo.findById(customerId);
    if (!customer) throw new Error('Customer not found');

    const [roleRows]: any = await dbPool.query(
      `SELECT role_id FROM roles WHERE role_name = 'Customer Portal' LIMIT 1`
    );
    const portalRoleId = roleRows[0]?.role_id || 2544;

    const [existing]: any = await dbPool.query(
      `SELECT * FROM customer_portal_accounts WHERE customer_id = ? LIMIT 1`,
      [customerId]
    );

    const loginId = (data.login_identifier || existing[0]?.login_identifier || customer.email || customer.customer_code || '').trim();
    if (!loginId) throw new Error('Login identifier (email or customer code) is required');

    // Verify login_identifier is unique across other portal accounts and employee codes
    const [dupPortal]: any = await dbPool.query(
      `SELECT id FROM customer_portal_accounts WHERE LOWER(login_identifier) = LOWER(?) AND customer_id != ? AND is_deleted = 0`,
      [loginId, customerId]
    );
    if (dupPortal.length > 0) {
      throw new Error(`Login identifier '${loginId}' is already assigned to another customer portal account`);
    }

    const status = data.status || existing[0]?.status || 'active';

    if (existing.length === 0) {
      if (!data.password || data.password.length < 6) {
        throw new Error('Password (at least 6 characters) is required when enabling Customer Portal access');
      }
      const hash = await bcrypt.hash(data.password, 10);
      await dbPool.query(
        `INSERT INTO customer_portal_accounts (customer_id, login_identifier, password_hash, role_id, status, created_by)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [customerId, loginId, hash, portalRoleId, status, actorUserId || null]
      );
    } else {
      let hashSql = '';
      const params: any[] = [loginId, status, portalRoleId];
      if (data.password && data.password.trim().length > 0) {
        if (data.password.length < 6) throw new Error('Password must be at least 6 characters long');
        hashSql = ', password_hash = ?';
        params.push(await bcrypt.hash(data.password, 10));
      }
      params.push(customerId);
      await dbPool.query(
        `UPDATE customer_portal_accounts SET login_identifier = ?, status = ?, role_id = ?, is_deleted = 0${hashSql} WHERE customer_id = ?`,
        params
      );
    }

    await AuditService.log({
      userId: actorUserId,
      action: existing.length === 0 ? 'ENABLE_CUSTOMER_PORTAL' : 'UPDATE_CUSTOMER_PORTAL',
      module: 'customers',
      description: `Configured portal account (${loginId}, status=${status}) for customer '${customer.customer_name}'`,
      recordId: customerId,
      ipAddress,
    });

    return await this.repo.findById(customerId);
  }
}

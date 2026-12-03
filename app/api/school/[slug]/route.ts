import { getTenantBySlug } from '@/lib/tenant';
import { json, toErrorResponse } from '@/lib/api/respond';
import { withTenant } from '@/lib/db/with-tenant';

/**
 * Public school profile for the admission form: what to display, which fields
 * to show, which features are on. No lead data is exposed here.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;
    const tenant = await getTenantBySlug(slug);

    const modules = await withTenant(tenant.id, async (client) => {
      const { rows } = await client.query<{ module_id: string; enabled: boolean }>(
        'SELECT module_id, enabled FROM tenant_modules'
      );
      return rows;
    });

    const config = tenant.config as {
      classes?: string[];
      visibleFields?: Record<string, boolean>;
      features?: Record<string, boolean>;
    };

    return json({
      slug: tenant.slug,
      displayName: { hi: tenant.display_name_hi, en: tenant.display_name_en },
      city: { hi: tenant.city_hi, en: tenant.city_en },
      classes: config.classes ?? [],
      visibleFields: config.visibleFields ?? {},
      features: config.features ?? {},
      modules: modules.filter((m) => m.enabled).map((m) => m.module_id),
    });
  } catch (error) {
    return toErrorResponse(error);
  }
}

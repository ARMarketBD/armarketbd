import { NextFunction, Request, RequestHandler, Response, Router } from 'express';
import { db } from '../app/Repositories/db';
import {
  CourierSettingsError,
  getCentralWarehouse,
  getCourierSettingsMasked,
  saveCourierSettings,
  testCourierConnection,
} from '../app/Services/courier/courierSettingsService';
import { EncryptionKeyError } from '../app/Services/cryptoService';
import {
  getPickupDetails,
  listCourierMerchants,
  retrySellerRegistration,
  savePickupDetails,
  setSellerMerchantCode,
} from '../app/Services/courier/courierMerchantService';
import {
  checkShipmentNow,
  createOrderShipments,
  listShipments,
  releaseThanaShipments,
  resolveShipmentReview,
  retryShipment,
  retryShipmentCancellation,
  runCourierWork,
  setTrackingNumber,
} from '../app/Services/courier/courierShipmentService';
import {
  importCourierAreas,
  listCourierAreas,
  listThanaMatches,
  saveThanaMatch,
} from '../app/Services/courier/thanaMapService';

type Handler = (req: Request) => object | Promise<object>;

function respond(handler: Handler): RequestHandler {
  return async (req: Request, res: Response): Promise<void> => {
    try {
      res.json({ success: true, ...(await handler(req)) });
    } catch (error: any) {
      if (error instanceof CourierSettingsError || error instanceof EncryptionKeyError) {
        res.status(error instanceof CourierSettingsError ? error.status : 400).json({ success: false, error: error.message });
        return;
      }
      console.error('Courier request failed:', error?.name);
      res.status(500).json({ success: false, error: 'The courier request failed. Please try again.' });
    }
  };
}

/** Records who made a change, without any of the values that were sent. */
function logged(action: string, handler: Handler): RequestHandler {
  return respond(async (req) => {
    const result = await handler(req);
    await db.recordActivityLog({
      action,
      category: 'system',
      actor_id: req.user?.id,
      actor_name: req.user?.name,
      actor_email: req.user?.email,
      actor_role: req.user?.admin_type || req.user?.role,
      ip: req.ip,
      details: req.params.id ? `${action}: ${req.params.id}` : action,
    });
    return result;
  });
}

const startWork = () => {
  if (process.env.VITEST !== 'true') setImmediate(() => void runCourierWork());
};

/** Mounted at /api/admin/courier. The manage-courier permission is checked in adminRoutes.ts. */
export const adminCourierRouter = Router();

adminCourierRouter.get('/settings', respond(async () => ({ settings: await getCourierSettingsMasked() })));
adminCourierRouter.put(
  '/settings',
  logged('Updated courier settings', async (req) => ({ settings: await saveCourierSettings(req.body || {}, req.user?.email || 'admin') }))
);
adminCourierRouter.post(
  '/settings/test',
  respond(async () => ({ result: await testCourierConnection(), settings: await getCourierSettingsMasked() }))
);

adminCourierRouter.get('/thanas', respond(async () => ({ thanas: await listThanaMatches(), areas: await listCourierAreas() })));
adminCourierRouter.post(
  '/thanas/import',
  logged('Imported courier thana list', async (req) => {
    const result = await importCourierAreas(req.body?.text);
    await releaseThanaShipments();
    startWork();
    return { result };
  })
);
adminCourierRouter.put(
  '/thanas/:id',
  logged('Matched courier thana', async (req) => {
    await saveThanaMatch(req.params.id, String(req.body?.district || ''), String(req.body?.thana || ''));
    await releaseThanaShipments();
    startWork();
    return {};
  })
);

const MERCHANT_STATUSES = ['pending', 'registered', 'failed', 'needs_code'];
adminCourierRouter.get(
  '/sellers',
  respond(async (req) => {
    const status = String(req.query.status || '');
    return await listCourierMerchants(MERCHANT_STATUSES.includes(status) ? status : undefined);
  })
);
adminCourierRouter.put(
  '/sellers/:id/pickup',
  logged('Updated seller pickup details', async (req) => {
    const pickup = await savePickupDetails(req.params.id, req.body || {});
    startWork();
    return { pickup };
  })
);
adminCourierRouter.put(
  '/sellers/:id/merchant-code',
  logged('Set seller courier code', async (req) => {
    await setSellerMerchantCode(req.params.id, req.body?.merchant_code);
    startWork();
    return {};
  })
);
adminCourierRouter.post(
  '/sellers/:id/retry',
  logged('Retried seller courier registration', async (req) => {
    await retrySellerRegistration(req.params.id);
    startWork();
    return {};
  })
);

adminCourierRouter.get(
  '/shipments',
  respond(async (req) =>
    await listShipments({
      status: String(req.query.status || ''),
      search: String(req.query.search || '').trim(),
      page: Number(req.query.page),
      pageSize: Number(req.query.page_size),
    })
  )
);
adminCourierRouter.post(
  '/orders/:id/shipments',
  logged('Sent order to courier', async (req) => {
    const order = db.findOrderById(req.params.id);
    if (!order) throw new CourierSettingsError('Order not found.');
    if (!(await getCourierSettingsMasked()).is_enabled) throw new CourierSettingsError('Turn the courier on first.');
    if (!['ready_for_shipment', 'ready_for_bangladesh_delivery', 'shipped'].includes(String(order.status))) {
      throw new CourierSettingsError('Only an order that is ready for delivery can be sent to the courier.');
    }
    await createOrderShipments(order.id);
    startWork();
    return {};
  })
);
const shipmentAction = (path: string, action: string, run: (req: Request) => void | Promise<void>) =>
  adminCourierRouter.post(
    `/shipments/:id/${path}`,
    logged(action, async (req) => {
      await run(req);
      startWork();
      return {};
    })
  );
adminCourierRouter.post(
  '/shipments/:id/check',
  respond(async (req) => {
    await checkShipmentNow(req.params.id);
    return {};
  })
);
shipmentAction('retry', 'Retried courier shipment', async (req) => await retryShipment(req.params.id));
shipmentAction('retry-cancel', 'Retried courier cancellation', async (req) => await retryShipmentCancellation(req.params.id));
shipmentAction('tracking-number', 'Set courier tracking number', async (req) => await setTrackingNumber(req.params.id, req.body?.tracking_number));
shipmentAction('review', 'Reviewed courier parcel', async (req) =>
  await resolveShipmentReview(req.params.id, req.body || {}, req.user?.email || 'admin')
);

/** Mounted at /api/seller/courier. A seller can only read and change their own details. */
export const sellerCourierRouter = Router();

sellerCourierRouter.get(
  '/warehouse',
  respond(async (req) => {
    const isApproved = (await db.findUserById(req.user!.id))?.seller_status === 'approved';
    return { warehouse: isApproved ? await getCentralWarehouse() : null };
  })
);

sellerCourierRouter.get('/pickup', respond(async (req) => ({ pickup: await getPickupDetails(req.user!.id) })));
sellerCourierRouter.put('/pickup', (req: Request, res: Response, next: NextFunction) =>
  respond(async () => {
    const pickup = await savePickupDetails(req.user!.id, req.body || {});
    startWork();
    return { pickup };
  })(req, res, next)
);

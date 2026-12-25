import { NextFunction, Request, RequestHandler, Response, Router } from 'express';
import { db } from '../app/Repositories/db';
import {
  CourierSettingsError,
  getCourierSettingsMasked,
  saveCourierSettings,
  testCourierConnection,
} from '../app/Services/courier/courierSettingsService';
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
      if (error instanceof CourierSettingsError) {
        res.status(error.status).json({ success: false, error: error.message });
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
    db.recordActivityLog({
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

adminCourierRouter.get('/settings', respond(() => ({ settings: getCourierSettingsMasked() })));
adminCourierRouter.put(
  '/settings',
  logged('Updated courier settings', (req) => ({ settings: saveCourierSettings(req.body || {}, req.user?.email || 'admin') }))
);
adminCourierRouter.post(
  '/settings/test',
  respond(async () => ({ result: await testCourierConnection(), settings: getCourierSettingsMasked() }))
);

adminCourierRouter.get('/thanas', respond(() => ({ thanas: listThanaMatches(), areas: listCourierAreas() })));
adminCourierRouter.post(
  '/thanas/import',
  logged('Imported courier thana list', (req) => {
    const result = importCourierAreas(req.body?.text);
    releaseThanaShipments();
    startWork();
    return { result };
  })
);
adminCourierRouter.put(
  '/thanas/:id',
  logged('Matched courier thana', (req) => {
    saveThanaMatch(req.params.id, String(req.body?.district || ''), String(req.body?.thana || ''));
    releaseThanaShipments();
    startWork();
    return {};
  })
);

const MERCHANT_STATUSES = ['pending', 'registered', 'failed', 'needs_code'];
adminCourierRouter.get(
  '/sellers',
  respond((req) => {
    const status = String(req.query.status || '');
    return listCourierMerchants(MERCHANT_STATUSES.includes(status) ? status : undefined);
  })
);
adminCourierRouter.put(
  '/sellers/:id/pickup',
  logged('Updated seller pickup details', (req) => {
    const pickup = savePickupDetails(req.params.id, req.body || {});
    startWork();
    return { pickup };
  })
);
adminCourierRouter.put(
  '/sellers/:id/merchant-code',
  logged('Set seller courier code', (req) => {
    setSellerMerchantCode(req.params.id, req.body?.merchant_code);
    startWork();
    return {};
  })
);
adminCourierRouter.post(
  '/sellers/:id/retry',
  logged('Retried seller courier registration', (req) => {
    retrySellerRegistration(req.params.id);
    startWork();
    return {};
  })
);

adminCourierRouter.get(
  '/shipments',
  respond((req) =>
    listShipments({
      status: String(req.query.status || ''),
      search: String(req.query.search || '').trim(),
      page: Number(req.query.page),
      pageSize: Number(req.query.page_size),
    })
  )
);
adminCourierRouter.post(
  '/orders/:id/shipments',
  logged('Sent order to courier', (req) => {
    const order = db.findOrderById(req.params.id);
    if (!order) throw new CourierSettingsError('Order not found.');
    if (!getCourierSettingsMasked().is_enabled) throw new CourierSettingsError('Turn the courier on first.');
    if (!['ready_for_shipment', 'ready_for_bangladesh_delivery', 'shipped'].includes(String(order.status))) {
      throw new CourierSettingsError('Only an order that is ready for delivery can be sent to the courier.');
    }
    createOrderShipments(order.id);
    startWork();
    return {};
  })
);
const shipmentAction = (path: string, action: string, run: (req: Request) => void) =>
  adminCourierRouter.post(
    `/shipments/:id/${path}`,
    logged(action, (req) => {
      run(req);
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
shipmentAction('retry', 'Retried courier shipment', (req) => retryShipment(req.params.id));
shipmentAction('retry-cancel', 'Retried courier cancellation', (req) => retryShipmentCancellation(req.params.id));
shipmentAction('tracking-number', 'Set courier tracking number', (req) => setTrackingNumber(req.params.id, req.body?.tracking_number));
shipmentAction('review', 'Reviewed courier parcel', (req) =>
  resolveShipmentReview(req.params.id, req.body || {}, req.user?.email || 'admin')
);

/** Mounted at /api/seller/courier. A seller can only read and change their own details. */
export const sellerCourierRouter = Router();

sellerCourierRouter.get('/pickup', respond((req) => ({ pickup: getPickupDetails(req.user!.id) })));
sellerCourierRouter.put('/pickup', (req: Request, res: Response, next: NextFunction) =>
  respond(() => {
    const pickup = savePickupDetails(req.user!.id, req.body || {});
    startWork();
    return { pickup };
  })(req, res, next)
);

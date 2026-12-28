import { Request, RequestHandler, Response, Router } from 'express';
import { db } from '../app/Repositories/db';
import {
  CourierSettingsError,
  getCentralWarehouse,
  getCourierSettingsMasked,
  saveCourierSettings,
  testCourierConnection,
} from '../app/Services/courier/courierSettingsService';
import { EncryptionKeyError } from '../app/Services/cryptoService';
import { getSentShipmentPickupRows } from '../app/Services/sellerPickupExportService';
import {
  checkShipmentNow,
  createOrderShipments,
  listShipments,
  resolveShipmentReview,
  retryShipment,
  retryShipmentCancellation,
  runCourierWork,
  setTrackingNumber,
} from '../app/Services/courier/courierShipmentService';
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

adminCourierRouter.get('/shipments/export', async (req: Request, res: Response): Promise<void> => {
  try {
    res.setHeader('Cache-Control', 'private, no-store');
    const rows = await getSentShipmentPickupRows();
    const missingPickup = rows.filter((row) => !row.pickup_address.trim() || !row.pickup_phone.trim());
    if (missingPickup.length) {
      res.status(409).json({
        success: false,
        error: 'Pickup Information is missing for one or more sent orders. Update the seller Pickup Information before exporting.',
        order_ids: [...new Set(missingPickup.map((row) => row.order_id))],
      });
      return;
    }
    const headers = ['Order ID', 'Pickup Address', 'Pickup Phone Number'];
    const format = String(req.query.format || 'csv').toLowerCase();
    const safeCell = (value: unknown) => {
      const text = String(value ?? '');
      return /^[=+@-]/.test(text) ? `'${text}` : text;
    };
    if (format === 'xls') {
      const xmlEscape = (value: unknown) => safeCell(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
      const rowXml = (values: unknown[]) => `<Row>${values.map((value) => `<Cell><Data ss:Type="String">${xmlEscape(value)}</Data></Cell>`).join('')}</Row>`;
      const xml = `<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="Pickup Information"><Table>${rowXml(headers)}${rows.map((row) => rowXml([row.order_id, row.pickup_address, row.pickup_phone])).join('')}</Table></Worksheet></Workbook>`;
      res.setHeader('Content-Type', 'application/vnd.ms-excel; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="courier-pickup-information.xls"');
      res.send(xml);
      return;
    }
    if (format !== 'csv') {
      res.status(400).json({ success: false, error: 'Unsupported export format.' });
      return;
    }
    const csvCell = (value: unknown) => `"${safeCell(value).replace(/"/g, '""')}"`;
    const csv = '\uFEFF' + [headers, ...rows.map((row) => [row.order_id, row.pickup_address, row.pickup_phone])]
      .map((values) => values.map(csvCell).join(',')).join('\r\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="courier-pickup-information.csv"');
    res.send(csv);
  } catch (error: any) {
    console.error('Courier pickup export failed:', error?.name);
    res.status(500).json({ success: false, error: 'Could not export seller pickup information.' });
  }
});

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


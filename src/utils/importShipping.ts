export const IMPORT_ORIGIN_COUNTRIES = [
  'China',
  'India',
  'Thailand',
  'Vietnam',
  'Turkey',
  'UAE',
  'Malaysia',
  'South Korea',
  'Japan',
  'USA',
  'UK',
  'Germany',
  'Italy',
  'Pakistan',
  'Indonesia',
  'Singapore',
  'Taiwan',
  'Bangladesh',
] as const;

export type PackagingType = 'per_piece' | 'per_carton';
export type ShippingMethod = 'air' | 'sea';
export type CalculationMethod = 'kg' | 'cbm' | 'fixed';
export type CbmInputMode = 'direct' | 'dimensions';

export interface ImportProductShippingConfig {
  origin_country?: string;
  packaging_type?: PackagingType;
  unit_weight?: number;
  carton_weight?: number;
  pieces_per_carton?: number;
  unit_cbm?: number;
  carton_cbm?: number;
  cbm_input_mode?: CbmInputMode;
  dim_length_cm?: number;
  dim_width_cm?: number;
  dim_height_cm?: number;
  minimum_order_quantity?: number;
  minimum_order_unit?: 'pieces' | 'cartons';
  air_shipping_enabled?: boolean;
  air_calculation_method?: CalculationMethod | null;
  air_rate_per_kg?: number;
  air_rate_per_cbm?: number;
  air_fixed_cost?: number;
  sea_shipping_enabled?: boolean;
  sea_calculation_method?: CalculationMethod | null;
  sea_rate_per_kg?: number;
  sea_rate_per_cbm?: number;
  sea_fixed_cost?: number;
}

export interface ImportShippingQuote {
  method: ShippingMethod;
  label: string;
  calculationMethod: CalculationMethod;
  calculationLabel: string;
  rate: number;
  unitLabel: string;
  cost: number;
  isFixed: boolean;
}

export interface OrderItemImportSnapshot {
  origin_country?: string;
  packaging_type?: PackagingType;
  selected_shipping_method?: ShippingMethod | 'legacy';
  selected_calculation_method?: CalculationMethod | 'legacy';
  shipping_rate_snapshot?: number;
  shipping_fixed_cost_snapshot?: number;
  unit_weight_snapshot?: number;
  carton_weight_snapshot?: number;
  unit_cbm_snapshot?: number;
  carton_cbm_snapshot?: number;
  pieces_per_carton_snapshot?: number;
  moq_snapshot?: number;
  total_weight_snapshot?: number;
  total_cbm_snapshot?: number;
  ordered_quantity: number;
  total_pieces: number;
  import_shipping_cost: number;
}

export interface ImportLineMetricsResult {
  isImporter: boolean;
  isSmartConfigured: boolean;
  originCountry: string;
  packagingType: PackagingType;
  minimumOrderQuantity: number;
  minimumOrderUnit: 'pieces' | 'cartons';
  minimumTotalPieces: number;
  piecesPerCarton: number;
  unitWeightKg: number;
  cartonWeightKg: number;
  effectiveUnitOrCartonWeightKg: number;
  unitCbm: number;
  cartonCbm: number;
  effectiveUnitOrCartonCbm: number;
  orderedQuantity: number;
  totalPieces: number;
  totalWeightKg: number;
  totalCbm: number;
  isMoqValid: boolean;
  isIntegerQty: boolean;
  quotes: ImportShippingQuote[];
  airQuote: ImportShippingQuote | null;
  seaQuote: ImportShippingQuote | null;
  defaultShippingMethod: ShippingMethod | null;
  selectedQuote: ImportShippingQuote | null;
  selectedShippingMethod: ShippingMethod | 'legacy';
  selectedCalculationMethod: CalculationMethod | 'legacy';
  shippingRateSnapshot: number;
  shippingFixedCostSnapshot: number;
  importShippingCost: number;
  requestedMethodInvalid: boolean;
  snapshot: OrderItemImportSnapshot;
}

export function roundMoney(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.round(val * 100) / 100;
}

export function roundWeight(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.round(val * 10000) / 10000;
}

export function roundCbm(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.round(val * 1_000_000) / 1_000_000;
}

export function computeCbmFromDimensions(
  lengthCm?: number | null,
  widthCm?: number | null,
  heightCm?: number | null
): number {
  const l = Number(lengthCm);
  const w = Number(widthCm);
  const h = Number(heightCm);
  if (!Number.isFinite(l) || !Number.isFinite(w) || !Number.isFinite(h) || l <= 0 || w <= 0 || h <= 0) {
    return 0;
  }
  return roundCbm((l * w * h) / 1_000_000);
}

export function isImporterProductRecord(product: any): boolean {
  if (!product) return false;
  const seg = String(product.segment || '').trim().toLowerCase();
  const vt = String(product.vendor_type || '').trim().toLowerCase();
  return seg === 'import' || vt === 'importer' || vt === 'import';
}

export function hasSmartImportShipping(product: any): boolean {
  if (!isImporterProductRecord(product)) return false;
  return Boolean(product?.air_shipping_enabled || product?.sea_shipping_enabled);
}

function toPositiveNumber(val: unknown): number | undefined {
  if (val === null || val === undefined || val === '') return undefined;
  const num = Number(val);
  if (!Number.isFinite(num)) return undefined;
  return num;
}

function formatCalcMethodLabel(method: CalculationMethod): string {
  if (method === 'kg') return 'KG Based';
  if (method === 'cbm') return 'CBM Based';
  return 'Fixed Shipping Cost';
}

function formatCalcUnitLabel(method: CalculationMethod): string {
  if (method === 'kg') return '/KG';
  if (method === 'cbm') return '/CBM';
  return 'Fixed';
}

export function validateImporterProductConfig(
  input: any,
  options: { requireAtLeastOneShippingMode?: boolean } = {}
): {
  valid: boolean;
  errors: string[];
  fieldErrors: Record<string, string>;
  normalized: ImportProductShippingConfig & {
    country_source?: string;
    weight_kg: number;
    moq: number;
  };
} {
  const errors: string[] = [];
  const fieldErrors: Record<string, string> = {};
  const addError = (field: string, msg: string) => {
    if (!fieldErrors[field]) fieldErrors[field] = msg;
    errors.push(msg);
  };

  const originCountry = String(input?.origin_country ?? input?.country_source ?? '').trim();
  if (!originCountry) {
    addError('origin_country', 'Origin country is required for importer products.');
  }

  const rawPackaging = String(input?.packaging_type || 'per_piece').trim().toLowerCase();
  if (rawPackaging !== 'per_piece' && rawPackaging !== 'per_carton') {
    addError('packaging_type', 'Packaging type must be either Per Piece or Per Carton.');
  }
  const packagingType: PackagingType = rawPackaging === 'per_carton' ? 'per_carton' : 'per_piece';

  const rawMoq = toPositiveNumber(input?.minimum_order_quantity ?? input?.moq ?? 1);
  if (rawMoq === undefined || rawMoq < 1 || !Number.isInteger(rawMoq)) {
    addError('minimum_order_quantity', 'Minimum Order Quantity (MOQ) must be a positive whole number (at least 1).');
  }
  const minimumOrderQuantity = rawMoq && rawMoq >= 1 ? Math.floor(rawMoq) : 1;
  const minimumOrderUnit: 'pieces' | 'cartons' = packagingType === 'per_carton' ? 'cartons' : 'pieces';

  const airEnabled = Boolean(input?.air_shipping_enabled);
  const seaEnabled = Boolean(input?.sea_shipping_enabled);
  const airMethodPre = airEnabled ? String(input?.air_calculation_method || '').trim().toLowerCase() : '';
  const seaMethodPre = seaEnabled ? String(input?.sea_calculation_method || '').trim().toLowerCase() : '';
  const needsCbm = airMethodPre === 'cbm' || seaMethodPre === 'cbm';

  const rawCbmMode = String(input?.cbm_input_mode || 'dimensions').trim().toLowerCase();
  const cbmInputMode: CbmInputMode = rawCbmMode === 'direct' ? 'direct' : 'dimensions';

  const dimLengthCm = toPositiveNumber(input?.dim_length_cm);
  const dimWidthCm = toPositiveNumber(input?.dim_width_cm);
  const dimHeightCm = toPositiveNumber(input?.dim_height_cm);

  let unitWeight: number | undefined;
  let cartonWeight: number | undefined;
  let piecesPerCarton: number | undefined;
  let unitCbm: number | undefined;
  let cartonCbm: number | undefined;
  let effectiveWeightKg = 0;
  let effectiveCbm = 0;

  if (packagingType === 'per_piece') {
    const rawUnitWeight = toPositiveNumber(input?.unit_weight ?? input?.weight_kg);
    if (rawUnitWeight === undefined || rawUnitWeight <= 0) {
      addError('unit_weight', 'Weight Per Piece (KG) must be greater than 0.');
    } else {
      unitWeight = roundWeight(rawUnitWeight);
      effectiveWeightKg = unitWeight;
    }

    if (needsCbm) {
      if (cbmInputMode === 'dimensions') {
        const hasAnyDim =
          input?.dim_length_cm !== undefined ||
          input?.dim_width_cm !== undefined ||
          input?.dim_height_cm !== undefined;
        if (hasAnyDim) {
          if ((dimLengthCm ?? 0) <= 0 || (dimWidthCm ?? 0) <= 0 || (dimHeightCm ?? 0) <= 0) {
            addError('dimensions', 'Length (CM), Width (CM), and Height (CM) must all be greater than 0.');
          } else {
            unitCbm = computeCbmFromDimensions(dimLengthCm, dimWidthCm, dimHeightCm);
            effectiveCbm = unitCbm;
          }
        }
      } else {
        const rawUnitCbm = toPositiveNumber(input?.unit_cbm);
        if (rawUnitCbm !== undefined) {
          if (rawUnitCbm <= 0) {
            addError('unit_cbm', 'Unit CBM must be greater than 0 when provided.');
          } else {
            unitCbm = roundCbm(rawUnitCbm);
            effectiveCbm = unitCbm;
          }
        }
      }
    }
  } else {
    const rawPpc = toPositiveNumber(input?.pieces_per_carton);
    if (rawPpc === undefined || rawPpc < 1 || !Number.isInteger(rawPpc)) {
      addError('pieces_per_carton', 'Pieces Per Carton must be a positive whole number (at least 1).');
    } else {
      piecesPerCarton = Math.floor(rawPpc);
    }

    const rawCartonWeight = toPositiveNumber(input?.carton_weight ?? input?.weight_kg);
    if (rawCartonWeight === undefined || rawCartonWeight <= 0) {
      addError('carton_weight', 'Weight Per Carton (KG) must be greater than 0.');
    } else {
      cartonWeight = roundWeight(rawCartonWeight);
      effectiveWeightKg = cartonWeight;
    }

    if (needsCbm) {
      if (cbmInputMode === 'dimensions') {
        const hasAnyDim =
          input?.dim_length_cm !== undefined ||
          input?.dim_width_cm !== undefined ||
          input?.dim_height_cm !== undefined;
        if (hasAnyDim) {
          if ((dimLengthCm ?? 0) <= 0 || (dimWidthCm ?? 0) <= 0 || (dimHeightCm ?? 0) <= 0) {
            addError('dimensions', 'Carton Length (CM), Width (CM), and Height (CM) must all be greater than 0.');
          } else {
            cartonCbm = computeCbmFromDimensions(dimLengthCm, dimWidthCm, dimHeightCm);
            effectiveCbm = cartonCbm;
          }
        }
      } else {
        const rawCartonCbm = toPositiveNumber(input?.carton_cbm);
        if (rawCartonCbm !== undefined) {
          if (rawCartonCbm <= 0) {
            addError('carton_cbm', 'Volume Per Carton (CBM) must be greater than 0 when provided.');
          } else {
            cartonCbm = roundCbm(rawCartonCbm);
            effectiveCbm = cartonCbm;
          }
        }
      }
    }
  }

  const validateMode = (modeKey: 'air' | 'sea') => {
    const label = modeKey === 'air' ? 'Air Shipping' : 'Sea Shipping';
    const enabled = Boolean(input?.[`${modeKey}_shipping_enabled`]);
    if (!enabled) {
      return {
        enabled: false,
        method: null as CalculationMethod | null,
        ratePerKg: undefined as number | undefined,
        ratePerCbm: undefined as number | undefined,
        fixedCost: undefined as number | undefined,
      };
    }

    const rawMethod = String(input?.[`${modeKey}_calculation_method`] || '').trim().toLowerCase();
    if (rawMethod !== 'kg' && rawMethod !== 'cbm' && rawMethod !== 'fixed') {
      addError(`${modeKey}_calculation_method`, `${label}: Please select exactly one calculation method (KG, CBM, or Fixed).`);
      return {
        enabled: true,
        method: null as CalculationMethod | null,
        ratePerKg: undefined,
        ratePerCbm: undefined,
        fixedCost: undefined,
      };
    }

    const method = rawMethod as CalculationMethod;
    const rawKg = toPositiveNumber(input?.[`${modeKey}_rate_per_kg`]);
    const rawCbm = toPositiveNumber(input?.[`${modeKey}_rate_per_cbm`]);
    const rawFixed = toPositiveNumber(input?.[`${modeKey}_fixed_cost`]);

    // Guard against multi-method tampering in API payloads
    const activePositiveFields = [
      rawKg !== undefined && rawKg > 0 ? 'kg' : null,
      rawCbm !== undefined && rawCbm > 0 ? 'cbm' : null,
      rawFixed !== undefined && rawFixed > 0 ? 'fixed' : null,
    ].filter(Boolean);

    if (activePositiveFields.some((f) => f !== method)) {
      addError(
        `${modeKey}_calculation_method`,
        `${label} supports only one calculation method at a time (found conflicting rate fields for ${activePositiveFields.join(', ')}).`
      );
    }

    if (method === 'kg') {
      if (rawKg === undefined || rawKg <= 0) {
        addError(`${modeKey}_rate_per_kg`, `${label} KG Rate must be greater than 0.`);
      }
      return {
        enabled: true,
        method,
        ratePerKg: rawKg && rawKg > 0 ? roundMoney(rawKg) : undefined,
        ratePerCbm: undefined,
        fixedCost: undefined,
      };
    }

    if (method === 'cbm') {
      if (rawCbm === undefined || rawCbm <= 0) {
        addError(`${modeKey}_rate_per_cbm`, `${label} CBM Rate must be greater than 0.`);
      }
      if (effectiveCbm <= 0) {
        addError(
          packagingType === 'per_carton' ? 'carton_cbm' : 'unit_cbm',
          `${label} uses CBM Based calculation, so valid CBM (direct or CM dimensions) > 0 is required.`
        );
      }
      return {
        enabled: true,
        method,
        ratePerKg: undefined,
        ratePerCbm: rawCbm && rawCbm > 0 ? roundMoney(rawCbm) : undefined,
        fixedCost: undefined,
      };
    }

    if (rawFixed === undefined || rawFixed <= 0) {
      addError(`${modeKey}_fixed_cost`, `${label} Fixed Shipping Cost must be greater than 0.`);
    }
    return {
      enabled: true,
      method,
      ratePerKg: undefined,
      ratePerCbm: undefined,
      fixedCost: rawFixed && rawFixed > 0 ? roundMoney(rawFixed) : undefined,
    };
  };

  const air = validateMode('air');
  const sea = validateMode('sea');

  if (options.requireAtLeastOneShippingMode && !air.enabled && !sea.enabled) {
    addError('shipping_modes', 'Please enable at least one shipping method (Air Shipping or Sea Shipping).');
  }

  return {
    valid: errors.length === 0,
    errors,
    fieldErrors,
    normalized: {
      origin_country: originCountry,
      country_source: originCountry,
      packaging_type: packagingType,
      unit_weight: packagingType === 'per_piece' ? unitWeight : undefined,
      carton_weight: packagingType === 'per_carton' ? cartonWeight : undefined,
      pieces_per_carton: packagingType === 'per_carton' ? piecesPerCarton : undefined,
      unit_cbm: needsCbm && packagingType === 'per_piece' ? unitCbm : undefined,
      carton_cbm: needsCbm && packagingType === 'per_carton' ? cartonCbm : undefined,
      cbm_input_mode: needsCbm ? cbmInputMode : 'direct',
      dim_length_cm: needsCbm && cbmInputMode === 'dimensions' ? dimLengthCm : undefined,
      dim_width_cm: needsCbm && cbmInputMode === 'dimensions' ? dimWidthCm : undefined,
      dim_height_cm: needsCbm && cbmInputMode === 'dimensions' ? dimHeightCm : undefined,
      minimum_order_quantity: minimumOrderQuantity,
      minimum_order_unit: minimumOrderUnit,
      moq: minimumOrderQuantity,
      weight_kg: effectiveWeightKg > 0 ? effectiveWeightKg : 0.5,
      air_shipping_enabled: air.enabled,
      air_calculation_method: air.method,
      air_rate_per_kg: air.ratePerKg,
      air_rate_per_cbm: air.ratePerCbm,
      air_fixed_cost: air.fixedCost,
      sea_shipping_enabled: sea.enabled,
      sea_calculation_method: sea.method,
      sea_rate_per_kg: sea.ratePerKg,
      sea_rate_per_cbm: sea.ratePerCbm,
      sea_fixed_cost: sea.fixedCost,
    },
  };
}

export function calculateImportLineMetrics(
  product: any,
  rawOrderedQuantity: number,
  requestedMethod?: ShippingMethod | null
): ImportLineMetricsResult {
  const isImporter = isImporterProductRecord(product);
  const isSmartConfigured = hasSmartImportShipping(product);

  const originCountry = String(
    product?.origin_country || product?.originCountry || product?.country_source || 'China'
  ).trim();

  const packagingType: PackagingType =
    String(product?.packaging_type || 'per_piece').toLowerCase() === 'per_carton'
      ? 'per_carton'
      : 'per_piece';

  const minimumOrderQuantity = Math.max(
    1,
    Math.floor(Number(product?.minimum_order_quantity ?? product?.moq ?? 1) || 1)
  );
  const minimumOrderUnit: 'pieces' | 'cartons' =
    packagingType === 'per_carton' ? 'cartons' : 'pieces';

  const piecesPerCarton =
    packagingType === 'per_carton'
      ? Math.max(1, Math.floor(Number(product?.pieces_per_carton || 1) || 1))
      : 1;

  const minimumTotalPieces =
    packagingType === 'per_carton' ? minimumOrderQuantity * piecesPerCarton : minimumOrderQuantity;

  const numericQty = Number(rawOrderedQuantity);
  const isIntegerQty = Number.isFinite(numericQty) && Number.isInteger(numericQty) && numericQty >= 1;
  const orderedQuantity = Number.isFinite(numericQty) && numericQty > 0 ? Math.floor(numericQty) : 1;
  const isMoqValid = isIntegerQty && orderedQuantity >= minimumOrderQuantity;

  const unitWeightKg = roundWeight(
    Number(product?.unit_weight ?? (packagingType === 'per_piece' ? product?.weight_kg : 0) ?? 0) ||
      (packagingType === 'per_piece' ? 1.5 : 0)
  );
  const cartonWeightKg = roundWeight(
    Number(product?.carton_weight ?? (packagingType === 'per_carton' ? product?.weight_kg : 0) ?? 0) ||
      (packagingType === 'per_carton' ? 1.5 : 0)
  );
  const effectiveUnitOrCartonWeightKg =
    packagingType === 'per_carton'
      ? cartonWeightKg || Number(product?.weight_kg || 1.5)
      : unitWeightKg || Number(product?.weight_kg || 1.5);

  const fallbackDimCbm = computeCbmFromDimensions(
    product?.dim_length_cm,
    product?.dim_width_cm,
    product?.dim_height_cm
  );

  const rawUnitCbmVal = Number(product?.unit_cbm || 0);
  const rawCartonCbmVal = Number(product?.carton_cbm || 0);
  const unitCbm = roundCbm(
    rawUnitCbmVal > 0 ? rawUnitCbmVal : packagingType === 'per_piece' ? fallbackDimCbm : 0
  );
  const cartonCbm = roundCbm(
    rawCartonCbmVal > 0 ? rawCartonCbmVal : packagingType === 'per_carton' ? fallbackDimCbm : 0
  );
  const effectiveUnitOrCartonCbm = packagingType === 'per_carton' ? cartonCbm : unitCbm;

  const totalPieces =
    packagingType === 'per_carton' ? orderedQuantity * piecesPerCarton : orderedQuantity;
  const totalWeightKg = roundWeight(effectiveUnitOrCartonWeightKg * orderedQuantity);
  const totalCbm = roundCbm(effectiveUnitOrCartonCbm * orderedQuantity);

  const buildQuote = (mode: ShippingMethod): ImportShippingQuote | null => {
    const enabled = Boolean(product?.[`${mode}_shipping_enabled`]);
    if (!enabled) return null;
    const calcMethodRaw = String(product?.[`${mode}_calculation_method`] || '').toLowerCase();
    if (calcMethodRaw !== 'kg' && calcMethodRaw !== 'cbm' && calcMethodRaw !== 'fixed') {
      return null;
    }
    const calcMethod = calcMethodRaw as CalculationMethod;
    const label = mode === 'air' ? 'Air Shipping' : 'Sea Shipping';

    if (calcMethod === 'kg') {
      const rate = roundMoney(Number(product?.[`${mode}_rate_per_kg`] || 0));
      return {
        method: mode,
        label,
        calculationMethod: 'kg',
        calculationLabel: formatCalcMethodLabel('kg'),
        rate,
        unitLabel: formatCalcUnitLabel('kg'),
        cost: roundMoney(totalWeightKg * rate),
        isFixed: false,
      };
    }

    if (calcMethod === 'cbm') {
      const rate = roundMoney(Number(product?.[`${mode}_rate_per_cbm`] || 0));
      return {
        method: mode,
        label,
        calculationMethod: 'cbm',
        calculationLabel: formatCalcMethodLabel('cbm'),
        rate,
        unitLabel: formatCalcUnitLabel('cbm'),
        cost: roundMoney(totalCbm * rate),
        isFixed: false,
      };
    }

    const fixedCost = roundMoney(Number(product?.[`${mode}_fixed_cost`] || 0));
    return {
      method: mode,
      label,
      calculationMethod: 'fixed',
      calculationLabel: formatCalcMethodLabel('fixed'),
      rate: fixedCost,
      unitLabel: formatCalcUnitLabel('fixed'),
      cost: fixedCost,
      isFixed: true,
    };
  };

  const airQuote = isSmartConfigured ? buildQuote('air') : null;
  const seaQuote = isSmartConfigured ? buildQuote('sea') : null;
  const quotes = [airQuote, seaQuote].filter(Boolean) as ImportShippingQuote[];

  let defaultShippingMethod: ShippingMethod | null = null;
  if (quotes.length === 1) {
    defaultShippingMethod = quotes[0].method;
  } else if (quotes.length === 2 && airQuote && seaQuote) {
    // Pre-select cheapest calculated option (on exact tie, prefer sea first as economical default)
    defaultShippingMethod = seaQuote.cost <= airQuote.cost ? 'sea' : 'air';
  }

  let requestedMethodInvalid = false;
  let selectedQuote: ImportShippingQuote | null = null;
  if (isSmartConfigured && quotes.length > 0) {
    if (requestedMethod === 'air' || requestedMethod === 'sea') {
      const matched = quotes.find((q) => q.method === requestedMethod) || null;
      if (matched) {
        selectedQuote = matched;
      } else {
        requestedMethodInvalid = true;
        selectedQuote = quotes.find((q) => q.method === defaultShippingMethod) || quotes[0];
      }
    } else if (requestedMethod) {
      requestedMethodInvalid = true;
      selectedQuote = quotes.find((q) => q.method === defaultShippingMethod) || quotes[0];
    } else {
      selectedQuote = quotes.find((q) => q.method === defaultShippingMethod) || quotes[0];
    }
  }

  // Legacy flat import cost fallback when smart Air/Sea shipping is not yet configured
  const legacyUnitCost = Number(product?.bd_import_cost ?? product?.import_cost_bdt ?? 0);
  const legacyTotalCost =
    isImporter && !isSmartConfigured
      ? roundMoney((Number.isFinite(legacyUnitCost) && legacyUnitCost >= 0 ? legacyUnitCost : 250) * orderedQuantity)
      : 0;

  const selectedShippingMethod: ShippingMethod | 'legacy' = selectedQuote
    ? selectedQuote.method
    : 'legacy';
  const selectedCalculationMethod: CalculationMethod | 'legacy' = selectedQuote
    ? selectedQuote.calculationMethod
    : 'legacy';
  const shippingRateSnapshot =
    selectedQuote && !selectedQuote.isFixed
      ? selectedQuote.rate
      : selectedQuote
      ? 0
      : roundMoney(Number.isFinite(legacyUnitCost) ? legacyUnitCost : 250);
  const shippingFixedCostSnapshot = selectedQuote && selectedQuote.isFixed ? selectedQuote.cost : 0;
  const importShippingCost = selectedQuote ? selectedQuote.cost : legacyTotalCost;

  const snapshot: OrderItemImportSnapshot = {
    origin_country: originCountry,
    packaging_type: packagingType,
    selected_shipping_method: selectedShippingMethod,
    selected_calculation_method: selectedCalculationMethod,
    shipping_rate_snapshot: shippingRateSnapshot,
    shipping_fixed_cost_snapshot: shippingFixedCostSnapshot,
    unit_weight_snapshot: packagingType === 'per_piece' ? effectiveUnitOrCartonWeightKg : undefined,
    carton_weight_snapshot: packagingType === 'per_carton' ? effectiveUnitOrCartonWeightKg : undefined,
    unit_cbm_snapshot: packagingType === 'per_piece' ? effectiveUnitOrCartonCbm : undefined,
    carton_cbm_snapshot: packagingType === 'per_carton' ? effectiveUnitOrCartonCbm : undefined,
    pieces_per_carton_snapshot: packagingType === 'per_carton' ? piecesPerCarton : undefined,
    moq_snapshot: minimumOrderQuantity,
    total_weight_snapshot: totalWeightKg,
    total_cbm_snapshot: totalCbm,
    ordered_quantity: orderedQuantity,
    total_pieces: totalPieces,
    import_shipping_cost: importShippingCost,
  };

  return {
    isImporter,
    isSmartConfigured,
    originCountry,
    packagingType,
    minimumOrderQuantity,
    minimumOrderUnit,
    minimumTotalPieces,
    piecesPerCarton,
    unitWeightKg,
    cartonWeightKg,
    effectiveUnitOrCartonWeightKg,
    unitCbm,
    cartonCbm,
    effectiveUnitOrCartonCbm,
    orderedQuantity,
    totalPieces,
    totalWeightKg,
    totalCbm,
    isMoqValid,
    isIntegerQty,
    quotes,
    airQuote,
    seaQuote,
    defaultShippingMethod,
    selectedQuote,
    selectedShippingMethod,
    selectedCalculationMethod,
    shippingRateSnapshot,
    shippingFixedCostSnapshot,
    importShippingCost,
    requestedMethodInvalid,
    snapshot,
  };
}

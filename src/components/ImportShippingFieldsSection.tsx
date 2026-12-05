import React from 'react';
import {
  Globe,
  Package,
  Boxes,
  Plane,
  Ship,
  Scale,
  Ruler,
  Info,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import {
  PackagingType,
  CalculationMethod,
  CbmInputMode,
  computeCbmFromDimensions,
} from '../utils/importShipping';
import { usePublicLocations, resolveOriginCountryOptions } from '../services/locationService';

export interface ImportShippingFormState {
  origin_country: string;
  packaging_type: PackagingType;
  unit_weight: string;
  carton_weight: string;
  pieces_per_carton: string;
  cbm_input_mode: CbmInputMode;
  unit_cbm: string;
  carton_cbm: string;
  dim_length_cm: string;
  dim_width_cm: string;
  dim_height_cm: string;
  minimum_order_quantity: string;
  air_shipping_enabled: boolean;
  air_calculation_method: CalculationMethod | null;
  air_rate_per_kg: string;
  air_rate_per_cbm: string;
  air_fixed_cost: string;
  sea_shipping_enabled: boolean;
  sea_calculation_method: CalculationMethod | null;
  sea_rate_per_kg: string;
  sea_rate_per_cbm: string;
  sea_fixed_cost: string;
}

export function createDefaultImportShippingState(product?: any): ImportShippingFormState {
  const pkgType: PackagingType =
    String(product?.packaging_type || 'per_piece').toLowerCase() === 'per_carton'
      ? 'per_carton'
      : 'per_piece';
  const hasDimensions =
    Number(product?.dim_length_cm || 0) > 0 ||
    Number(product?.dim_width_cm || 0) > 0 ||
    Number(product?.dim_height_cm || 0) > 0;
  const hasDirectCbm =
    Number(product?.unit_cbm || 0) > 0 || Number(product?.carton_cbm || 0) > 0;
  const cbmMode: CbmInputMode =
    String(product?.cbm_input_mode || '').toLowerCase() === 'direct' &&
    hasDirectCbm &&
    !hasDimensions
      ? 'direct'
      : 'dimensions';

  const airMethodRaw = String(product?.air_calculation_method || '').toLowerCase();
  const airMethod: CalculationMethod | null =
    airMethodRaw === 'kg' || airMethodRaw === 'cbm' || airMethodRaw === 'fixed'
      ? (airMethodRaw as CalculationMethod)
      : product?.air_shipping_enabled
      ? 'kg'
      : null;

  const seaMethodRaw = String(product?.sea_calculation_method || '').toLowerCase();
  const seaMethod: CalculationMethod | null =
    seaMethodRaw === 'kg' || seaMethodRaw === 'cbm' || seaMethodRaw === 'fixed'
      ? (seaMethodRaw as CalculationMethod)
      : product?.sea_shipping_enabled
      ? 'cbm'
      : null;

  const defaultWeight =
    product?.weight_kg !== undefined && product?.weight_kg !== null
      ? String(product.weight_kg)
      : '1';

  return {
    origin_country: product?.origin_country || product?.country_source || 'China',
    packaging_type: pkgType,
    unit_weight:
      product?.unit_weight !== undefined && product?.unit_weight !== null
        ? String(product.unit_weight)
        : pkgType === 'per_piece'
        ? defaultWeight
        : '',
    carton_weight:
      product?.carton_weight !== undefined && product?.carton_weight !== null
        ? String(product.carton_weight)
        : pkgType === 'per_carton'
        ? defaultWeight
        : '',
    pieces_per_carton:
      product?.pieces_per_carton !== undefined && product?.pieces_per_carton !== null
        ? String(product.pieces_per_carton)
        : '12',
    cbm_input_mode: cbmMode,
    unit_cbm:
      product?.unit_cbm !== undefined && product?.unit_cbm !== null
        ? String(product.unit_cbm)
        : '',
    carton_cbm:
      product?.carton_cbm !== undefined && product?.carton_cbm !== null
        ? String(product.carton_cbm)
        : '',
    dim_length_cm:
      product?.dim_length_cm !== undefined && product?.dim_length_cm !== null
        ? String(product.dim_length_cm)
        : '',
    dim_width_cm:
      product?.dim_width_cm !== undefined && product?.dim_width_cm !== null
        ? String(product.dim_width_cm)
        : '',
    dim_height_cm:
      product?.dim_height_cm !== undefined && product?.dim_height_cm !== null
        ? String(product.dim_height_cm)
        : '',
    minimum_order_quantity:
      product?.minimum_order_quantity !== undefined && product?.minimum_order_quantity !== null
        ? String(product.minimum_order_quantity)
        : product?.moq !== undefined && product?.moq !== null
        ? String(product.moq)
        : '1',
    air_shipping_enabled: Boolean(product?.air_shipping_enabled),
    air_calculation_method: product?.air_shipping_enabled ? airMethod : null,
    air_rate_per_kg:
      product?.air_rate_per_kg !== undefined && product?.air_rate_per_kg !== null
        ? String(product.air_rate_per_kg)
        : '',
    air_rate_per_cbm:
      product?.air_rate_per_cbm !== undefined && product?.air_rate_per_cbm !== null
        ? String(product.air_rate_per_cbm)
        : '',
    air_fixed_cost:
      product?.air_fixed_cost !== undefined && product?.air_fixed_cost !== null
        ? String(product.air_fixed_cost)
        : '',
    sea_shipping_enabled: Boolean(product?.sea_shipping_enabled),
    sea_calculation_method: product?.sea_shipping_enabled ? seaMethod : null,
    sea_rate_per_kg:
      product?.sea_rate_per_kg !== undefined && product?.sea_rate_per_kg !== null
        ? String(product.sea_rate_per_kg)
        : '',
    sea_rate_per_cbm:
      product?.sea_rate_per_cbm !== undefined && product?.sea_rate_per_cbm !== null
        ? String(product.sea_rate_per_cbm)
        : '',
    sea_fixed_cost:
      product?.sea_fixed_cost !== undefined && product?.sea_fixed_cost !== null
        ? String(product.sea_fixed_cost)
        : '',
  };
}

export function buildImportShippingPayload(state: ImportShippingFormState) {
  const isCarton = state.packaging_type === 'per_carton';
  const needsCbm =
    (state.air_shipping_enabled && state.air_calculation_method === 'cbm') ||
    (state.sea_shipping_enabled && state.sea_calculation_method === 'cbm');

  const dimL = needsCbm && state.dim_length_cm ? parseFloat(state.dim_length_cm) : undefined;
  const dimW = needsCbm && state.dim_width_cm ? parseFloat(state.dim_width_cm) : undefined;
  const dimH = needsCbm && state.dim_height_cm ? parseFloat(state.dim_height_cm) : undefined;
  const computedDimCbm =
    needsCbm && state.cbm_input_mode === 'dimensions'
      ? computeCbmFromDimensions(dimL, dimW, dimH)
      : 0;

  const unitWeightNum = !isCarton && state.unit_weight ? parseFloat(state.unit_weight) : undefined;
  const cartonWeightNum = isCarton && state.carton_weight ? parseFloat(state.carton_weight) : undefined;
  const ppcNum = isCarton && state.pieces_per_carton ? parseInt(state.pieces_per_carton, 10) : undefined;

  const resolvedUnitCbm =
    needsCbm && !isCarton
      ? state.cbm_input_mode === 'dimensions'
        ? computedDimCbm > 0
          ? computedDimCbm
          : undefined
        : state.unit_cbm
        ? parseFloat(state.unit_cbm)
        : undefined
      : undefined;

  const resolvedCartonCbm =
    needsCbm && isCarton
      ? state.cbm_input_mode === 'dimensions'
        ? computedDimCbm > 0
          ? computedDimCbm
          : undefined
        : state.carton_cbm
        ? parseFloat(state.carton_cbm)
        : undefined
      : undefined;

  const moqNum = state.minimum_order_quantity ? parseInt(state.minimum_order_quantity, 10) : 1;
  const effectiveWeight = isCarton ? cartonWeightNum : unitWeightNum;

  return {
    origin_country: state.origin_country.trim(),
    country_source: state.origin_country.trim(),
    packaging_type: state.packaging_type,
    unit_weight: unitWeightNum,
    carton_weight: cartonWeightNum,
    pieces_per_carton: ppcNum,
    cbm_input_mode: needsCbm ? state.cbm_input_mode : ('direct' as const),
    unit_cbm: resolvedUnitCbm,
    carton_cbm: resolvedCartonCbm,
    dim_length_cm: needsCbm && state.cbm_input_mode === 'dimensions' ? dimL : undefined,
    dim_width_cm: needsCbm && state.cbm_input_mode === 'dimensions' ? dimW : undefined,
    dim_height_cm: needsCbm && state.cbm_input_mode === 'dimensions' ? dimH : undefined,
    minimum_order_quantity: moqNum,
    minimum_order_unit: isCarton ? ('cartons' as const) : ('pieces' as const),
    moq: moqNum,
    weight_kg: effectiveWeight && effectiveWeight > 0 ? effectiveWeight : 0.5,
    air_shipping_enabled: state.air_shipping_enabled,
    air_calculation_method: state.air_shipping_enabled ? state.air_calculation_method : null,
    air_rate_per_kg:
      state.air_shipping_enabled && state.air_calculation_method === 'kg' && state.air_rate_per_kg
        ? parseFloat(state.air_rate_per_kg)
        : undefined,
    air_rate_per_cbm:
      state.air_shipping_enabled && state.air_calculation_method === 'cbm' && state.air_rate_per_cbm
        ? parseFloat(state.air_rate_per_cbm)
        : undefined,
    air_fixed_cost:
      state.air_shipping_enabled && state.air_calculation_method === 'fixed' && state.air_fixed_cost
        ? parseFloat(state.air_fixed_cost)
        : undefined,
    sea_shipping_enabled: state.sea_shipping_enabled,
    sea_calculation_method: state.sea_shipping_enabled ? state.sea_calculation_method : null,
    sea_rate_per_kg:
      state.sea_shipping_enabled && state.sea_calculation_method === 'kg' && state.sea_rate_per_kg
        ? parseFloat(state.sea_rate_per_kg)
        : undefined,
    sea_rate_per_cbm:
      state.sea_shipping_enabled && state.sea_calculation_method === 'cbm' && state.sea_rate_per_cbm
        ? parseFloat(state.sea_rate_per_cbm)
        : undefined,
    sea_fixed_cost:
      state.sea_shipping_enabled && state.sea_calculation_method === 'fixed' && state.sea_fixed_cost
        ? parseFloat(state.sea_fixed_cost)
        : undefined,
  };
}

interface ImportShippingFieldsSectionProps {
  value: ImportShippingFormState;
  onChange: (next: ImportShippingFormState) => void;
  legacyImportCost?: number;
  isEditMode?: boolean;
}

export const ImportShippingFieldsSection: React.FC<ImportShippingFieldsSectionProps> = ({
  value,
  onChange,
  legacyImportCost,
  isEditMode = false,
}) => {
  const isCarton = value.packaging_type === 'per_carton';
  const moqInt = Math.max(1, parseInt(value.minimum_order_quantity || '1', 10) || 1);
  const ppcInt = Math.max(1, parseInt(value.pieces_per_carton || '1', 10) || 1);
  const minimumTotalPieces = isCarton ? moqInt * ppcInt : moqInt;

  const computedDimCbm = computeCbmFromDimensions(
    parseFloat(value.dim_length_cm || '0'),
    parseFloat(value.dim_width_cm || '0'),
    parseFloat(value.dim_height_cm || '0')
  );

  const effectiveCbm =
    value.cbm_input_mode === 'dimensions'
      ? computedDimCbm
      : parseFloat((isCarton ? value.carton_cbm : value.unit_cbm) || '0') || 0;

  const airUsesCbm = value.air_shipping_enabled && value.air_calculation_method === 'cbm';
  const seaUsesCbm = value.sea_shipping_enabled && value.sea_calculation_method === 'cbm';
  const needsCbm = airUsesCbm || seaUsesCbm;

  const cbmAppliedModes = [
    airUsesCbm ? 'Air Shipping' : null,
    seaUsesCbm ? 'Sea Shipping' : null,
  ].filter(Boolean) as string[];

  const isLegacyUnconfigured =
    isEditMode && !value.air_shipping_enabled && !value.sea_shipping_enabled && Number(legacyImportCost || 0) > 0;

  const { locations } = usePublicLocations();
  const showOriginCountryField = locations.displaySettings?.importer_form?.show_country !== false;
  const countryList = resolveOriginCountryOptions(locations.countries, value.origin_country);

  const updateField = <K extends keyof ImportShippingFormState>(
    key: K,
    val: ImportShippingFormState[K]
  ) => {
    onChange({ ...value, [key]: val });
  };

  const handleToggleMode = (mode: 'air' | 'sea') => {
    if (mode === 'air') {
      const nextEnabled = !value.air_shipping_enabled;
      onChange({
        ...value,
        air_shipping_enabled: nextEnabled,
        air_calculation_method: nextEnabled ? value.air_calculation_method || 'kg' : null,
        air_rate_per_kg: nextEnabled ? value.air_rate_per_kg : '',
        air_rate_per_cbm: nextEnabled ? value.air_rate_per_cbm : '',
        air_fixed_cost: nextEnabled ? value.air_fixed_cost : '',
      });
    } else {
      const nextEnabled = !value.sea_shipping_enabled;
      onChange({
        ...value,
        sea_shipping_enabled: nextEnabled,
        sea_calculation_method: nextEnabled ? value.sea_calculation_method || 'cbm' : null,
        sea_rate_per_kg: nextEnabled ? value.sea_rate_per_kg : '',
        sea_rate_per_cbm: nextEnabled ? value.sea_rate_per_cbm : '',
        sea_fixed_cost: nextEnabled ? value.sea_fixed_cost : '',
      });
    }
  };

  const handleSelectCalcMethod = (mode: 'air' | 'sea', method: CalculationMethod) => {
    if (mode === 'air') {
      onChange({
        ...value,
        air_shipping_enabled: true,
        air_calculation_method: method,
        air_rate_per_kg: method === 'kg' ? value.air_rate_per_kg : '',
        air_rate_per_cbm: method === 'cbm' ? value.air_rate_per_cbm : '',
        air_fixed_cost: method === 'fixed' ? value.air_fixed_cost : '',
      });
    } else {
      onChange({
        ...value,
        sea_shipping_enabled: true,
        sea_calculation_method: method,
        sea_rate_per_kg: method === 'kg' ? value.sea_rate_per_kg : '',
        sea_rate_per_cbm: method === 'cbm' ? value.sea_rate_per_cbm : '',
        sea_fixed_cost: method === 'fixed' ? value.sea_fixed_cost : '',
      });
    }
  };

  const renderTransportCard = (mode: 'air' | 'sea') => {
    const isAir = mode === 'air';
    const enabled = isAir ? value.air_shipping_enabled : value.sea_shipping_enabled;
    const method = isAir ? value.air_calculation_method : value.sea_calculation_method;
    const rateKg = isAir ? value.air_rate_per_kg : value.sea_rate_per_kg;
    const rateCbm = isAir ? value.air_rate_per_cbm : value.sea_rate_per_cbm;
    const fixedCost = isAir ? value.air_fixed_cost : value.sea_fixed_cost;

    return (
      <div
        data-testid={`import-${mode}-shipping-card`}
        className={`rounded-2xl border p-4 transition-colors ${
          enabled
            ? 'border-[#008080]/50 bg-[#F7FCFB]'
            : 'border-slate-200 bg-slate-50/70'
        }`}
      >
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-200/70">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                enabled
                  ? 'bg-[#008080] text-white'
                  : 'bg-slate-200 text-slate-500'
              }`}
            >
              {isAir ? <Plane className="w-4 h-4" /> : <Ship className="w-4 h-4" />}
            </div>
            <div>
              <h4 className="text-xs font-extrabold text-slate-900">
                {isAir ? 'Air Shipping' : 'Sea Shipping'}
              </h4>
              <p className="text-[11px] text-slate-500">
                {isAir ? 'Fast air cargo freight' : 'Economical sea freight'}
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            aria-label={`Enable ${isAir ? 'Air' : 'Sea'} Shipping`}
            onClick={() => handleToggleMode(mode)}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
              enabled ? 'bg-[#008080]' : 'bg-slate-300'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition ${
                enabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {!enabled ? (
          <p className="pt-3 text-[11px] text-slate-500">
            Turn on to offer {isAir ? 'Air' : 'Sea'} Shipping for this import product.
          </p>
        ) : (
          <div className="pt-3.5 space-y-3">
            <div>
              <span className="block text-[11px] font-bold text-slate-600 mb-1.5">
                Calculation Method (Select One)
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'kg', label: 'KG Based' },
                    { id: 'cbm', label: 'CBM Based' },
                    { id: 'fixed', label: 'Fixed Cost' },
                  ] as { id: CalculationMethod; label: string }[]
                ).map((opt) => {
                  const active = method === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleSelectCalcMethod(mode, opt.id)}
                      className={`px-2 py-2 min-h-[38px] rounded-xl border text-[11px] font-bold transition-colors cursor-pointer text-center whitespace-nowrap ${
                        active
                          ? 'bg-[#008080] border-[#008080] text-white'
                          : 'bg-white border-slate-200 text-slate-700 hover:border-[#008080]/50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {method === 'kg' && (
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  {isAir ? 'Air Rate Per KG (BDT)' : 'Sea Rate Per KG (BDT)'}{' '}
                  <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-xs">
                    ৳
                  </span>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    placeholder={isAir ? 'e.g. 850' : 'e.g. 280'}
                    value={rateKg}
                    onChange={(e) =>
                      updateField(
                        isAir ? 'air_rate_per_kg' : 'sea_rate_per_kg',
                        e.target.value
                      )
                    }
                    className="w-full pl-7 pr-14 py-2 rounded-xl border border-slate-300 bg-white text-xs font-mono tabular-nums font-bold focus:outline-none focus:border-[#008080]"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400">
                    / KG
                  </span>
                </div>
              </div>
            )}

            {method === 'cbm' && (
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  {isAir ? 'Air Rate Per CBM (BDT)' : 'Sea Rate Per CBM (BDT)'}{' '}
                  <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-xs">
                    ৳
                  </span>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    placeholder={isAir ? 'e.g. 120000' : 'e.g. 42000'}
                    value={rateCbm}
                    onChange={(e) =>
                      updateField(
                        isAir ? 'air_rate_per_cbm' : 'sea_rate_per_cbm',
                        e.target.value
                      )
                    }
                    className="w-full pl-7 pr-16 py-2 rounded-xl border border-slate-300 bg-white text-xs font-mono tabular-nums font-bold focus:outline-none focus:border-[#008080]"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400">
                    / CBM
                  </span>
                </div>
                {effectiveCbm <= 0 ? (
                  <p className="mt-1.5 text-[11px] font-semibold text-amber-700 flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>Enter Unit Volume (CBM) dimensions below to calculate shipping.</span>
                  </p>
                ) : (
                  <p className="mt-1.5 text-[11px] text-slate-600 tabular-nums">
                    Uses shared {isCarton ? 'carton' : 'piece'} volume:{' '}
                    <span className="font-mono font-bold text-[#008080]">
                      {effectiveCbm.toFixed(6)} CBM
                    </span>
                  </p>
                )}
              </div>
            )}

            {method === 'fixed' && (
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  {isAir ? 'Air Fixed Shipping Cost (BDT)' : 'Sea Fixed Shipping Cost (BDT)'}{' '}
                  <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-xs">
                    ৳
                  </span>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    placeholder={isAir ? 'e.g. 2500' : 'e.g. 1200'}
                    value={fixedCost}
                    onChange={(e) =>
                      updateField(
                        isAir ? 'air_fixed_cost' : 'sea_fixed_cost',
                        e.target.value
                      )
                    }
                    className="w-full pl-7 pr-20 py-2 rounded-xl border border-slate-300 bg-white text-xs font-mono tabular-nums font-bold focus:outline-none focus:border-[#008080]"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400">
                    Flat / Line
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-500">
                  Applied once per ordered product line regardless of weight or CBM.
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      data-testid="import-smart-shipping-section"
      className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-6 space-y-5"
    >
      <div className="border-b border-slate-100 pb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-teal-50 text-[#008080] flex items-center justify-center shrink-0">
            <Globe className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-extrabold text-slate-900 text-sm font-display">
              Import Packaging, MOQ & Smart Air / Sea Shipping
            </h3>
            <p className="text-[11px] text-slate-500">
              Configure origin country, packaging type, weight, MOQ, and Air & Sea shipping calculation methods.
            </p>
          </div>
        </div>
        <span className="text-[11px] font-bold text-[#008080]">
          Importer Exclusive
        </span>
      </div>

      {isLegacyUnconfigured && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
          <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <span>
            This product currently uses legacy flat import cost (৳{legacyImportCost}/unit). Enable Air and/or Sea shipping below to upgrade it to Smart Import Shipping.
          </span>
        </div>
      )}

      {/* Row 1: Origin Country & Packaging Type */}
      <div className={`grid grid-cols-1 ${showOriginCountryField ? 'sm:grid-cols-2' : ''} gap-4`}>
        {showOriginCountryField && (
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1.5">
              Origin Country <span className="text-rose-500">*</span>
            </label>
            <select
              aria-label="Origin Country"
              value={value.origin_country}
              onChange={(e) => updateField('origin_country', e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800 focus:outline-none focus:border-[#008080]"
            >
              {countryList.map((country) => (
                <option key={country} value={country}>
                  {country}
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label className="block text-[11px] font-bold text-slate-600 mb-1.5">
            Packaging Type <span className="text-rose-500">*</span>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => updateField('packaging_type', 'per_piece')}
              className={`flex items-center justify-center gap-2 px-3 py-2.5 min-h-[40px] rounded-xl border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                !isCarton
                  ? 'bg-[#008080] border-[#008080] text-white'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-[#008080]/40'
              }`}
            >
              <Package className="w-3.5 h-3.5" />
              <span>Per Piece</span>
            </button>
            <button
              type="button"
              onClick={() => updateField('packaging_type', 'per_carton')}
              className={`flex items-center justify-center gap-2 px-3 py-2.5 min-h-[40px] rounded-xl border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                isCarton
                  ? 'bg-[#008080] border-[#008080] text-white'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-[#008080]/40'
              }`}
            >
              <Boxes className="w-3.5 h-3.5" />
              <span>Per Carton</span>
            </button>
          </div>
        </div>
      </div>

      {/* Row 2: Weight, Carton Breakdown & MOQ */}
      <div className="p-4 rounded-2xl bg-slate-50/90 border border-slate-200/80 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {!isCarton ? (
            <>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1.5">
                  Weight Per Piece (KG) <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Scale className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="number"
                    min="0.001"
                    step="0.001"
                    placeholder="e.g. 0.75"
                    value={value.unit_weight}
                    onChange={(e) => updateField('unit_weight', e.target.value)}
                    className="w-full pl-8 pr-10 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-mono tabular-nums font-bold focus:outline-none focus:border-[#008080]"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400">
                    KG
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1.5">
                  Minimum Order Qty (Pieces) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  placeholder="e.g. 10"
                  value={value.minimum_order_quantity}
                  onChange={(e) => updateField('minimum_order_quantity', e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-mono tabular-nums font-bold focus:outline-none focus:border-[#008080]"
                />
              </div>

              <div className="flex items-end">
                <div className="w-full px-3.5 py-2.5 rounded-xl bg-teal-50/80 border border-teal-200/80 text-xs">
                  <span className="block text-[10px] font-bold text-teal-700">
                    Order Unit Rule
                  </span>
                  <span className="font-extrabold text-slate-900 tabular-nums">
                    Min {moqInt} {moqInt === 1 ? 'Piece' : 'Pieces'}
                  </span>
                </div>
              </div>
            </>
          ) : (
            <>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1.5">
                  Pieces Per Carton <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  placeholder="e.g. 24"
                  value={value.pieces_per_carton}
                  onChange={(e) => updateField('pieces_per_carton', e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-mono tabular-nums font-bold focus:outline-none focus:border-[#008080]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1.5">
                  Weight Per Carton (KG) <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Scale className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="number"
                    min="0.001"
                    step="0.001"
                    placeholder="e.g. 14.5"
                    value={value.carton_weight}
                    onChange={(e) => updateField('carton_weight', e.target.value)}
                    className="w-full pl-8 pr-10 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-mono tabular-nums font-bold focus:outline-none focus:border-[#008080]"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400">
                    KG
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1.5">
                  MOQ (Cartons) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  placeholder="e.g. 2"
                  value={value.minimum_order_quantity}
                  onChange={(e) => updateField('minimum_order_quantity', e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-mono tabular-nums font-bold focus:outline-none focus:border-[#008080]"
                />
              </div>
            </>
          )}
        </div>

        {isCarton && (
          <div className="px-3.5 py-2.5 rounded-xl bg-teal-50 border border-teal-200 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 font-bold text-teal-900">
              <CheckCircle2 className="w-4 h-4 text-[#008080] shrink-0" />
              <span>
                Minimum Total Pieces = {moqInt} Cartons × {ppcInt} Pcs/Carton ={' '}
                <strong className="font-mono tabular-nums text-[#008080]">{minimumTotalPieces} Pieces</strong>
              </span>
            </div>
            <span className="text-[11px] font-semibold text-teal-800">
              Product Price & Stock are tracked per whole Carton.
            </span>
          </div>
        )}
      </div>

      {/* Row 3: Air & Sea Shipping Methods + Integrated Dynamic Unit Volume (CBM) */}
      <div
        data-testid="import-air-sea-shipping-section"
        className="space-y-4 pt-1"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="text-xs font-extrabold text-slate-800">
            Air & Sea Shipping Methods <span className="text-rose-500">*</span>
          </label>
          <span className="text-[11px] text-slate-500">
            Enable one or both modes independently
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {renderTransportCard('air')}
          {renderTransportCard('sea')}
        </div>

        {/* Integrated Unit Volume (CBM) Block: Shown ONLY when Air or Sea selects CBM Based, rendered ONCE */}
        {needsCbm && (
          <div
            data-testid="import-cbm-fields-block"
            className="rounded-2xl border border-[#008080]/35 bg-[#F4FBF9] p-4 sm:p-5 space-y-3.5"
          >
            <div className="flex flex-wrap items-start justify-between gap-3 pb-2.5 border-b border-teal-200/70">
              <div className="flex items-start gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#008080] text-white flex items-center justify-center shrink-0">
                  <Ruler className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs sm:text-sm font-extrabold text-slate-900">
                    Unit Volume (CBM) <span className="text-rose-500">*</span>
                  </h4>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    <span>
                      {isCarton
                        ? 'Per Carton Outer Packaging (Length × Width × Height)'
                        : 'Per Piece Outer Packaging (Length × Width × Height)'}
                    </span>
                    <span className="mx-1.5 text-slate-400">·</span>
                    <span className="font-semibold text-[#008080]">
                      Shared for {cbmAppliedModes.join(' & ')}
                    </span>
                  </p>
                </div>
              </div>

              <div className="inline-flex rounded-xl bg-white border border-slate-200 p-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => updateField('cbm_input_mode', 'dimensions')}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    value.cbm_input_mode === 'dimensions'
                      ? 'bg-[#008080] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  L × W × H (CM)
                </button>
                <button
                  type="button"
                  onClick={() => updateField('cbm_input_mode', 'direct')}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    value.cbm_input_mode === 'direct'
                      ? 'bg-[#008080] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Direct CBM
                </button>
              </div>
            </div>

            {value.cbm_input_mode === 'dimensions' ? (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label
                      htmlFor="import-dim-length-cm"
                      className="block text-[11px] font-bold text-slate-700 mb-1"
                    >
                      Length (CM) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      id="import-dim-length-cm"
                      aria-label="Length (CM)"
                      type="number"
                      min="0.1"
                      step="0.1"
                      placeholder="e.g. 50"
                      value={value.dim_length_cm}
                      onChange={(e) => updateField('dim_length_cm', e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-mono tabular-nums font-bold focus:outline-none focus:border-[#008080]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="import-dim-width-cm"
                      className="block text-[11px] font-bold text-slate-700 mb-1"
                    >
                      Width (CM) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      id="import-dim-width-cm"
                      aria-label="Width (CM)"
                      type="number"
                      min="0.1"
                      step="0.1"
                      placeholder="e.g. 40"
                      value={value.dim_width_cm}
                      onChange={(e) => updateField('dim_width_cm', e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-mono tabular-nums font-bold focus:outline-none focus:border-[#008080]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="import-dim-height-cm"
                      className="block text-[11px] font-bold text-slate-700 mb-1"
                    >
                      Height (CM) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      id="import-dim-height-cm"
                      aria-label="Height (CM)"
                      type="number"
                      min="0.1"
                      step="0.1"
                      placeholder="e.g. 30"
                      value={value.dim_height_cm}
                      onChange={(e) => updateField('dim_height_cm', e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-mono tabular-nums font-bold focus:outline-none focus:border-[#008080]"
                    />
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 bg-white px-3.5 py-2.5 rounded-xl border border-teal-200 text-xs">
                  <div className="text-slate-600">
                    <span className="font-semibold">Formula:</span>{' '}
                    <span className="font-mono text-[11px]">(Length × Width × Height) / 1,000,000</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 font-bold text-[#008080] tabular-nums">
                    <span data-testid="import-calculated-cbm" className="font-mono">
                      Calculated Volume (CBM) = {computedDimCbm > 0 ? computedDimCbm.toFixed(6) : '0.000000'} CBM /{' '}
                      {isCarton ? 'Carton' : 'Piece'}
                    </span>
                    {computedDimCbm > 0 && moqInt > 1 && (
                      <span className="text-[11px] text-slate-600 font-mono">
                        · MOQ Total: {(computedDimCbm * moqInt).toFixed(6)} CBM
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <div className="relative">
                  <input
                    aria-label={isCarton ? 'Direct Carton CBM' : 'Direct Unit CBM'}
                    type="number"
                    min="0.000001"
                    step="0.000001"
                    placeholder={isCarton ? 'e.g. 0.048' : 'e.g. 0.004'}
                    value={isCarton ? value.carton_cbm : value.unit_cbm}
                    onChange={(e) =>
                      updateField(isCarton ? 'carton_cbm' : 'unit_cbm', e.target.value)
                    }
                    className="w-full px-3.5 pr-14 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-mono tabular-nums font-bold focus:outline-none focus:border-[#008080]"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400">
                    CBM
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 tabular-nums">
                  {effectiveCbm > 0 ? (
                    <>
                      Volume per {isCarton ? 'carton' : 'piece'}:{' '}
                      <strong className="font-mono text-[#008080]">{effectiveCbm.toFixed(6)} CBM</strong>
                      {moqInt > 1 && ` · MOQ Total: ${(effectiveCbm * moqInt).toFixed(6)} CBM`}
                    </>
                  ) : (
                    `Enter cubic meters directly per ${isCarton ? 'carton' : 'piece'}, or switch to L × W × H (CM).`
                  )}
                </p>
              </div>
            )}
          </div>
        )}

        {!value.air_shipping_enabled && !value.sea_shipping_enabled && (
          <p className="text-[11px] font-bold text-rose-600">
            At least one shipping mode (Air Shipping or Sea Shipping) must be enabled for Importer products.
          </p>
        )}
      </div>
    </div>
  );
};

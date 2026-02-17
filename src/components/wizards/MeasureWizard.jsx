import React, { useMemo, useState, useEffect } from "react";
import useLocalStorage from '../../hooks/useLocalStorage';
import { interpolateSeries, annuityFactor, npv } from '../../utils/mathHelpers';
import { formatNumber } from '../../utils/dataHelpers';
import { 
  getUnitPrice, getEFperUnit, getElecPricePerMWh, getElecEFperMWh 
} from '../../utils/catalogHelpers';
import { YEARS, BASE_YEAR, UI_CLASSES } from '../../utils/constants';
import CollapsibleSection from '../ui/CollapsibleSection';
import MeasureWizardSeriesRow from './MeasureWizardSeriesRow';

// --- Global Helpers ---
const makeZeros = () => YEARS.map(() => 0);
const makeEmptyEf = () => YEARS.map(() => "");
// const makeDefaultAdoption = () => {
//   const n = YEARS.length;
//   if (n <= 1) return YEARS.map(() => 1);
//   return YEARS.map((_, i) => parseFloat((i / (n - 1)).toFixed(1)));
// };
// New Logic (Always 1.0)
const makeDefaultAdoption = () => YEARS.map(() => 1);

// --- State Updaters ---
const updateLine = (list, setList, id, patch) => 
  setList(list.map(l => (l.id === id ? { ...l, ...patch } : l)));

const addLine = (list, setList, sample) => {
  const nextId = Math.max(0, ...list.map(l => l.id)) + 1;
  setList([...list, { id: nextId, ...sample }]);
};

const removeLine = (list, setList, id) => 
  setList(list.filter(l => l.id !== id));

// --- Sub-Components ---

const CalculatedRow = ({ label, unit, series, help }) => (
  <div className="opacity-75 mb-3">
    <MeasureWizardSeriesRow 
      years={YEARS} 
      label={label} 
      unit={unit} 
      series={series} 
      help={help} 
      onChange={()=>{}} 
      className="bg-gray-100 border-gray-200" 
    />
  </div>
);

const DriverBlock = ({ title, lines, setLines, options, unitLabel, getPrice, getEf, currency }) => {
  if (!options || options.length === 0) return <div className="text-red-500 text-xs p-2">Error: No data for {title}</div>;

  return (
  <div className="border border-gray-200 rounded-lg p-4 mb-4 bg-white shadow-sm">
      <div className="flex justify-between items-center font-semibold text-gray-800 text-sm mb-2">
          <span>{title}</span>
          <button onClick={()=>addLine(lines, setLines, {delta: makeZeros(), name: options[0]?.name})} className="text-blue-600 hover:text-blue-800 text-xs font-medium">+ Add Line</button>
      </div>
      {lines.map(ln => {
          const baseItem = options.find(x => x.name === ln.name) || options[0];
          const defaultPrice = getPrice ? (getPrice(baseItem) || 0) : 0;
          const defaultEf = getEf ? (getEf(baseItem) || 0) : 0;
          
          return (
          <div key={ln.id} className="mt-3 border-t border-gray-100 pt-3">
              <div className="flex justify-between items-center mb-2">
                  <div className="text-xs font-bold uppercase text-gray-400 tracking-wider">Line {ln.id}</div>
                  <button onClick={()=>removeLine(lines, setLines, ln.id)} className="text-xs text-red-500 hover:text-red-700">Remove</button>
              </div>
              
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-3">
                  <label className="text-xs font-medium text-gray-600 block">
                      Type
                      <select className={`${UI_CLASSES.Input} mt-1`} value={ln.name} onChange={e=>updateLine(lines, setLines, ln.id, {name:e.target.value})}>
                          {options.map(x=><option key={x.name}>{x.name}</option>)}
                      </select>
                  </label>
                  <label className="text-xs font-medium text-gray-600 block">
                      Unit Cost ({currency}/{unitLabel})
                      <input type="number" className={`${UI_CLASSES.Input} mt-1`} placeholder={`Auto: ${formatNumber(defaultPrice)}`} value={ln.priceOv||""} onChange={e=>updateLine(lines, setLines, ln.id, {priceOv:e.target.value})} />
                  </label>
                  <label className="text-xs font-medium text-gray-600 block">
                      Intensity (tCO₂/{unitLabel})
                      <input type="number" className={`${UI_CLASSES.Input} mt-1`} placeholder={`Auto: ${defaultEf.toFixed(3)}`} value={ln.efOv||""} onChange={e=>updateLine(lines, setLines, ln.id, {efOv:e.target.value})} />
                  </label>
              </div>

              <div className="grid grid-cols-2 gap-3 mb-3">
                  <label className="text-xs font-medium text-gray-600 block">
                      Price Drift (%/yr)
                      <input type="number" className={`${UI_CLASSES.Input} mt-1`} value={ln.priceEscPctYr} onChange={e=>updateLine(lines, setLines, ln.id, {priceEscPctYr:e.target.value})} />
                  </label>
                  <label className="text-xs font-medium text-gray-600 block">
                      Intensity Drift (%/yr)
                      <input type="number" className={`${UI_CLASSES.Input} mt-1`} value={ln.efEscPctYr} onChange={e=>updateLine(lines, setLines, ln.id, {efEscPctYr:e.target.value})} />
                  </label>
              </div>

              <MeasureWizardSeriesRow years={YEARS} label={`Δ Qty (${unitLabel})`} series={ln.delta} onChange={(i,v)=>updateLine(lines, setLines, ln.id, {delta:ln.delta.map((d,idx)=>idx===i?v:d)})} onInterpolate={()=>updateLine(lines, setLines, ln.id, {delta:interpolateSeries(ln.delta)})} />
          </div>
      )})}
  </div>
  );
};

// --- Main Component ---
export default function MeasureWizard({
  onClose, onSave, 
  sectors = [], 
  currency = "₹", 
  carbonPrice = 0, 
  dataSources = {}, 
  initialMeasure
}) {
  const { 
    fuels: DS_FUELS = [], 
    raw: DS_RAW = [], 
    transport: DS_TRANSPORT = [], 
    waste: DS_WASTE = [], 
    electricity: DS_ELECTRICITY = [] 
  } = dataSources || {};

  // --- State ---
  const [tab, setTab] = useState("template");
  const [showQuickAdvanced, setShowQuickAdvanced] = useState(false);
  const [applyCarbonPriceInSave, setApplyCarbonPriceInSave] = useLocalStorage("macc_apply_cp_in_save", false);

  // Quick Mode State
  const [q, setQ] = useState({ 
    name: "New Measure", 
    sector: sectors && sectors.length > 0 ? sectors[0] : "Power", 
    abatement_tco2: 0, 
    cost_per_tco2: 0, 
    selected: true, 
    color_hex: ""
  });

  // Template Mode State
  const [meta, setMeta] = useState({ 
    project_name: "New Project", 
    sector: sectors && sectors.length > 0 ? sectors[0] : "Power", 
    discount_rate: 0.10,      
    project_life_years: 30    
  });
  
  const [adoption, setAdoption] = useState(() => makeDefaultAdoption());
  const [otherDirectT, setOtherDirectT] = useState(makeZeros());

  // Drivers State
  const [fuelLines, setFuelLines] = useState([{ id: 1, name: DS_FUELS[0]?.name || "", priceOv: null, efOv: null, priceEscPctYr: 0, efEscPctYr: 0, delta: makeZeros() }]);
  const [rawLines, setRawLines] = useState([{ id: 1, name: DS_RAW[0]?.name || "", priceOv: null, efOv: null, priceEscPctYr: 0, efEscPctYr: 0, delta: makeZeros() }]);
  const [transLines, setTransLines] = useState([{ id: 1, name: DS_TRANSPORT[0]?.name || "", priceOv: null, efOv: null, priceEscPctYr: 0, efEscPctYr: 0, delta: makeZeros() }]);
  const [wasteLines, setWasteLines] = useState([{ id: 1, name: DS_WASTE[0]?.name || "", priceOv: null, efOv: null, priceEscPctYr: 0, efEscPctYr: 0, delta: makeZeros() }]);
  const [elecLines, setElecLines] = useState([{ id: 1, state: DS_ELECTRICITY[0]?.state || "India", priceOv: null, priceEscPctYr: 0, efEscPctYr: 0, efOvPerYear: makeEmptyEf(), deltaMWh: makeZeros() }]);

  // Financial Stack
  const [stack, setStack] = useState({ 
    opex_cr: makeZeros(),              
    other_cr: makeZeros(),             
    additional_revenue_cr: makeZeros(), 
    capex_upfront_cr: makeZeros(),     
    capex_financed_cr: makeZeros(),    
    financing_tenure_years: YEARS.map(() => 10),
    interest_rate_pct: YEARS.map(() => 7)
  });

  const [repYearIdx, setRepYearIdx] = useState(null);

  // --- Load Initial Data ---
  useEffect(() => {
    if (!initialMeasure) return;
    const d = initialMeasure.details || {};
    if (d.mode === "template_db_multiline") {
      setTab("template");
      if (d.meta) setMeta(d.meta);
      if (Array.isArray(d.adoption)) setAdoption([...d.adoption]);
      
      const loadLines = (src, def) => (Array.isArray(src) ? src : []).map((ln, i) => ({ ...def, ...ln, id: i + 1 }));
      setFuelLines(loadLines(d.drivers?.fuel_lines, { name: "", delta: makeZeros() }));
      setRawLines(loadLines(d.drivers?.raw_lines, { name: "", delta: makeZeros() }));
      setTransLines(loadLines(d.drivers?.transport_lines, { name: "", delta: makeZeros() }));
      setWasteLines(loadLines(d.drivers?.waste_lines, { name: "", delta: makeZeros() }));
      setElecLines(loadLines(d.drivers?.electricity_lines, { state: "India", deltaMWh: makeZeros(), efOvPerYear: makeEmptyEf(), efOv: null }));
      
      if (Array.isArray(d.drivers?.other_direct_t)) setOtherDirectT([...d.drivers.other_direct_t]);
      if (d.stack) setStack({ ...stack, ...d.stack, additional_revenue_cr: d.stack.additional_revenue_cr || makeZeros() });
      if (typeof d.representative_index === "number") setRepYearIdx(d.representative_index);
      setApplyCarbonPriceInSave(!!d.saved_cost_includes_carbon_price);
    } else {
      setTab("quick");
      setQ({
        name: initialMeasure.name || "Measure",
        sector: initialMeasure.sector || (sectors.length > 0 ? sectors[0] : "Power"),
        abatement_tco2: Number(initialMeasure.abatement_tco2) || 0,
        cost_per_tco2: Number(initialMeasure.cost_per_tco2) || 0,
        selected: initialMeasure.selected !== undefined ? initialMeasure.selected : true,
        color_hex: initialMeasure.color_hex || initialMeasure.details?.color_hex || "",
      });
    }
  }, [initialMeasure, dataSources, sectors]);

  // --- CALCULATION ENGINE ---
  const computed = useMemo(() => {
    // 1. LOAN BOOK LOGIC
    const cumulativeAnnualizedCapex = new Array(YEARS.length).fill(0);
    const totalCapexArray = new Array(YEARS.length).fill(0);
    
    for (let i = 0; i < YEARS.length; i++) {
        const upfront = Number(stack.capex_upfront_cr[i] || 0);
        const principal = Number(stack.capex_financed_cr[i] || 0);
        totalCapexArray[i] = upfront + principal;

        const tenure = Number(stack.financing_tenure_years[i] || 0);
        const rate = Number(stack.interest_rate_pct[i] || 0) / 100;

        if (principal > 0 && tenure > 0 && rate > 0) {
            const pmt = (principal * rate) / (1 - Math.pow(1 + rate, -tenure));
            for (let t = 0; t < tenure; t++) {
                if (i + t < YEARS.length) cumulativeAnnualizedCapex[i + t] += pmt;
            }
        }
    }

    // 2. YEARLY LOOP
    const perYear = YEARS.map((year, i) => {
      const a = Math.max(0, Math.min(1, Number(adoption[i] || 0)));
      const yearsSinceBase = Math.max(0, year - BASE_YEAR);

      let total_savings_cr = 0; 
      let total_driver_cost_increase_cr = 0; 
      
      const calcDriver = (lines, ds, getPrice, getEf, isElec) => {
        let dE = 0; let cost = 0;
        // Safety check
        if (!ds) return { dE: 0, cost: 0 };

        for (const ln of lines) {
          const base = isElec ? (ds.find(x => x.state === ln.state) || ds[0]) : ds.find(x => x.name === ln.name);
          if (!base) continue;

          const basePrice = ln.priceOv ?? getPrice(base) ?? 0;
          const effPrice = basePrice * Math.pow(1 + (Number(ln.priceEscPctYr)||0)/100, yearsSinceBase);
          
          let effEf = 0;
          if (isElec && ln.efOvPerYear && ln.efOvPerYear[i] && ln.efOvPerYear[i] !== "") {
             effEf = Number(ln.efOvPerYear[i]);
          } else {
             const baseVal = ln.efOv ?? getEf(base) ?? 0;
             effEf = baseVal * Math.pow(1 + (Number(ln.efEscPctYr)||0)/100, yearsSinceBase);
          }

          const qty = a * Number(isElec ? ln.deltaMWh[i] : ln.delta[i]);
          dE += qty * effEf; 
          cost += (qty * effPrice) / 10_000_000; 
        }
        return { dE, cost };
      };

      const fuels = calcDriver(fuelLines, DS_FUELS, getUnitPrice, getEFperUnit);
      const raw = calcDriver(rawLines, DS_RAW, getUnitPrice, getEFperUnit);
      const trans = calcDriver(transLines, DS_TRANSPORT, getUnitPrice, getEFperUnit);
      const waste = calcDriver(wasteLines, DS_WASTE, getUnitPrice, getEFperUnit);
      const elec = calcDriver(elecLines, DS_ELECTRICITY, getElecPricePerMWh, getElecEFperMWh, true);

      [fuels, raw, trans, waste, elec].forEach(d => {
        if (d.cost < 0) total_savings_cr += Math.abs(d.cost); 
        else total_driver_cost_increase_cr += d.cost;         
      });

      const deltaE_t = fuels.dE + raw.dE + trans.dE + waste.dE + elec.dE;
      const other_t = a * Number(otherDirectT[i] || 0);
      const direct_t = -deltaE_t + other_t; 

      const capex_upfront = Number(stack.capex_upfront_cr[i] || 0);
      const annualized_capex = cumulativeAnnualizedCapex[i];
      const opex = Number(stack.opex_cr[i] || 0) + total_driver_cost_increase_cr + Number(stack.other_cr[i] || 0);
      const revenue = Number(stack.additional_revenue_cr[i] || 0);
      
      const abatement_total_cost_cr = capex_upfront + annualized_capex + opex - total_savings_cr - revenue;

      const implied_cost_per_t_wo = direct_t > 0 ? (abatement_total_cost_cr * 10_000_000) / direct_t : 0;
      const implied_cost_per_t_w = direct_t > 0 ? (abatement_total_cost_cr * 10_000_000 - Number(carbonPrice||0) * direct_t) / direct_t : 0;

      return {
        year, direct_t, 
        net_cost_cr: abatement_total_cost_cr, 
        implied_cost_per_t_wo, implied_cost_per_t_w,
        cashflow_inr: abatement_total_cost_cr * 10_000_000, 
        pieces: { capex_upfront, annualized_capex, opex, savings: total_savings_cr, revenue }
      };
    });

    let repIdx = -1;
    if (repYearIdx !== null) {
        repIdx = repYearIdx;
    } else {
        const idx2025 = YEARS.indexOf(2025);
        repIdx = idx2025 >= 0 ? idx2025 : Math.floor(YEARS.length / 2);
    }

    const activeRepYear = perYear[repIdx];
    const discountRate = Number(meta.discount_rate || 0.10);
    
    let abatementCostPerTon = 0;
    if (activeRepYear?.direct_t > 0) {
        const nominalUnitCost = (activeRepYear.net_cost_cr * 10_000_000) / activeRepYear.direct_t;
        abatementCostPerTon = nominalUnitCost / (1 + discountRate);
    }

    const implied_cost_per_t_w = abatementCostPerTon - Number(carbonPrice||0);

    return { 
        YEARS, BASE_YEAR, perYear, repIdx, 
        cumulativeAnnualizedCapex, totalCapexArray,
        abatementCostPerTon, implied_cost_per_t_w
    };
  }, [adoption, fuelLines, rawLines, transLines, wasteLines, elecLines, otherDirectT, stack, meta.discount_rate, carbonPrice, DS_FUELS, DS_RAW, DS_TRANSPORT, DS_WASTE, DS_ELECTRICITY, repYearIdx]);

  const activeRepIdx = (computed.repIdx >= 0 && computed.repIdx < computed.YEARS.length) ? computed.repIdx : 0;
  const activeRep = computed.perYear[activeRepIdx] || {};

  // --- Save Handlers ---
  function saveQuick() {
    onSave({
      id: initialMeasure?.id,
      name: q.name,
      sector: q.sector,
      abatement_tco2: Number(q.abatement_tco2) || 0,
      cost_per_tco2: Number(q.cost_per_tco2) || 0,
      selected: !!q.selected,
      color_hex: q.color_hex || undefined,
      details: {
        mode: "quick",
        color_hex: q.color_hex || undefined,
      },
    });
  }

  const saveTemplate = () => {
    onSave({
      id: initialMeasure?.id, name: meta.project_name, sector: meta.sector,
      abatement_tco2: activeRep.direct_t || 0,
      cost_per_tco2: applyCarbonPriceInSave ? computed.implied_cost_per_t_w : computed.abatementCostPerTon,
      selected: true,
      details: {
        mode: "template_db_multiline", years: computed.YEARS, meta, adoption, stack,
        drivers: { fuel_lines: fuelLines, raw_lines: rawLines, transport_lines: transLines, waste_lines: wasteLines, electricity_lines: elecLines, other_direct_t: otherDirectT },
        saved_cost_includes_carbon_price: applyCarbonPriceInSave,
        representative_index: activeRepIdx
      }
    });
  };

  const LineHeader = ({ title, onRemove }) => (
    <div className="flex justify-between items-center mt-3 mb-1">
      <div className="text-xs font-bold uppercase text-gray-500">{title}</div>
      <button onClick={onRemove} className="text-xs text-red-600 border border-red-200 px-2 rounded hover:bg-red-50">Remove</button>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-2 sm:p-4" role="dialog">
      <div className="bg-white w-full sm:max-w-6xl rounded-xl shadow-xl flex flex-col max-h-[95vh]">
        <div className="flex justify-between p-4 border-b">
          <div className="flex gap-2">
            <button className={`${UI_CLASSES.SecondaryButton.replace("py-2", "py-1.5")} ${tab==="quick"?UI_CLASSES.ActiveToggle:"hover:bg-gray-50"}`} onClick={()=>setTab("quick")}>Quick</button>
            <button className={`${UI_CLASSES.SecondaryButton.replace("py-2", "py-1.5")} ${tab==="template"?UI_CLASSES.ActiveToggle:"hover:bg-gray-50"}`} onClick={()=>setTab("template")}>Detailed Project Model</button>
          </div>
          <button onClick={onClose} className={UI_CLASSES.SecondaryButton}>Close</button>
        </div>

        <div className="p-4 overflow-y-auto flex-1">
          {tab === "quick" ? (
             <div className="space-y-4">
               <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                 <label className="text-sm font-medium text-gray-700">Project name <input className={UI_CLASSES.Input} value={q.name} onChange={e=>setQ({...q, name: e.target.value})} /></label>
                 <label className="text-sm font-medium text-gray-700">Sector 
                   <select className={UI_CLASSES.Input} value={q.sector} onChange={e=>setQ({...q, sector: e.target.value})}>
                     {sectors.map(s=><option key={s}>{s}</option>)}
                   </select>
                 </label>
                 <label className="text-sm font-medium text-gray-700">Abatement (tCO₂/yr) <input type="number" className={UI_CLASSES.Input} value={q.abatement_tco2} onChange={e=>setQ({...q, abatement_tco2: Number(e.target.value)})} /></label>
                 <label className="text-sm font-medium text-gray-700">Cost ({currency}/tCO₂) <input type="number" className={UI_CLASSES.Input} value={q.cost_per_tco2} onChange={e=>setQ({...q, cost_per_tco2: Number(e.target.value)})} /></label>
               </div>
               <label className="flex items-center gap-2 text-sm font-medium text-gray-700">
                  <input type="checkbox" checked={q.selected} onChange={e=>setQ({...q, selected: e.target.checked})} className="form-checkbox h-4 w-4 text-blue-600 rounded" /> Use in MACC
               </label>
               <button type="button" className="text-xs inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-gray-300 text-gray-600 hover:bg-gray-50" onClick={()=>setShowQuickAdvanced(v=>!v)}>{showQuickAdvanced ? "Hide advanced options" : "Show advanced options"}</button>
               {showQuickAdvanced && (
                 <div className="mt-2 p-3 border border-gray-200 rounded-lg bg-gray-50">
                    <label className="text-xs sm:text-sm font-medium text-gray-700">MACC bar color override
                       <div className="mt-1 flex items-center gap-3">
                          <input type="color" value={q.color_hex || "#377eb8"} onChange={e=>setQ({...q, color_hex:e.target.value})} className="h-8 w-10 border border-gray-300 rounded" />
                          <input type="text" className={UI_CLASSES.Input.replace("py-2", "py-1.5")} placeholder="#RRGGBB" value={q.color_hex} onChange={e=>setQ({...q, color_hex:e.target.value})} />
                       </div>
                    </label>
                 </div>
               )}
             </div>
          ) : (
            <div className="space-y-6">
               {/* 1. Global Parameters */}
               <div className="p-4 bg-blue-50 rounded-xl border border-blue-200">
                 <div className="text-sm font-bold text-blue-900 mb-3 uppercase tracking-wide">Global Project Parameters</div>
                 <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                    <label className="text-sm font-medium">Project Name <input className={UI_CLASSES.Input} value={meta.project_name} onChange={e=>setMeta({...meta, project_name:e.target.value})} /></label>
                    <label className="text-sm font-medium">Sector <select className={UI_CLASSES.Input} value={meta.sector} onChange={e=>setMeta({...meta, sector:e.target.value})}>{sectors && sectors.map(s=><option key={s}>{s}</option>)}</select></label>
                    <label className="text-sm font-bold text-blue-800">Discount Rate (decimal) <input type="number" step="0.01" className={`${UI_CLASSES.Input} border-blue-300 bg-white`} value={meta.discount_rate} onChange={e=>setMeta({...meta, discount_rate:Number(e.target.value)})} /></label>
                    <label className="text-sm font-bold text-blue-800">Economic Life (Years) <input type="number" className={`${UI_CLASSES.Input} border-blue-300 bg-white`} value={meta.project_life_years} onChange={e=>setMeta({...meta, project_life_years:Number(e.target.value)})} /></label>
                 </div>
                 <div className="mt-3 pt-3 border-t border-blue-200">
                    <MeasureWizardSeriesRow years={YEARS} label="Adoption %" series={adoption} onChange={(i,v)=>setAdoption(adoption.map((x,idx)=>idx===i?v:x))} onInterpolate={()=>setAdoption(interpolateSeries(adoption))} />
                 </div>
               </div>

               {/* 2. Drivers */}
               <CollapsibleSection title="Drivers & Savings" defaultOpen={true}>
                  <DriverBlock title="Fuel Lines" lines={fuelLines} setLines={setFuelLines} options={DS_FUELS} unitLabel="unit" getPrice={getUnitPrice} getEf={getEFperUnit} currency={currency} />
                  <DriverBlock title="Raw Material" lines={rawLines} setLines={setRawLines} options={DS_RAW} unitLabel="unit" getPrice={getUnitPrice} getEf={getEFperUnit} currency={currency} />
                  <DriverBlock title="Transport" lines={transLines} setLines={setTransLines} options={DS_TRANSPORT} unitLabel="unit" getPrice={getUnitPrice} getEf={getEFperUnit} currency={currency} />
                  <DriverBlock title="Water/Waste" lines={wasteLines} setLines={setWasteLines} options={DS_WASTE} unitLabel="unit" getPrice={getUnitPrice} getEf={getEFperUnit} currency={currency} />

                  {/* Electricity Block */}
                  <div className="border border-gray-200 rounded-lg p-4 mb-4 bg-white shadow-sm">
                     <div className="flex justify-between items-center font-semibold text-gray-800 text-sm mb-2">
                        <span>Electricity</span> 
                        <button onClick={()=>addLine(elecLines, setElecLines, {deltaMWh: makeZeros(), state: "India"})} className="text-blue-600 hover:text-blue-800 text-xs font-medium">+ Add Line</button>
                     </div>
                     {elecLines.map(ln => {
                       const base = DS_ELECTRICITY ? (DS_ELECTRICITY.find(x => x.state === ln.state) || DS_ELECTRICITY[0]) : null;
                       const defPrice = base ? getElecPricePerMWh(base) : 0;
                       const defEf = base ? getElecEFperMWh(base) : 0;
                       return (
                       <div key={ln.id} className="mt-3 border-t border-gray-100 pt-3">
                          <div className="flex justify-between items-center mb-2">
                             <div className="text-xs font-bold uppercase text-gray-400 tracking-wider">Electricity Line {ln.id}</div>
                             <button onClick={()=>removeLine(elecLines, setElecLines, ln.id)} className="text-xs text-red-500 hover:text-red-700">Remove</button>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-3">
                             <label className="text-xs font-medium text-gray-600 block">State
                                <select className={`${UI_CLASSES.Input} mt-1`} value={ln.state} onChange={e=>updateLine(elecLines, setElecLines, ln.id, {state:e.target.value})}>{DS_ELECTRICITY && DS_ELECTRICITY.map(x=><option key={x.state}>{x.state}</option>)}</select>
                             </label>
                             <label className="text-xs font-medium text-gray-600 block">Price (₹/MWh) <span className="text-[10px] text-gray-400">Def: {formatNumber(defPrice)}</span>
                                <input type="number" className={`${UI_CLASSES.Input} mt-1`} placeholder={`Auto: ${formatNumber(defPrice)}`} value={ln.priceOv||""} onChange={e=>updateLine(elecLines, setElecLines, ln.id, {priceOv:e.target.value})} />
                             </label>
                             <label className="text-xs font-medium text-gray-600 block">Intensity (tCO₂/MWh) <span className="text-[10px] text-gray-400">Def: {defEf?.toFixed(3)}</span>
                                <input type="number" className={`${UI_CLASSES.Input} mt-1`} placeholder={`Auto: ${defEf?.toFixed(3)}`} value={ln.efOv||""} onChange={e=>updateLine(elecLines, setElecLines, ln.id, {efOv:e.target.value})} />
                             </label>
                          </div>
                          <div className="grid grid-cols-2 gap-3 mb-3">
                             <label className="text-xs font-medium text-gray-600 block">Price Drift (%/yr)
                                <input type="number" className={`${UI_CLASSES.Input} mt-1`} value={ln.priceEscPctYr} onChange={e=>updateLine(elecLines, setElecLines, ln.id, {priceEscPctYr:e.target.value})} />
                             </label>
                             <label className="text-xs font-medium text-gray-600 block">Intensity Drift (%/yr)
                                <input type="number" className={`${UI_CLASSES.Input} mt-1`} value={ln.efEscPctYr} onChange={e=>updateLine(elecLines, setElecLines, ln.id, {efEscPctYr:e.target.value})} />
                             </label>
                          </div>
                          <MeasureWizardSeriesRow years={YEARS} label="Δ MWh" series={ln.deltaMWh} onChange={(i,v)=>updateLine(elecLines, setElecLines, ln.id, {deltaMWh:ln.deltaMWh.map((d,idx)=>idx===i?v:d)})} onInterpolate={()=>updateLine(elecLines, setElecLines, ln.id, {deltaMWh:interpolateSeries(ln.deltaMWh)})} />
                       </div>
                     )})}
                  </div>
               </CollapsibleSection>

               {/* 3. Financial Stack */}
               <div className="bg-gray-50 p-4 rounded-xl border border-gray-200">
                  <div className="font-bold text-gray-800 mb-4 border-b border-gray-200 pb-2">Financial Analysis</div>
                  <div className="mb-6">
                    <div className="text-xs font-bold text-gray-500 uppercase mb-2">Capex Requirements</div>
                    <MeasureWizardSeriesRow years={YEARS} label="Capex Upfront" unit="₹ cr" series={stack.capex_upfront_cr} onChange={(i,v)=>setStack(s=>({...s, capex_upfront_cr: s.capex_upfront_cr.map((x,idx)=>idx===i?v:x)}))} />
                    <div className="mt-2">
                        <MeasureWizardSeriesRow years={YEARS} label="Capex Financed" unit="₹ cr" series={stack.capex_financed_cr} onChange={(i,v)=>setStack(s=>({...s, capex_financed_cr: s.capex_financed_cr.map((x,idx)=>idx===i?v:x)}))} />
                    </div>
                    <CalculatedRow label="= Total Capex" unit="₹ cr" series={computed.totalCapexArray} help="Calculated Sum" />
                  </div>

                  <div className="mb-6 p-3 bg-white rounded border border-gray-200">
                    <div className="text-xs font-bold text-blue-600 uppercase mb-2">Loan Terms</div>
                    <MeasureWizardSeriesRow years={YEARS} label="Loan Tenure (Years)" series={stack.financing_tenure_years} onChange={(i,v)=>setStack(s=>({...s, financing_tenure_years: s.financing_tenure_years.map((x,idx)=>idx===i?v:x)}))} />
                    <div className="mt-2">
                        <MeasureWizardSeriesRow years={YEARS} label="Interest Rate (%)" series={stack.interest_rate_pct} onChange={(i,v)=>setStack(s=>({...s, interest_rate_pct: s.interest_rate_pct.map((x,idx)=>idx===i?v:x)}))} />
                    </div>
                    <div className="mt-3">
                        <CalculatedRow label="= Cumulative Annualized Capex" unit="₹ cr" series={computed.cumulativeAnnualizedCapex} help="Yearly payment stream" />
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-bold text-gray-500 uppercase mb-2">Operational Cash Flow</div>
                    <MeasureWizardSeriesRow years={YEARS} label="Opex" unit="₹ cr" series={stack.opex_cr} onChange={(i,v)=>setStack(s=>({...s, opex_cr: s.opex_cr.map((x,idx)=>idx===i?v:x)}))} />
                    <div className="mt-2">
                        <MeasureWizardSeriesRow years={YEARS} label="Additional Revenue" unit="₹ cr" series={stack.additional_revenue_cr} onChange={(i,v)=>setStack(s=>({...s, additional_revenue_cr: s.additional_revenue_cr.map((x,idx)=>idx===i?v:x)}))} />
                    </div>
                  </div>
               </div>

               {/* 4. Results Summary */}
               <div className="bg-blue-50 p-4 rounded-xl border border-blue-200 text-sm">
                  <div className="font-bold text-blue-900 mb-2">Calculation Summary</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                     <div>
                        <label className="block text-xs text-gray-500 mb-1">Representative Year</label>
                        <select className="bg-white border border-gray-300 rounded px-2 py-1 font-medium" value={activeRepIdx} onChange={e=>setRepYearIdx(Number(e.target.value))}>
                           {computed.YEARS.map((y,i)=><option key={y} value={i}>{y}</option>)}
                        </select>
                     </div>
                     <div>
                        <div className="text-gray-500 text-xs">Abatement Cost (Discounted Unit Cost)</div>
                        <div className="font-bold text-xl">{currency} {formatNumber(computed.abatementCostPerTon)} / tCO₂</div>
                     </div>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2 text-gray-700 border-t border-blue-200 pt-2">
                     <div>Yearly Abatement: <b>{formatNumber(activeRep.direct_t)} tCO₂</b></div>
                     <div>Net Annual Cost: <b>{currency} {formatNumber(activeRep.net_cost_cr)} cr</b></div>
                  </div>
                  <div className="mt-1 text-[10px] text-gray-500 italic">
                     Metric = (Net Annual Cost / Abatement) / (1 + r)
                  </div>
               </div>
            </div>
          )}
        </div>

        <div className="p-4 border-t flex justify-end gap-2">
           <button onClick={onClose} className={UI_CLASSES.SecondaryButton}>Cancel</button>
           <button onClick={tab==="quick"?saveQuick:saveTemplate} className={UI_CLASSES.PrimaryButton}>Save Measure</button>
        </div>
      </div>
    </div>
  );
}
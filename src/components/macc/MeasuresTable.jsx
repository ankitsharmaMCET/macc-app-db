import React, { useRef } from 'react';
import CollapsibleSection from '../ui/CollapsibleSection';
import { csvToJson, jsonToCsv, saveBlob } from '../../utils/dataHelpers';
import { UI_CLASSES } from '../../utils/constants';

// --- Icons ---
const EditIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
  </svg>
);

const TrashIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="3 6 5 6 21 6"></polyline>
    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
  </svg>
);

const ChartIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <line x1="18" y1="20" x2="18" y2="10"></line>
    <line x1="12" y1="20" x2="12" y2="4"></line>
    <line x1="6" y1="20" x2="6" y2="14"></line>
  </svg>
);

export default function MeasuresTable({ measures, sectors, selectedSector, setMeasures, setInspectedId, setEditingMeasure, setWizardOpen }) {
  const fileInputRef = useRef(null);

  const filtered = (measures || [])
    .filter(m => selectedSector === "All sectors" || m.sector === selectedSector);
  
  const importCSV = (rows) => {
    if (!rows || rows.length === 0) return;
    const baseId = Math.max(0, ...(measures || []).map(m => m.id)) + 1;
    const parsed = rows
      .filter(r => r.name || r.Measure || r.intervention) // Skip empty rows
      .map((r, i) => ({ 
        id: baseId + i, 
        name: r.name || r.Measure || r.intervention || `Row ${i + 1}`, 
        sector: r.sector || r.Sector || (sectors[0] || "Power"), 
        abatement_tco2: Number(r.abatement_tco2 || r.abatement || r.Abatement || 0), 
        cost_per_tco2: Number(r.cost_per_tco2 || r.cost || r.Cost || 0), 
        selected: String(r.selected ?? "true").toLowerCase() !== "false", 
        details: r.details ? JSON.parse(JSON.stringify(r.details)) : undefined, // Safety copy
      }));
    setMeasures([...(measures || []), ...parsed]);
  };

  const exportCSV = () => {
    const rows = (measures || []).map(({ id, ...rest }) => rest);
    const text = jsonToCsv(rows);
    saveBlob("macc_measures.csv", "text/csv", text);
  };

  // Helper to update a specific measure field
  const updateMeasure = (id, field, value) => {
    setMeasures(prev => prev.map(m => m.id === id ? { ...m, [field]: value } : m));
  };
  
  return (
    <CollapsibleSection title="Measures Table" storageKey="macc_collapse_measures" defaultOpen={true}>
      {/* Toolbar */}
      <div className="flex items-center justify-between mb-3">
        <div className="text-xs text-gray-500">
           Showing <b>{filtered.length}</b> measures for <b>{selectedSector}</b>
        </div>
        <div className="flex space-x-2">
           <button className={UI_CLASSES.SecondaryButton.replace('py-2', 'py-1.5')} onClick={exportCSV}>
             Export CSV
           </button>
           <button className={UI_CLASSES.SecondaryButton.replace('py-2', 'py-1.5')} onClick={() => fileInputRef.current?.click()}>
             Import CSV
           </button>
           <input 
             ref={fileInputRef} 
             type="file" 
             accept=".csv" 
             hidden 
             onChange={(e) => { 
                const f = e.target.files?.[0]; 
                if (!f) return; 
                const reader = new FileReader(); 
                reader.onload = () => importCSV(csvToJson(String(reader.result))); 
                reader.readAsText(f); 
                e.currentTarget.value = ''; 
             }} 
           />
        </div>
      </div>

      {/* Table Container */}
      <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white shadow-sm max-h-[500px] overflow-y-auto">
        <table className="min-w-full text-sm relative">
          <thead className="sticky top-0 z-10">
            <tr className="bg-gray-100 text-gray-700 uppercase text-xs tracking-wider border-b border-gray-200">
              <th className="p-3 text-center w-12 font-semibold">Use</th>
              <th className="p-3 text-left font-semibold">Measure Name</th>
              <th className="p-3 text-left font-semibold w-32">Sector</th>
              <th className="p-3 text-right font-semibold w-32">Abatement <span className="normal-case text-gray-500">(tCO₂)</span></th>
              <th className="p-3 text-right font-semibold w-36">Marginal Cost <span className="normal-case text-gray-500">(₹/tCO₂)</span></th>
              <th className="p-3 text-center font-semibold w-24">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {filtered.map((m) => (
              <tr key={m.id} className="hover:bg-blue-50/50 transition-colors group">
                {/* Checkbox */}
                <td className="p-3 text-center">
                  <input 
                    type="checkbox" 
                    checked={m.selected} 
                    onChange={(e) => updateMeasure(m.id, 'selected', e.target.checked)} 
                    className="form-checkbox h-4 w-4 text-blue-600 rounded border-gray-300 focus:ring-blue-500 cursor-pointer" 
                  />
                </td>

                {/* Name & Timeseries Badge */}
                <td className="p-2">
                  <div className="flex flex-col">
                    <input 
                       className="border border-transparent bg-transparent hover:bg-white hover:border-gray-300 focus:bg-white focus:border-blue-500 rounded px-2 py-1 w-full text-sm font-medium text-gray-800 transition-all outline-none" 
                       value={m.name} 
                       onChange={(e) => updateMeasure(m.id, 'name', e.target.value)} 
                    />
                    {m.details?.per_year && (
                      <button 
                        className="flex items-center gap-1 text-[10px] text-blue-600 bg-blue-50 w-fit px-1.5 py-0.5 rounded ml-2 mt-0.5 hover:bg-blue-100 transition-colors"
                        onClick={() => setInspectedId(m.id)}
                        title="View detailed yearly data"
                      >
                         <ChartIcon /> Timeseries Data
                      </button>
                    )}
                  </div>
                </td>

                {/* Sector */}
                <td className="p-2">
                  <select 
                     className="border border-transparent bg-transparent hover:bg-white hover:border-gray-300 focus:bg-white focus:border-blue-500 rounded px-2 py-1 w-full text-sm cursor-pointer outline-none" 
                     value={m.sector} 
                     onChange={(e) => updateMeasure(m.id, 'sector', e.target.value)}
                  >
                    {sectors.map((s) => <option key={s}>{s}</option>)}
                  </select>
                </td>

                {/* Abatement */}
                <td className="p-2 text-right">
                  <input 
                    type="number" 
                    className="border border-transparent bg-transparent hover:bg-white hover:border-gray-300 focus:bg-white focus:border-blue-500 rounded px-2 py-1 w-full text-right text-sm outline-none font-mono text-gray-700" 
                    value={m.abatement_tco2} 
                    onChange={(e) => updateMeasure(m.id, 'abatement_tco2', Number(e.target.value))} 
                  />
                </td>

                {/* Cost */}
                <td className="p-2 text-right">
                  <input 
                    type="number" 
                    className={`border border-transparent bg-transparent hover:bg-white hover:border-gray-300 focus:bg-white focus:border-blue-500 rounded px-2 py-1 w-full text-right text-sm outline-none font-mono ${m.cost_per_tco2 < 0 ? 'text-green-600 font-semibold' : 'text-gray-700'}`}
                    value={m.cost_per_tco2} 
                    onChange={(e) => updateMeasure(m.id, 'cost_per_tco2', Number(e.target.value))} 
                  />
                </td>

                {/* Actions */}
                <td className="p-2">
                  <div className="flex justify-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                    <button
                      className="p-1.5 rounded-md text-blue-600 hover:bg-blue-100 border border-transparent hover:border-blue-200"
                      onClick={() => setEditingMeasure(m) || setWizardOpen(true)}
                      title="Edit Measure Details"
                    >
                      <EditIcon />
                    </button>
                    <button
                      className="p-1.5 rounded-md text-red-600 hover:bg-red-100 border border-transparent hover:border-red-200"
                      onClick={() => {
                        if(window.confirm(`Delete "${m.name}"?`)) {
                           setMeasures(measures.filter(x => x.id !== m.id));
                        }
                      }}
                      title="Delete Measure"
                    >
                      <TrashIcon />
                    </button>
                  </div>
                </td>
              </tr>
            ))}

            {filtered.length === 0 && (
              <tr>
                <td colSpan={6} className="p-8 text-center text-gray-500">
                  <div className="italic mb-2">No measures found for the selected filter.</div>
                  <button className="text-blue-600 hover:underline text-xs" onClick={()=>setWizardOpen(true)}>
                    + Add your first measure
                  </button>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      
      <div className="mt-2 flex justify-between text-[10px] text-gray-400">
         <span>Total Measures: {measures?.length || 0}</span>
         <span>CSV columns: id, name, sector, abatement_tco2, cost_per_tco2, selected, details</span>
      </div>
    </CollapsibleSection>
  );
}
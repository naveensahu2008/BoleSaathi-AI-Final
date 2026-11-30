import React, { useState } from 'react';
import { Sun, Wrench, ShieldCheck, Plus, Calendar } from 'lucide-react';
import { Language, SolarData, SolarProject, SolarTechnician } from '../types';
import { GroupedBarChart } from './Charts';

interface SolarDashboardProps {
  activeTab: string;
  onTabChange: (tab: string) => void;
  language: Language;
  data: SolarData;
  onUpdateData: (next: SolarData) => void;
}

export const SolarDashboard: React.FC<SolarDashboardProps> = ({
  activeTab,
  onTabChange,
  language,
  data,
  onUpdateData,
}) => {
  const [custName, setCustName] = useState('');
  const [city, setCity] = useState('');
  const [kw, setKw] = useState('5');
  const [panelSpec, setPanelSpec] = useState('Waaree 540Wp Mono PERC');
  const [invSpec, setInvSpec] = useState('Growatt 5kW On-Grid');

  const [techName, setTechName] = useState('');
  const [techSpec, setTechSpec] = useState('');

  const totalKw = data.projects.reduce((s, p) => s + p.capacityKw, 0);
  const totalGen = data.projects.reduce((s, p) => s + p.monthlyGenKwh, 0);
  const syncedCount = data.projects.filter((p) => p.installStage === 'Grid Synced').length;

  const handleAddProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!custName.trim()) return;
    const next: SolarProject = {
      id: `SOL-${Date.now().toString().slice(-4)}`,
      customerName: custName.trim(),
      phone: '9800000000',
      city: city.trim() || 'Jaipur',
      capacityKw: Number(kw) || 3,
      surveyStatus: 'Scheduled',
      installStage: 'Pending',
      panelSpec: panelSpec.trim() || 'Mono PERC 540Wp',
      inverterSpec: invSpec.trim() || 'On-Grid Inverter',
      technician: data.technicians[0]?.name || 'Mahesh Saini',
      warrantyUntil: '2036-06-01',
      nextMaintenanceDate: new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0],
      monthlyGenKwh: 0,
    };
    onUpdateData({ ...data, projects: [next, ...data.projects] });
    setCustName('');
    setCity('');
  };

  const handleAddTech = (e: React.FormEvent) => {
    e.preventDefault();
    if (!techName.trim()) return;
    const next: SolarTechnician = {
      id: `TEC-${Date.now()}`,
      name: techName.trim(),
      phone: '9800000000',
      specialty: techSpec.trim() || 'Rooftop Installation',
      activeSites: 0,
    };
    onUpdateData({ ...data, technicians: [...data.technicians, next] });
    setTechName('');
    setTechSpec('');
  };

  const updateProjectStage = (
    id: string,
    field: 'surveyStatus' | 'installStage',
    value: string
  ) => {
    onUpdateData({
      ...data,
      projects: data.projects.map((p) =>
        p.id === id
          ? {
              ...p,
              [field]: value,
              monthlyGenKwh:
                field === 'installStage' && value === 'Grid Synced' && p.monthlyGenKwh === 0
                  ? p.capacityKw * 125
                  : p.monthlyGenKwh,
            }
          : p
      ),
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">
          {language === 'hi' ? 'सोलर प्रोजेक्ट और सर्विस केंद्र' : 'Solar EPC & Operations Hub'}
        </h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Site surveys, panel &amp; inverter specs, installation stages, warranties &amp; generation
        </p>
      </div>

      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl overflow-x-auto">
        {[
          { id: 'overview', en: 'Generation & Summary', hi: 'उत्पादन और सारांश' },
          { id: 'projects', en: `Sites & Surveys (${data.projects.length})`, hi: `साइट्स और सर्वे (${data.projects.length})` },
          { id: 'warranty', en: 'Warranty & Maintenance', hi: 'वारंटी और रखरखाव' },
          { id: 'technicians', en: `Technicians (${data.technicians.length})`, hi: `टेक्नीशियन (${data.technicians.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => onTabChange(t.id)}
            className={`px-3.5 py-2 min-h-[40px] rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 ${
              activeTab === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            {language === 'hi' ? t.hi : t.en}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Total Capacity</div>
          <div className="text-2xl font-bold text-slate-900 font-mono-num mt-1">{totalKw} kW</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Monthly Solar Output</div>
          <div className="text-2xl font-bold text-emerald-700 font-mono-num mt-1">
            {totalGen} kWh
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Grid-Synced Sites</div>
          <div className="text-2xl font-bold text-blue-700 font-mono-num mt-1">
            {syncedCount}/{data.projects.length}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Active Technicians</div>
          <div className="text-2xl font-bold text-slate-900 font-mono-num mt-1">
            {data.technicians.length}
          </div>
        </div>
      </div>

      {activeTab === 'overview' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h2 className="font-display font-bold text-base text-slate-900 mb-1">
            Site Solar Generation (kWh / Month)
          </h2>
          <p className="text-xs text-slate-500 mb-4">
            Measured monthly output across commissioned rooftop installations
          </p>
          <GroupedBarChart
            data={data.projects.map((p) => ({
              label: p.customerName.split(' ')[0],
              primary: p.monthlyGenKwh,
              secondary: p.capacityKw * 130,
            }))}
            primaryLabel="Actual Generation (kWh)"
            secondaryLabel="Expected Target (kWh)"
            formatValue={(v) => `${v} kWh`}
            height={210}
          />
        </div>
      )}

      {activeTab === 'projects' && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddProject}
            className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-12 gap-2.5"
          >
            <input
              type="text"
              value={custName}
              onChange={(e) => setCustName(e.target.value)}
              placeholder="Solar Customer Name *"
              className="sm:col-span-3 min-h-[42px] px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg"
            />
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="City"
              className="sm:col-span-2 min-h-[42px] px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg"
            />
            <input
              type="number"
              value={kw}
              onChange={(e) => setKw(e.target.value)}
              placeholder="kW"
              className="sm:col-span-1 min-h-[42px] px-2 text-sm bg-slate-50 border border-slate-200 rounded-lg font-mono-num"
            />
            <input
              type="text"
              value={panelSpec}
              onChange={(e) => setPanelSpec(e.target.value)}
              placeholder="Panel Spec"
              className="sm:col-span-2 min-h-[42px] px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg"
            />
            <input
              type="text"
              value={invSpec}
              onChange={(e) => setInvSpec(e.target.value)}
              placeholder="Inverter Spec"
              className="sm:col-span-2 min-h-[42px] px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg"
            />
            <button
              type="submit"
              className="sm:col-span-2 min-h-[42px] rounded-lg bg-blue-600 text-white text-xs font-semibold inline-flex items-center justify-center gap-1"
            >
              <Plus className="w-4 h-4" />
              <span>Add Site</span>
            </button>
          </form>

          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            {data.projects.map((p) => (
              <div key={p.id} className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <Sun className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-sm font-semibold text-slate-900">
                      {p.id} · {p.customerName} ({p.city} · {p.capacityKw} kW)
                    </div>
                    <div className="text-xs text-slate-500">
                      Panels: {p.panelSpec} · Inverter: {p.inverterSpec} · Tech: {p.technician}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={p.surveyStatus}
                    onChange={(e) => updateProjectStage(p.id, 'surveyStatus', e.target.value)}
                    className="min-h-[38px] px-2.5 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-lg"
                  >
                    <option value="Scheduled">Survey Scheduled</option>
                    <option value="Survey Done">Survey Done</option>
                    <option value="Approved">Approved</option>
                  </select>
                  <select
                    value={p.installStage}
                    onChange={(e) => updateProjectStage(p.id, 'installStage', e.target.value)}
                    className="min-h-[38px] px-2.5 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-lg"
                  >
                    <option value="Pending">Install Pending</option>
                    <option value="Mounting">Mounting</option>
                    <option value="Wiring">Wiring</option>
                    <option value="Grid Synced">Grid Synced</option>
                  </select>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'warranty' && (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {data.projects.map((p) => (
            <div key={p.id} className="p-4 flex items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-semibold text-slate-900">
                    {p.customerName} · {p.capacityKw} kW
                  </div>
                  <div className="text-xs text-slate-500">
                    {p.panelSpec} · {p.inverterSpec}
                  </div>
                </div>
              </div>
              <div className="text-right font-mono-num text-xs">
                <div className="font-semibold text-emerald-700">Warranty: {p.warrantyUntil}</div>
                <div className="text-slate-500 flex items-center justify-end gap-1 mt-0.5">
                  <Calendar className="w-3.5 h-3.5" />
                  <span>Service: {p.nextMaintenanceDate}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {activeTab === 'technicians' && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddTech}
            className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row gap-2.5"
          >
            <input
              type="text"
              value={techName}
              onChange={(e) => setTechName(e.target.value)}
              placeholder="Technician Name *"
              className="flex-1 min-h-[42px] px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg"
            />
            <input
              type="text"
              value={techSpec}
              onChange={(e) => setTechSpec(e.target.value)}
              placeholder="Specialty (e.g. Net Metering & Wiring)"
              className="flex-1 min-h-[42px] px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg"
            />
            <button
              type="submit"
              className="min-h-[42px] px-4 rounded-lg bg-blue-600 text-white text-xs font-semibold"
            >
              Add Technician
            </button>
          </form>

          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            {data.technicians.map((t) => (
              <div key={t.id} className="p-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Wrench className="w-5 h-5 text-blue-600" />
                  <div>
                    <div className="text-sm font-semibold text-slate-900">{t.name}</div>
                    <div className="text-xs text-slate-500">{t.specialty} · +91 {t.phone}</div>
                  </div>
                </div>
                <div className="text-xs font-mono-num font-bold text-slate-700">
                  {t.activeSites} active sites
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

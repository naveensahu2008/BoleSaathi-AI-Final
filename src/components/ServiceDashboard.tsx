import React, { useState } from 'react';
import { Calendar, Wrench, Users, Plus, CheckCircle2 } from 'lucide-react';
import { Language, ServiceClient, ServiceData, ServiceJob } from '../types';
import { formatINR } from '../utils/storage';

interface ServiceDashboardProps {
  activeTab: string;
  onTabChange: (tab: string) => void;
  language: Language;
  data: ServiceData;
  onUpdateData: (next: ServiceData) => void;
}

export const ServiceDashboard: React.FC<ServiceDashboardProps> = ({
  activeTab,
  onTabChange,
  language,
  data,
  onUpdateData,
}) => {
  const [jobClient, setJobClient] = useState(data.clients[0]?.name || '');
  const [jobService, setJobService] = useState('');
  const [jobDate, setJobDate] = useState(new Date().toISOString().split('T')[0]);
  const [jobTime, setJobTime] = useState('03:00 PM');
  const [jobFee, setJobFee] = useState('');

  const [cliName, setCliName] = useState('');
  const [cliPhone, setCliPhone] = useState('');
  const [cliAddr, setCliAddr] = useState('');
  const [cliEquip, setCliEquip] = useState('');

  const collectedRevenue = data.jobs
    .filter((j) => j.paymentStatus === 'Paid')
    .reduce((s, j) => s + j.fee, 0);
  const unpaidRevenue = data.jobs
    .filter((j) => j.paymentStatus === 'Unpaid')
    .reduce((s, j) => s + j.fee, 0);
  const activeJobs = data.jobs.filter((j) => j.status !== 'Completed');

  const handleAddJob = (e: React.FormEvent) => {
    e.preventDefault();
    if (!jobService.trim()) return;
    const clientObj = data.clients.find((c) => c.name === jobClient);
    const next: ServiceJob = {
      id: `JOB-${Date.now().toString().slice(-4)}`,
      clientName: jobClient || 'Walk-in Client',
      phone: clientObj?.phone || '9800000000',
      serviceType: jobService.trim(),
      appointmentDate: jobDate,
      appointmentTime: jobTime,
      status: 'Scheduled',
      fee: Number(jobFee) || 800,
      paymentStatus: 'Unpaid',
      followUpDate: new Date(Date.now() + 90 * 86400000).toISOString().split('T')[0],
    };
    onUpdateData({ ...data, jobs: [next, ...data.jobs] });
    setJobService('');
    setJobFee('');
  };

  const handleAddClient = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cliName.trim()) return;
    const next: ServiceClient = {
      id: `SRV-${Date.now()}`,
      name: cliName.trim(),
      phone: cliPhone.trim() || '9800000000',
      address: cliAddr.trim() || 'Local Area',
      applianceOrService: cliEquip.trim() || 'General Maintenance',
    };
    onUpdateData({ ...data, clients: [next, ...data.clients] });
    setCliName('');
    setCliPhone('');
    setCliAddr('');
    setCliEquip('');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">
          {language === 'hi' ? 'सर्विस प्रोफेशनल डैशबोर्ड' : 'Service Professional Hub'}
        </h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Appointments, job tracking, customer history, payments &amp; follow-ups
        </p>
      </div>

      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl overflow-x-auto">
        {[
          { id: 'overview', en: `Appointments & Jobs (${data.jobs.length})`, hi: `अपॉइंटमेंट और जॉब (${data.jobs.length})` },
          { id: 'clients', en: `Customers (${data.clients.length})`, hi: `ग्राहक (${data.clients.length})` },
          { id: 'payments', en: 'Payments & Follow-ups', hi: 'पेमेंट और फॉलो-अप' },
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
          <div className="text-xs text-slate-500">Open Jobs</div>
          <div className="text-2xl font-bold text-blue-700 font-mono-num mt-1">
            {activeJobs.length}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Collected Fees</div>
          <div className="text-2xl font-bold text-emerald-700 font-mono-num mt-1">
            {formatINR(collectedRevenue)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Pending Dues</div>
          <div className="text-2xl font-bold text-amber-700 font-mono-num mt-1">
            {formatINR(unpaidRevenue)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Total Customers</div>
          <div className="text-2xl font-bold text-slate-900 font-mono-num mt-1">
            {data.clients.length}
          </div>
        </div>
      </div>

      {activeTab === 'overview' && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddJob}
            className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-12 gap-2.5"
          >
            <select
              value={jobClient}
              onChange={(e) => setJobClient(e.target.value)}
              className="sm:col-span-3 min-h-[42px] px-2.5 text-sm bg-slate-50 border border-slate-200 rounded-lg"
            >
              {data.clients.map((c) => (
                <option key={c.id} value={c.name}>{c.name}</option>
              ))}
            </select>
            <input
              type="text"
              value={jobService}
              onChange={(e) => setJobService(e.target.value)}
              placeholder="Service Type (e.g. AC Repair) *"
              className="sm:col-span-3 min-h-[42px] px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg"
            />
            <input
              type="date"
              value={jobDate}
              onChange={(e) => setJobDate(e.target.value)}
              className="sm:col-span-2 min-h-[42px] px-2 text-sm bg-slate-50 border border-slate-200 rounded-lg font-mono-num"
            />
            <input
              type="text"
              value={jobTime}
              onChange={(e) => setJobTime(e.target.value)}
              placeholder="Time"
              className="sm:col-span-1 min-h-[42px] px-2 text-xs bg-slate-50 border border-slate-200 rounded-lg"
            />
            <input
              type="number"
              value={jobFee}
              onChange={(e) => setJobFee(e.target.value)}
              placeholder="Fee ₹"
              className="sm:col-span-1 min-h-[42px] px-2 text-sm bg-slate-50 border border-slate-200 rounded-lg font-mono-num"
            />
            <button
              type="submit"
              className="sm:col-span-2 min-h-[42px] rounded-lg bg-blue-600 text-white text-xs font-semibold inline-flex items-center justify-center gap-1"
            >
              <Plus className="w-4 h-4" />
              <span>Book Job</span>
            </button>
          </form>

          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            {data.jobs.map((job) => (
              <div key={job.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <Wrench className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-sm font-semibold text-slate-900">
                      {job.id} · {job.clientName} — {job.serviceType}
                    </div>
                    <div className="text-xs text-slate-500 font-mono-num flex items-center gap-2 mt-0.5">
                      <Calendar className="w-3.5 h-3.5" />
                      <span>
                        {job.appointmentDate} at {job.appointmentTime} · Fee {formatINR(job.fee)}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={job.status}
                    onChange={(e) =>
                      onUpdateData({
                        ...data,
                        jobs: data.jobs.map((j) =>
                          j.id === job.id ? { ...j, status: e.target.value as ServiceJob['status'] } : j
                        ),
                      })
                    }
                    className="min-h-[36px] px-2.5 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-lg"
                  >
                    <option value="Scheduled">Scheduled</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Completed">Completed</option>
                  </select>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateData({
                        ...data,
                        jobs: data.jobs.map((j) =>
                          j.id === job.id
                            ? { ...j, paymentStatus: j.paymentStatus === 'Paid' ? 'Unpaid' : 'Paid' }
                            : j
                        ),
                      })
                    }
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold ${
                      job.paymentStatus === 'Paid'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {job.paymentStatus}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'clients' && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddClient}
            className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-12 gap-2.5"
          >
            <input
              type="text"
              value={cliName}
              onChange={(e) => setCliName(e.target.value)}
              placeholder="Client Name *"
              className="sm:col-span-3 min-h-[42px] px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg"
            />
            <input
              type="tel"
              value={cliPhone}
              onChange={(e) => setCliPhone(e.target.value)}
              placeholder="Mobile"
              className="sm:col-span-2 min-h-[42px] px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg font-mono-num"
            />
            <input
              type="text"
              value={cliAddr}
              onChange={(e) => setCliAddr(e.target.value)}
              placeholder="Address"
              className="sm:col-span-3 min-h-[42px] px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg"
            />
            <input
              type="text"
              value={cliEquip}
              onChange={(e) => setCliEquip(e.target.value)}
              placeholder="Appliance / Equipment"
              className="sm:col-span-2 min-h-[42px] px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg"
            />
            <button
              type="submit"
              className="sm:col-span-2 min-h-[42px] rounded-lg bg-blue-600 text-white text-xs font-semibold"
            >
              Add Customer
            </button>
          </form>

          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            {data.clients.map((c) => (
              <div key={c.id} className="p-4 flex items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <Users className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-sm font-semibold text-slate-900">{c.name}</div>
                    <div className="text-xs text-slate-500">
                      +91 {c.phone} · {c.address} · {c.applianceOrService}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'payments' && (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {data.jobs.map((job) => (
            <div key={job.id} className="p-4 flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-semibold text-slate-900">
                  {job.clientName} · {job.serviceType}
                </div>
                <div className="text-xs text-slate-500">
                  Follow-up reminder: {job.followUpDate || 'Not set'} · Status: {job.status}
                </div>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-sm font-bold font-mono-num text-slate-900">
                  {formatINR(job.fee)}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateData({
                      ...data,
                      jobs: data.jobs.map((j) =>
                        j.id === job.id ? { ...j, paymentStatus: 'Paid', status: 'Completed' } : j
                      ),
                    })
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{job.paymentStatus === 'Paid' ? 'Settled' : 'Collect'}</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

import React, { useState } from 'react';
import { Users, Briefcase, CheckCircle2, Plus, IndianRupee } from 'lucide-react';
import {
  BusinessClient,
  BusinessFinanceEntry,
  BusinessOwnerData,
  Employee,
  EmployeeTask,
  Language,
} from '../types';
import { formatINR } from '../utils/storage';
import { DonutBreakdownChart } from './Charts';

interface BusinessOwnerDashboardProps {
  activeTab: string;
  onTabChange: (tab: string) => void;
  language: Language;
  data: BusinessOwnerData;
  onUpdateData: (next: BusinessOwnerData) => void;
}

export const BusinessOwnerDashboard: React.FC<BusinessOwnerDashboardProps> = ({
  activeTab,
  onTabChange,
  language,
  data,
  onUpdateData,
}) => {
  const [clientName, setClientName] = useState('');
  const [clientCompany, setClientCompany] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [clientDeal, setClientDeal] = useState('');

  const [empName, setEmpName] = useState('');
  const [empRole, setEmpRole] = useState('');
  const [empSalary, setEmpSalary] = useState('');

  const [taskTitle, setTaskTitle] = useState('');
  const [taskEmp, setTaskEmp] = useState(data.employees[0]?.name || '');

  const [finTitle, setFinTitle] = useState('');
  const [finType, setFinType] = useState<'income' | 'expense'>('income');
  const [finAmount, setFinAmount] = useState('');

  const totalIncome = data.finances
    .filter((f) => f.type === 'income')
    .reduce((s, f) => s + f.amount, 0);
  const totalExpense = data.finances
    .filter((f) => f.type === 'expense')
    .reduce((s, f) => s + f.amount, 0);
  const pendingReceivables = data.clients.reduce((s, c) => s + c.pendingPayment, 0);

  const handleAddClient = (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientName.trim()) return;
    const next: BusinessClient = {
      id: `BIZ-C${Date.now()}`,
      name: clientName.trim(),
      company: clientCompany.trim() || 'Independent Client',
      phone: clientPhone.trim() || '9800000000',
      stage: 'Lead',
      dealValue: Number(clientDeal) || 25000,
      pendingPayment: Number(clientDeal) || 25000,
    };
    onUpdateData({ ...data, clients: [next, ...data.clients] });
    setClientName('');
    setClientCompany('');
    setClientPhone('');
    setClientDeal('');
  };

  const handleAddEmployee = (e: React.FormEvent) => {
    e.preventDefault();
    if (!empName.trim()) return;
    const next: Employee = {
      id: `EMP-${Date.now()}`,
      name: empName.trim(),
      role: empRole.trim() || 'Staff',
      phone: '9800000000',
      monthlySalary: Number(empSalary) || 18000,
      status: 'Active',
    };
    onUpdateData({ ...data, employees: [...data.employees, next] });
    setEmpName('');
    setEmpRole('');
    setEmpSalary('');
  };

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    const next: EmployeeTask = {
      id: `BT-${Date.now()}`,
      employeeName: taskEmp || data.employees[0]?.name || 'Team',
      title: taskTitle.trim(),
      dueDate: new Date().toISOString().split('T')[0],
      status: 'Pending',
    };
    onUpdateData({ ...data, tasks: [next, ...data.tasks] });
    setTaskTitle('');
  };

  const handleAddFinance = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(finAmount);
    if (!finTitle.trim() || !amt) return;
    const next: BusinessFinanceEntry = {
      id: `BF-${Date.now()}`,
      type: finType,
      title: finTitle.trim(),
      party: 'Business Account',
      amount: amt,
      date: new Date().toISOString().split('T')[0],
      status: 'Paid',
    };
    onUpdateData({ ...data, finances: [next, ...data.finances] });
    setFinTitle('');
    setFinAmount('');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">
          {language === 'hi' ? 'व्यापार प्रबंधन डैशबोर्ड' : 'Business Owner Command Center'}
        </h1>
        <p className="text-sm text-slate-600 mt-0.5">
          CRM pipeline, employee roster, task reminders &amp; business cashflow
        </p>
      </div>

      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl overflow-x-auto">
        {[
          { id: 'overview', en: 'Overview & Cashflow', hi: 'सारांश और नकदी' },
          { id: 'crm', en: `CRM Clients (${data.clients.length})`, hi: `ग्राहक CRM (${data.clients.length})` },
          { id: 'employees', en: `Team & Tasks (${data.employees.length})`, hi: `टीम और कार्य (${data.employees.length})` },
          { id: 'finances', en: 'Income & Expenses', hi: 'आय और व्यय' },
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
          <div className="text-xs text-slate-500">Total Income</div>
          <div className="text-2xl font-bold text-emerald-700 font-mono-num mt-1">
            {formatINR(totalIncome)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Total Expenses</div>
          <div className="text-2xl font-bold text-amber-700 font-mono-num mt-1">
            {formatINR(totalExpense)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Client Receivables</div>
          <div className="text-2xl font-bold text-blue-700 font-mono-num mt-1">
            {formatINR(pendingReceivables)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Active Employees</div>
          <div className="text-2xl font-bold text-slate-900 font-mono-num mt-1">
            {data.employees.length}
          </div>
        </div>
      </div>

      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h2 className="font-display font-bold text-base text-slate-900 mb-4">
              Cashflow &amp; Receivables Overview
            </h2>
            <DonutBreakdownChart
              centerLabel="Net Cashflow"
              centerValue={formatINR(totalIncome - totalExpense)}
              segments={[
                { label: 'Income Collected', value: totalIncome, color: '#10b981' },
                { label: 'Business Expenses', value: totalExpense, color: '#f59e0b' },
                { label: 'Pending Invoices', value: pendingReceivables, color: '#2563eb' },
              ]}
            />
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h2 className="font-display font-bold text-base text-slate-900">
              Pending Employee Tasks
            </h2>
            {data.tasks.map((t) => (
              <div key={t.id} className="p-3 rounded-lg bg-slate-50 flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-slate-900">{t.title}</div>
                  <div className="text-xs text-slate-500">
                    {t.employeeName} · Due {t.dueDate}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateData({
                      ...data,
                      tasks: data.tasks.map((item) =>
                        item.id === t.id
                          ? { ...item, status: item.status === 'Completed' ? 'Pending' : 'Completed' }
                          : item
                      ),
                    })
                  }
                  className={`px-2.5 py-1 rounded text-xs font-semibold ${
                    t.status === 'Completed'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-blue-100 text-blue-800'
                  }`}
                >
                  {t.status}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'crm' && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddClient}
            className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-12 gap-2.5"
          >
            <input
              type="text"
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder="Client Contact Name *"
              className="sm:col-span-3 min-h-[42px] px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg"
            />
            <input
              type="text"
              value={clientCompany}
              onChange={(e) => setClientCompany(e.target.value)}
              placeholder="Company Name"
              className="sm:col-span-3 min-h-[42px] px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg"
            />
            <input
              type="tel"
              value={clientPhone}
              onChange={(e) => setClientPhone(e.target.value)}
              placeholder="Phone"
              className="sm:col-span-2 min-h-[42px] px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg font-mono-num"
            />
            <input
              type="number"
              value={clientDeal}
              onChange={(e) => setClientDeal(e.target.value)}
              placeholder="Deal Value ₹"
              className="sm:col-span-2 min-h-[42px] px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg font-mono-num"
            />
            <button
              type="submit"
              className="sm:col-span-2 min-h-[42px] rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1"
            >
              <Plus className="w-4 h-4" />
              <span>Add Client</span>
            </button>
          </form>

          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            {data.clients.map((c) => (
              <div key={c.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <Briefcase className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-sm font-semibold text-slate-900">
                      {c.name} · {c.company}
                    </div>
                    <div className="text-xs text-slate-500 font-mono-num">
                      +91 {c.phone} · Stage: {c.stage} · Deal {formatINR(c.dealValue)}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right font-mono-num">
                    <div className="text-xs text-slate-500">Pending</div>
                    <div className="text-sm font-bold text-amber-700">{formatINR(c.pendingPayment)}</div>
                  </div>
                  {c.pendingPayment > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateData({
                          ...data,
                          clients: data.clients.map((item) =>
                            item.id === c.id ? { ...item, pendingPayment: 0, stage: 'Active' } : item
                          ),
                        })
                      }
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                    >
                      Mark Paid
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'employees' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h2 className="font-display font-bold text-base text-slate-900">Employee Directory</h2>
            <form onSubmit={handleAddEmployee} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={empName}
                onChange={(e) => setEmpName(e.target.value)}
                placeholder="Name *"
                className="min-h-[40px] px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg"
              />
              <input
                type="text"
                value={empRole}
                onChange={(e) => setEmpRole(e.target.value)}
                placeholder="Role"
                className="min-h-[40px] px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg"
              />
              <div className="flex gap-2">
                <input
                  type="number"
                  value={empSalary}
                  onChange={(e) => setEmpSalary(e.target.value)}
                  placeholder="Salary"
                  className="w-full min-h-[40px] px-2 text-sm bg-slate-50 border border-slate-200 rounded-lg font-mono-num"
                />
                <button
                  type="submit"
                  className="px-3 min-h-[40px] rounded-lg bg-blue-600 text-white text-xs font-semibold shrink-0"
                >
                  Add
                </button>
              </div>
            </form>
            <div className="divide-y divide-slate-100">
              {data.employees.map((emp) => (
                <div key={emp.id} className="py-3 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <Users className="w-4 h-4 text-blue-600" />
                    <div>
                      <div className="text-sm font-semibold text-slate-900">{emp.name}</div>
                      <div className="text-xs text-slate-500">{emp.role} · {emp.status}</div>
                    </div>
                  </div>
                  <div className="text-sm font-mono-num font-bold text-slate-800">
                    {formatINR(emp.monthlySalary)}/mo
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h2 className="font-display font-bold text-base text-slate-900">Assign Staff Task</h2>
            <form onSubmit={handleAddTask} className="flex flex-col sm:flex-row gap-2">
              <select
                value={taskEmp}
                onChange={(e) => setTaskEmp(e.target.value)}
                className="min-h-[40px] px-2.5 text-sm bg-slate-50 border border-slate-200 rounded-lg"
              >
                {data.employees.map((e) => (
                  <option key={e.id} value={e.name}>{e.name}</option>
                ))}
              </select>
              <input
                type="text"
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                placeholder="Task description..."
                className="flex-1 min-h-[40px] px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg"
              />
              <button
                type="submit"
                className="px-4 min-h-[40px] rounded-lg bg-emerald-600 text-white text-xs font-semibold"
              >
                Assign
              </button>
            </form>
            <div className="divide-y divide-slate-100">
              {data.tasks.map((t) => (
                <div key={t.id} className="py-3 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-medium text-slate-900">{t.title}</div>
                    <div className="text-xs text-slate-500">{t.employeeName} · {t.dueDate}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateData({
                        ...data,
                        tasks: data.tasks.map((item) =>
                          item.id === t.id
                            ? { ...item, status: item.status === 'Completed' ? 'Pending' : 'Completed' }
                            : item
                        ),
                      })
                    }
                    className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{t.status}</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'finances' && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddFinance}
            className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-12 gap-2.5"
          >
            <select
              value={finType}
              onChange={(e) => setFinType(e.target.value as 'income' | 'expense')}
              className="sm:col-span-2 min-h-[42px] px-2.5 text-sm bg-slate-50 border border-slate-200 rounded-lg"
            >
              <option value="income">Income</option>
              <option value="expense">Expense</option>
            </select>
            <input
              type="text"
              value={finTitle}
              onChange={(e) => setFinTitle(e.target.value)}
              placeholder="Invoice / Expense description *"
              className="sm:col-span-5 min-h-[42px] px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg"
            />
            <input
              type="number"
              value={finAmount}
              onChange={(e) => setFinAmount(e.target.value)}
              placeholder="Amount ₹ *"
              className="sm:col-span-3 min-h-[42px] px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg font-mono-num"
            />
            <button
              type="submit"
              className="sm:col-span-2 min-h-[42px] rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1"
            >
              <IndianRupee className="w-4 h-4" />
              <span>Record</span>
            </button>
          </form>

          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            {data.finances.map((f) => (
              <div key={f.id} className="p-4 flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-semibold text-slate-900">{f.title}</div>
                  <div className="text-xs text-slate-500">
                    {f.party} · {f.date} · {f.status}
                  </div>
                </div>
                <div
                  className={`text-sm font-bold font-mono-num ${
                    f.type === 'income' ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {f.type === 'income' ? '+' : '-'}
                  {formatINR(f.amount)}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useState } from 'react';
import { CheckSquare, Square, Plus, Trash2, StickyNote } from 'lucide-react';
import { GeneralLedgerEntry, GeneralNote, GeneralTask, Language, OtherData } from '../types';
import { formatINR } from '../utils/storage';

interface OtherDashboardProps {
  activeTab: string;
  onTabChange: (tab: string) => void;
  language: Language;
  data: OtherData;
  onUpdateData: (next: OtherData) => void;
}

export const OtherDashboard: React.FC<OtherDashboardProps> = ({
  activeTab,
  onTabChange,
  language,
  data,
  onUpdateData,
}) => {
  const [taskTitle, setTaskTitle] = useState('');
  const [taskCat, setTaskCat] = useState('Work');

  const [ledgerTitle, setLedgerTitle] = useState('');
  const [ledgerType, setLedgerType] = useState<'income' | 'expense'>('income');
  const [ledgerAmt, setLedgerAmt] = useState('');

  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');

  const totalIncome = data.ledger
    .filter((l) => l.type === 'income')
    .reduce((s, l) => s + l.amount, 0);
  const totalExpense = data.ledger
    .filter((l) => l.type === 'expense')
    .reduce((s, l) => s + l.amount, 0);

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    const next: GeneralTask = {
      id: `OT-${Date.now()}`,
      title: taskTitle.trim(),
      category: taskCat,
      dueDate: new Date().toISOString().split('T')[0],
      done: false,
    };
    onUpdateData({ ...data, tasks: [next, ...data.tasks] });
    setTaskTitle('');
  };

  const handleAddLedger = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(ledgerAmt);
    if (!ledgerTitle.trim() || !amt) return;
    const next: GeneralLedgerEntry = {
      id: `OL-${Date.now()}`,
      title: ledgerTitle.trim(),
      type: ledgerType,
      amount: amt,
      date: new Date().toISOString().split('T')[0],
    };
    onUpdateData({ ...data, ledger: [next, ...data.ledger] });
    setLedgerTitle('');
    setLedgerAmt('');
  };

  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim() || !noteContent.trim()) return;
    const next: GeneralNote = {
      id: `ON-${Date.now()}`,
      title: noteTitle.trim(),
      content: noteContent.trim(),
      updatedAt: new Date().toISOString(),
    };
    onUpdateData({ ...data, notes: [next, ...data.notes] });
    setNoteTitle('');
    setNoteContent('');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">
          {language === 'hi' ? 'कस्टम कार्य और हिसाब डायरी' : data.workspaceName}
        </h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Flexible daily tasks, personal income/expense diary &amp; quick notes
        </p>
      </div>

      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl overflow-x-auto">
        {[
          { id: 'overview', en: 'Tasks & Diary', hi: 'कार्य और डायरी' },
          { id: 'ledger', en: 'Income & Expense', hi: 'आय और व्यय' },
          { id: 'notes', en: `Quick Notes (${data.notes.length})`, hi: `नोट्स (${data.notes.length})` },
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

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Open Tasks</div>
          <div className="text-2xl font-bold text-slate-900 font-mono-num mt-1">
            {data.tasks.filter((t) => !t.done).length}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Total Income</div>
          <div className="text-2xl font-bold text-emerald-700 font-mono-num mt-1">
            {formatINR(totalIncome)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Net Balance</div>
          <div className="text-2xl font-bold text-blue-700 font-mono-num mt-1">
            {formatINR(totalIncome - totalExpense)}
          </div>
        </div>
      </div>

      {activeTab === 'overview' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <form onSubmit={handleAddTask} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              placeholder="Add a task or reminder..."
              className="flex-1 min-h-[42px] px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg"
            />
            <input
              type="text"
              value={taskCat}
              onChange={(e) => setTaskCat(e.target.value)}
              placeholder="Category"
              className="sm:w-36 min-h-[42px] px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg"
            />
            <button
              type="submit"
              className="min-h-[42px] px-4 rounded-lg bg-blue-600 text-white text-xs font-semibold inline-flex items-center justify-center gap-1"
            >
              <Plus className="w-4 h-4" />
              <span>Add Task</span>
            </button>
          </form>

          <div className="divide-y divide-slate-100">
            {data.tasks.map((t) => (
              <div key={t.id} className="py-3 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateData({
                      ...data,
                      tasks: data.tasks.map((item) =>
                        item.id === t.id ? { ...item, done: !item.done } : item
                      ),
                    })
                  }
                  className="flex items-center gap-3 text-left flex-1"
                >
                  {t.done ? (
                    <CheckSquare className="w-5 h-5 text-emerald-600 shrink-0" />
                  ) : (
                    <Square className="w-5 h-5 text-slate-400 shrink-0" />
                  )}
                  <div>
                    <div className={`text-sm font-medium ${t.done ? 'line-through text-slate-400' : 'text-slate-900'}`}>
                      {t.title}
                    </div>
                    <div className="text-xs text-slate-500">{t.category} · {t.dueDate}</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateData({ ...data, tasks: data.tasks.filter((item) => item.id !== t.id) })
                  }
                  className="p-2 text-slate-400 hover:text-red-600"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'ledger' && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddLedger}
            className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-12 gap-2.5"
          >
            <select
              value={ledgerType}
              onChange={(e) => setLedgerType(e.target.value as 'income' | 'expense')}
              className="sm:col-span-2 min-h-[42px] px-2.5 text-sm bg-slate-50 border border-slate-200 rounded-lg"
            >
              <option value="income">Income</option>
              <option value="expense">Expense</option>
            </select>
            <input
              type="text"
              value={ledgerTitle}
              onChange={(e) => setLedgerTitle(e.target.value)}
              placeholder="Entry Title *"
              className="sm:col-span-5 min-h-[42px] px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg"
            />
            <input
              type="number"
              value={ledgerAmt}
              onChange={(e) => setLedgerAmt(e.target.value)}
              placeholder="Amount ₹ *"
              className="sm:col-span-3 min-h-[42px] px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg font-mono-num"
            />
            <button
              type="submit"
              className="sm:col-span-2 min-h-[42px] rounded-lg bg-blue-600 text-white text-xs font-semibold"
            >
              Save
            </button>
          </form>

          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            {data.ledger.map((item) => (
              <div key={item.id} className="p-4 flex items-center justify-between">
                <div>
                  <div className="text-sm font-semibold text-slate-900">{item.title}</div>
                  <div className="text-xs text-slate-500">{item.date}</div>
                </div>
                <div
                  className={`text-sm font-bold font-mono-num ${
                    item.type === 'income' ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {item.type === 'income' ? '+' : '-'}
                  {formatINR(item.amount)}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'notes' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={handleAddNote}
            className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-3"
          >
            <h2 className="font-display font-bold text-base text-slate-900">New Quick Note</h2>
            <input
              type="text"
              value={noteTitle}
              onChange={(e) => setNoteTitle(e.target.value)}
              placeholder="Note Title *"
              className="w-full min-h-[42px] px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg"
            />
            <textarea
              rows={4}
              value={noteContent}
              onChange={(e) => setNoteContent(e.target.value)}
              placeholder="Write details..."
              className="w-full p-3 text-sm bg-slate-50 border border-slate-200 rounded-lg"
            />
            <button
              type="submit"
              className="w-full min-h-[42px] rounded-lg bg-blue-600 text-white text-sm font-semibold"
            >
              Save Note
            </button>
          </form>

          <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {data.notes.map((n) => (
              <div key={n.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
                <div className="flex items-center gap-2 text-blue-700">
                  <StickyNote className="w-4 h-4" />
                  <h3 className="font-display font-bold text-sm text-slate-900">{n.title}</h3>
                </div>
                <p className="text-sm text-slate-600 leading-relaxed">{n.content}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

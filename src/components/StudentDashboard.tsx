import React, { useState } from 'react';
import {
  CheckSquare,
  Square,
  Plus,
  Trash2,
  Calendar,
  BookOpen,
  Bell,
  Clock,
} from 'lucide-react';
import { Language, StudentData, StudentTask, StudentTest, TimetableSlot } from '../types';
import { GroupedBarChart } from './Charts';

interface StudentDashboardProps {
  activeTab: string;
  onTabChange: (tab: string) => void;
  language: Language;
  data: StudentData;
  onUpdateData: (next: StudentData) => void;
}

export const StudentDashboard: React.FC<StudentDashboardProps> = ({
  activeTab,
  onTabChange,
  language,
  data,
  onUpdateData,
}) => {
  const [taskTitle, setTaskTitle] = useState('');
  const [taskSubject, setTaskSubject] = useState('Mathematics');
  const [taskDue, setTaskDue] = useState('06:00 PM');
  const [taskPriority, setTaskPriority] = useState<StudentTask['priority']>('medium');

  const [slotDay, setSlotDay] = useState<TimetableSlot['day']>('Mon');
  const [slotTime, setSlotTime] = useState('06:00 - 07:30 PM');
  const [slotSubject, setSlotSubject] = useState('Physics');
  const [slotTopic, setSlotTopic] = useState('');

  const [testTitle, setTestTitle] = useState('');
  const [testSubject, setTestSubject] = useState('Mathematics');
  const [testDate, setTestDate] = useState(new Date().toISOString().split('T')[0]);
  const [testSyllabus, setTestSyllabus] = useState('');
  const [testMaxMarks, setTestMaxMarks] = useState('50');

  const completedTasks = data.tasks.filter((t) => t.completed).length;
  const totalHours = data.subjects.reduce((s, sub) => s + sub.hoursStudied, 0);
  const avgProgress = Math.round(
    data.subjects.reduce((s, sub) => s + sub.progress, 0) / Math.max(1, data.subjects.length)
  );
  const upcomingTests = data.tests.filter((t) => t.scoredMarks === undefined);

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    const next: StudentTask = {
      id: `ST-${Date.now()}`,
      title: taskTitle.trim(),
      subject: taskSubject,
      dueTime: taskDue,
      priority: taskPriority,
      completed: false,
    };
    onUpdateData({ ...data, tasks: [next, ...data.tasks] });
    setTaskTitle('');
  };

  const toggleTask = (id: string) => {
    onUpdateData({
      ...data,
      tasks: data.tasks.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t)),
    });
  };

  const deleteTask = (id: string) => {
    onUpdateData({ ...data, tasks: data.tasks.filter((t) => t.id !== id) });
  };

  const handleAddSlot = (e: React.FormEvent) => {
    e.preventDefault();
    if (!slotTopic.trim()) return;
    const next: TimetableSlot = {
      id: `TT-${Date.now()}`,
      day: slotDay,
      time: slotTime,
      subject: slotSubject,
      topic: slotTopic.trim(),
    };
    onUpdateData({ ...data, timetable: [...data.timetable, next] });
    setSlotTopic('');
  };

  const handleAddTest = (e: React.FormEvent) => {
    e.preventDefault();
    if (!testTitle.trim()) return;
    const next: StudentTest = {
      id: `TST-${Date.now()}`,
      title: testTitle.trim(),
      subject: testSubject,
      date: testDate,
      syllabus: testSyllabus.trim() || 'Full Chapter',
      maxMarks: Number(testMaxMarks) || 50,
    };
    onUpdateData({ ...data, tests: [next, ...data.tests] });
    setTestTitle('');
    setTestSyllabus('');
  };

  const updateSubjectProgress = (id: string, deltaProgress: number, deltaHours: number) => {
    onUpdateData({
      ...data,
      subjects: data.subjects.map((s) =>
        s.id === id
          ? {
              ...s,
              progress: Math.min(100, Math.max(0, s.progress + deltaProgress)),
              hoursStudied: Math.max(0, s.hoursStudied + deltaHours),
            }
          : s
      ),
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">
          {language === 'hi' ? 'विद्यार्थी स्टडी प्लानर' : 'Student Study Planner'}
        </h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Daily tasks, study timetable, exam reminders &amp; subject mastery reports
        </p>
      </div>

      {/* Sub-navigation */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl overflow-x-auto">
        {[
          { id: 'overview', en: 'Planner & Reports', hi: 'प्लानर और रिपोर्ट' },
          { id: 'timetable', en: 'Study Timetable', hi: 'टाइमटेबल' },
          { id: 'tests', en: 'Tests & Reminders', hi: 'टेस्ट और रिमाइंडर' },
          { id: 'subjects', en: 'Subject Progress', hi: 'विषय प्रगति' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => onTabChange(t.id)}
            className={`px-3.5 py-2 min-h-[40px] rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 ${
              activeTab === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {language === 'hi' ? t.hi : t.en}
          </button>
        ))}
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Today&apos;s Tasks</div>
          <div className="text-2xl font-bold text-slate-900 font-mono-num mt-1">
            {completedTasks}/{data.tasks.length}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Total Study Hours</div>
          <div className="text-2xl font-bold text-blue-700 font-mono-num mt-1">{totalHours} hrs</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Syllabus Mastery</div>
          <div className="text-2xl font-bold text-emerald-700 font-mono-num mt-1">{avgProgress}%</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Upcoming Tests</div>
          <div className="text-2xl font-bold text-amber-700 font-mono-num mt-1">
            {upcomingTests.length}
          </div>
        </div>
      </div>

      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Daily Task Planner */}
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h2 className="font-display font-bold text-base text-slate-900">Daily Task Planner</h2>
            <form onSubmit={handleAddTask} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input
                type="text"
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                placeholder="Add study task..."
                className="sm:col-span-5 min-h-[42px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg"
              />
              <select
                value={taskSubject}
                onChange={(e) => setTaskSubject(e.target.value)}
                className="sm:col-span-3 min-h-[42px] px-2 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg"
              >
                {data.subjects.map((s) => (
                  <option key={s.id} value={s.name}>{s.name}</option>
                ))}
              </select>
              <select
                value={taskPriority}
                onChange={(e) => setTaskPriority(e.target.value as StudentTask['priority'])}
                className="sm:col-span-2 min-h-[42px] px-2 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg"
              >
                <option value="high">High</option>
                <option value="medium">Med</option>
                <option value="low">Low</option>
              </select>
              <button
                type="submit"
                className="sm:col-span-2 min-h-[42px] rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center justify-center"
              >
                <Plus className="w-4 h-4" />
              </button>
            </form>

            <div className="divide-y divide-slate-100">
              {data.tasks.map((task) => (
                <div key={task.id} className="py-3 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => toggleTask(task.id)}
                    className="flex items-start gap-3 text-left min-w-0 flex-1"
                  >
                    {task.completed ? (
                      <CheckSquare className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                    ) : (
                      <Square className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <div
                        className={`text-sm font-medium ${
                          task.completed ? 'line-through text-slate-400' : 'text-slate-900'
                        }`}
                      >
                        {task.title}
                      </div>
                      <div className="text-xs text-slate-500">
                        {task.subject} · {task.dueTime} · {task.priority} priority
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteTask(task.id)}
                    className="p-2 text-slate-400 hover:text-red-600"
                    aria-label="Delete task"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Study Performance Report */}
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div>
              <h2 className="font-display font-bold text-base text-slate-900">
                Study Performance Report
              </h2>
              <p className="text-xs text-slate-500">Hours studied vs target hours per subject</p>
            </div>
            <GroupedBarChart
              data={data.subjects.map((s) => ({
                label: s.name.slice(0, 6),
                primary: s.hoursStudied,
                secondary: s.targetHours,
              }))}
              primaryLabel="Hours Studied"
              secondaryLabel="Target Hours"
              formatValue={(v) => `${v}h`}
              height={200}
            />
          </div>
        </div>
      )}

      {activeTab === 'timetable' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h2 className="font-display font-bold text-base text-slate-900">Weekly Study Timetable</h2>
          <form onSubmit={handleAddSlot} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <select
              value={slotDay}
              onChange={(e) => setSlotDay(e.target.value as TimetableSlot['day'])}
              className="sm:col-span-2 min-h-[42px] px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg"
            >
              {(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const).map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
            <input
              type="text"
              value={slotTime}
              onChange={(e) => setSlotTime(e.target.value)}
              placeholder="06:00 - 07:30 PM"
              className="sm:col-span-3 min-h-[42px] px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg font-mono-num"
            />
            <input
              type="text"
              value={slotSubject}
              onChange={(e) => setSlotSubject(e.target.value)}
              placeholder="Subject"
              className="sm:col-span-3 min-h-[42px] px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg"
            />
            <input
              type="text"
              value={slotTopic}
              onChange={(e) => setSlotTopic(e.target.value)}
              placeholder="Chapter / Topic..."
              className="sm:col-span-3 min-h-[42px] px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg"
            />
            <button
              type="submit"
              className="sm:col-span-1 min-h-[42px] rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
            >
              Add
            </button>
          </form>

          <div className="divide-y divide-slate-100">
            {data.timetable.map((slot) => (
              <div key={slot.id} className="py-3 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-12 py-1.5 text-center rounded-lg bg-blue-50 text-blue-700 text-xs font-bold">
                    {slot.day}
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-slate-900">
                      {slot.subject} · {slot.topic}
                    </div>
                    <div className="text-xs text-slate-500 font-mono-num flex items-center gap-1 mt-0.5">
                      <Clock className="w-3.5 h-3.5" />
                      <span>{slot.time}</span>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateData({ ...data, timetable: data.timetable.filter((s) => s.id !== slot.id) })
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

      {activeTab === 'tests' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={handleAddTest}
            className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-3"
          >
            <h2 className="font-display font-bold text-base text-slate-900">Schedule Exam / Test</h2>
            <input
              type="text"
              value={testTitle}
              onChange={(e) => setTestTitle(e.target.value)}
              placeholder="Test Title (e.g. Physics Unit 2)"
              className="w-full min-h-[42px] px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={testSubject}
                onChange={(e) => setTestSubject(e.target.value)}
                placeholder="Subject"
                className="min-h-[42px] px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg"
              />
              <input
                type="date"
                value={testDate}
                onChange={(e) => setTestDate(e.target.value)}
                className="min-h-[42px] px-2 text-sm bg-slate-50 border border-slate-200 rounded-lg font-mono-num"
              />
            </div>
            <input
              type="text"
              value={testSyllabus}
              onChange={(e) => setTestSyllabus(e.target.value)}
              placeholder="Syllabus topics"
              className="w-full min-h-[42px] px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg"
            />
            <input
              type="number"
              value={testMaxMarks}
              onChange={(e) => setTestMaxMarks(e.target.value)}
              placeholder="Max Marks"
              className="w-full min-h-[42px] px-3 text-sm bg-slate-50 border border-slate-200 rounded-lg font-mono-num"
            />
            <button
              type="submit"
              className="w-full min-h-[42px] rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold"
            >
              Add Test Reminder
            </button>
          </form>

          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            {data.tests.map((test) => {
              const daysLeft = Math.ceil(
                (new Date(test.date).getTime() - Date.now()) / (1000 * 60 * 60 * 24)
              );
              return (
                <div key={test.id} className="p-4 flex items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
                      {test.scoredMarks !== undefined ? (
                        <Calendar className="w-5 h-5 text-emerald-700" />
                      ) : (
                        <Bell className="w-5 h-5" />
                      )}
                    </div>
                    <div>
                      <div className="font-semibold text-sm text-slate-900">{test.title}</div>
                      <div className="text-xs text-slate-500">
                        {test.subject} · {test.syllabus} · {test.date}
                      </div>
                    </div>
                  </div>
                  <div className="text-right font-mono-num shrink-0">
                    {test.scoredMarks !== undefined ? (
                      <div className="text-sm font-bold text-emerald-700">
                        {test.scoredMarks}/{test.maxMarks}
                      </div>
                    ) : (
                      <div className="text-xs font-bold text-amber-700">
                        {daysLeft >= 0 ? `In ${daysLeft} days` : 'Completed'}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {activeTab === 'subjects' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {data.subjects.map((sub) => (
            <div key={sub.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <BookOpen className="w-5 h-5 text-blue-600" />
                  <h3 className="font-display font-bold text-base text-slate-900">{sub.name}</h3>
                </div>
                <span className="font-mono-num font-bold text-sm text-blue-700">{sub.progress}%</span>
              </div>
              <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-600 rounded-full transition-all"
                  style={{ width: `${sub.progress}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-xs text-slate-600">
                <span className="font-mono-num">
                  Studied: {sub.hoursStudied} / {sub.targetHours} hrs
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => updateSubjectProgress(sub.id, 5, 1)}
                    className="px-2.5 py-1.5 rounded bg-blue-50 text-blue-700 font-semibold hover:bg-blue-100"
                  >
                    +1 Hr &amp; +5%
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

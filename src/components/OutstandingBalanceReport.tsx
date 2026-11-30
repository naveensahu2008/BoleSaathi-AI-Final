import React, { useMemo, useState } from 'react';
import {
  Filter,
  Mic,
  Search,
  Users,
  IndianRupee,
  Volume2,
  X,
} from 'lucide-react';
import {
  Customer,
  Language,
  OutstandingComparisonOp,
  OutstandingFilterCriteria,
  ShopTransaction,
} from '../types';
import { formatINR } from '../utils/storage';
import {
  OutstandingFilterResult,
  buildOutstandingFilterLabels,
  buildOutstandingFilterSpeechAndSummary,
  filterCustomersByOutstanding,
  parseOutstandingFilterQuery,
} from '../utils/balanceFilter';
import { isSpeechSynthesisSupported, speakResponse } from '../utils/voiceNlp';

interface OutstandingResultsTableProps {
  result: OutstandingFilterResult;
  language: Language;
  onSelectCustomer?: (customerId: string) => void;
}

export const OutstandingResultsTable: React.FC<OutstandingResultsTableProps> = ({
  result,
  language,
  onSelectCustomer,
}) => {
  const summary = buildOutstandingFilterSpeechAndSummary(result, language);

  return (
    <div className="space-y-3">
      {/* Summary Counters */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-medium text-slate-500">
              {language === 'hi' ? 'मिले ग्राहक (Matching)' : 'Matching Customers'}
            </div>
            <div className="font-display font-bold text-lg font-mono-num text-slate-900">
              {result.matchingCount}
            </div>
          </div>
          <Users className="w-5 h-5 text-blue-600 shrink-0" />
        </div>

        <div className="bg-white border border-amber-200 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-medium text-slate-500">
              {language === 'hi' ? 'कुल बकाया राशि' : 'Total Outstanding'}
            </div>
            <div className="font-display font-bold text-lg font-mono-num text-amber-700">
              {formatINR(result.totalOutstanding)}
            </div>
          </div>
          <IndianRupee className="w-5 h-5 text-amber-600 shrink-0" />
        </div>
      </div>

      {/* Results Table or Clean Empty Match State */}
      {result.rows.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-5 text-center space-y-1">
          <div className="text-sm font-semibold text-slate-900">{summary.body}</div>
          <p className="text-xs text-slate-500">
            {language === 'hi'
              ? 'कोई डेटा बदला नहीं गया। कृपया दूसरी राशि या शर्त चुनकर देखें।'
              : 'Read-only search completed. Try adjusting the comparison operator or amount.'}
          </p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="px-3.5 py-2.5 whitespace-nowrap">
                    {language === 'hi' ? 'ग्राहक का नाम' : 'Customer Name'}
                  </th>
                  <th className="px-3.5 py-2.5 whitespace-nowrap">
                    {language === 'hi' ? 'मोबाइल नंबर' : 'Mobile Number'}
                  </th>
                  <th className="px-3.5 py-2.5 text-right whitespace-nowrap">
                    {language === 'hi' ? 'कुल खरीद' : 'Total Purchases'}
                  </th>
                  <th className="px-3.5 py-2.5 text-right whitespace-nowrap">
                    {language === 'hi' ? 'कुल भुगतान' : 'Total Payments'}
                  </th>
                  <th className="px-3.5 py-2.5 text-right whitespace-nowrap">
                    {language === 'hi' ? 'बकाया राशि' : 'Outstanding Balance'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {result.rows.map((row) => (
                  <tr
                    key={row.customerId}
                    onClick={() => onSelectCustomer?.(row.customerId)}
                    className={
                      onSelectCustomer
                        ? 'hover:bg-blue-50/60 cursor-pointer transition-colors'
                        : 'hover:bg-slate-50/60'
                    }
                  >
                    <td className="px-3.5 py-2.5 font-semibold text-slate-900">
                      <div>{row.customerName}</div>
                      <div className="text-[11px] font-mono-num text-slate-400 font-normal">
                        {row.customerId}
                      </div>
                    </td>
                    <td className="px-3.5 py-2.5 font-mono-num text-slate-700 whitespace-nowrap">
                      {row.phone ? `+91 ${row.phone}` : '—'}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono-num text-slate-800 whitespace-nowrap">
                      {formatINR(row.totalPurchases)}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono-num text-emerald-700 whitespace-nowrap">
                      {formatINR(row.totalPayments)}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono-num font-bold text-amber-700 whitespace-nowrap">
                      {formatINR(row.outstandingBalance)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

interface SmartOutstandingFilterPanelProps {
  customers: Customer[];
  transactions: ShopTransaction[];
  language: Language;
  onSelectCustomer?: (customerId: string) => void;
  onLaunchVoiceQuery: (command?: string) => void;
}

export const SmartOutstandingFilterPanel: React.FC<SmartOutstandingFilterPanelProps> = ({
  customers,
  transactions,
  language,
  onSelectCustomer,
  onLaunchVoiceQuery,
}) => {
  const [questionText, setQuestionText] = useState('');
  const [operator, setOperator] = useState<OutstandingComparisonOp>('>');
  const [thresholdStr, setThresholdStr] = useState('500');
  const [includeZero, setIncludeZero] = useState(false);
  const [activeCriteria, setActiveCriteria] = useState<OutstandingFilterCriteria | null>(null);
  const [queryNotice, setQueryNotice] = useState<string | null>(null);

  const ttsSupported = isSpeechSynthesisSupported();

  const activeResult = useMemo(() => {
    if (!activeCriteria) return null;
    return filterCustomersByOutstanding(customers, transactions, activeCriteria);
  }, [customers, transactions, activeCriteria]);

  const applyCriteriaAndSpeak = (criteria: OutstandingFilterCriteria, speak = true) => {
    setQueryNotice(null);
    setActiveCriteria(criteria);
    const computed = filterCustomersByOutstanding(customers, transactions, criteria);
    const summary = buildOutstandingFilterSpeechAndSummary(computed, language);
    if (speak && ttsSupported) {
      speakResponse(summary.spokenText, language);
    }
  };

  const handleQuestionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = questionText.trim();
    if (!clean) return;
    const parsedCriteria = parseOutstandingFilterQuery(clean);
    if (!parsedCriteria) {
      setQueryNotice(
        language === 'hi'
          ? 'कृपया तुलना व राशि स्पष्ट लिखें (जैसे: "500 se jyada udhaar kin customers ka baki hai?" या "500 rupaye se kam baki wale customers batao.")।'
          : 'Please enter a balance comparison question (e.g. "500 se jyada udhaar kin customers ka baki hai?" or "Customers above 500").'
      );
      return;
    }
    setOperator(parsedCriteria.operator);
    if (parsedCriteria.operator !== 'all_due') {
      setThresholdStr(String(parsedCriteria.amount));
    }
    applyCriteriaAndSpeak(parsedCriteria, true);
  };

  const handleManualFilterApply = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Math.max(0, Math.round(Number(thresholdStr) || 0));
    const criteria = buildOutstandingFilterLabels(operator, amt, includeZero);
    applyCriteriaAndSpeak(criteria, false);
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="font-display font-bold text-base text-slate-900 flex items-center gap-2">
            <Filter className="w-4 h-4 text-blue-600" />
            <span>
              {language === 'hi'
                ? 'स्मार्ट बकाया ग्राहक फ़िल्टर व रिपोर्ट'
                : 'Smart Customer Outstanding Balance Search'}
            </span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {language === 'hi'
              ? 'हिंदी, हिंग्लिश या इंग्लिश में सवाल पूछें — केवल आपके खाते के वास्तविक रिकॉर्ड से रीड-ओनली रिपोर्ट।'
              : 'Read-only search across your account records using >, >=, <, <=, or =.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const c = buildOutstandingFilterLabels('>', 500);
              setOperator('>');
              setThresholdStr('500');
              setQuestionText('500 se jyada udhaar kin customers ka baki hai?');
              applyCriteriaAndSpeak(c, true);
            }}
            className="min-h-[40px] px-3.5 py-2 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 text-xs font-bold whitespace-nowrap"
          >
            Customers with outstanding balance above ₹500
          </button>

          <button
            type="button"
            onClick={() => onLaunchVoiceQuery()}
            className="min-h-[40px] px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Mic className="w-3.5 h-3.5" />
            <span>{language === 'hi' ? 'बोलकर पूछें' : 'Ask by Voice'}</span>
          </button>
        </div>
      </div>

      {/* Typed Question Search */}
      <form onSubmit={handleQuestionSubmit} className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={questionText}
            onChange={(e) => setQuestionText(e.target.value)}
            placeholder={
              language === 'hi'
                ? 'पूछें: "500 se jyada udhaar kin customers ka baki hai?" या "Kis customer ka kitna baki hai?"'
                : 'Ask: "500 se jyada udhaar kin customers ka baki hai?" or "Total kitne customers par udhaar baki hai?"'
            }
            className="w-full min-h-[44px] pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>
        <button
          type="submit"
          className="min-h-[44px] px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold whitespace-nowrap"
        >
          {language === 'hi' ? 'बकाया खोजें' : 'Search Balance'}
        </button>
      </form>

      {/* Manual Operator + Amount Controls */}
      <form
        onSubmit={handleManualFilterApply}
        className="flex flex-wrap items-center gap-2 pt-1 text-xs"
      >
        <select
          value={operator}
          onChange={(e) => setOperator(e.target.value as OutstandingComparisonOp)}
          aria-label="Comparison operator"
          className="min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-300 text-slate-800 font-medium"
        >
          <option value=">">{language === 'hi' ? 'से ज्यादा (>)' : 'Greater than (>)'}</option>
          <option value=">=">{language === 'hi' ? 'या उससे ज्यादा (>=)' : 'Greater or equal (>=)'}</option>
          <option value="<">{language === 'hi' ? 'से कम (<)' : 'Less than (<)'}</option>
          <option value="<=">{language === 'hi' ? 'या उससे कम (<=)' : 'Less or equal (<=)'}</option>
          <option value="=">{language === 'hi' ? 'के बराबर (=)' : 'Equal to (=)'}</option>
          <option value="all_due">{language === 'hi' ? 'सभी बकाया (> ₹0)' : 'All pending (> ₹0)'}</option>
        </select>

        {operator !== 'all_due' && (
          <input
            type="number"
            min="0"
            value={thresholdStr}
            onChange={(e) => setThresholdStr(e.target.value)}
            aria-label="Filter amount"
            className="w-28 min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-300 font-mono-num text-slate-900"
          />
        )}

        {(operator === '<' || operator === '<=') && (
          <label className="inline-flex items-center gap-1.5 text-slate-600 cursor-pointer px-1">
            <input
              type="checkbox"
              checked={includeZero}
              onChange={(e) => setIncludeZero(e.target.checked)}
              className="rounded border-slate-300 text-blue-600"
            />
            <span>{language === 'hi' ? '₹0 खाते शामिल करें' : 'Include ₹0 settled'}</span>
          </label>
        )}

        <button
          type="submit"
          className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold"
        >
          {language === 'hi' ? 'फ़िल्टर लागू करें' : 'Apply Filter'}
        </button>

        {activeCriteria && (
          <button
            type="button"
            onClick={() => {
              setActiveCriteria(null);
              setQuestionText('');
              setQueryNotice(null);
            }}
            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium inline-flex items-center gap-1"
          >
            <X className="w-3.5 h-3.5" />
            <span>{language === 'hi' ? 'रीसेट' : 'Clear'}</span>
          </button>
        )}
      </form>

      {queryNotice && (
        <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
          {queryNotice}
        </div>
      )}

      {/* Results Banner + Table */}
      {activeResult && (
        <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-xs font-bold text-blue-800">
                {buildOutstandingFilterSpeechAndSummary(activeResult, language).title}
              </div>
              <div className="text-sm font-semibold text-slate-900 mt-0.5">
                {buildOutstandingFilterSpeechAndSummary(activeResult, language).body}
              </div>
            </div>
            {ttsSupported && (
              <button
                type="button"
                onClick={() =>
                  speakResponse(
                    buildOutstandingFilterSpeechAndSummary(activeResult, language).spokenText,
                    language
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg bg-white border border-blue-200 text-blue-700 text-xs font-semibold shrink-0"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>{language === 'hi' ? 'सुनें' : 'Speak'}</span>
              </button>
            )}
          </div>

          <OutstandingResultsTable
            result={activeResult}
            language={language}
            onSelectCustomer={onSelectCustomer}
          />
        </div>
      )}
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import {
  User as UserIcon,
  Phone,
  Mail,
  Briefcase,
  LogOut,
  X,
  Check,
  ShieldCheck,
  Download,
  Languages,
  ArrowLeftRight,
} from 'lucide-react';
import { Language, UserAccountProfile } from '../types';
import { PROFILES } from '../utils/i18n';
import { isValidIndianMobile, sanitizeIndianMobile } from '../services/firestoreData';
import { hasLegacyLocalTestData } from '../utils/storage';

interface ProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  language: Language;
  userProfile: UserAccountProfile;
  isAccountEmpty: boolean;
  onUpdateProfile: (patch: { fullName: string; phone: string }) => Promise<void>;
  onSwitchProfile: () => void;
  onLanguageChange: (lang: Language) => void;
  onImportLegacyData: () => Promise<void>;
  onLogout: () => Promise<void>;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({
  isOpen,
  onClose,
  language,
  userProfile,
  isAccountEmpty,
  onUpdateProfile,
  onSwitchProfile,
  onLanguageChange,
  onImportLegacyData,
  onLogout,
}) => {
  const [fullName, setFullName] = useState(userProfile.fullName);
  const [phone, setPhone] = useState(userProfile.phone);
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setFullName(userProfile.fullName);
      setPhone(userProfile.phone);
      setError(null);
      setSavedNotice(false);
    }
  }, [isOpen, userProfile]);

  if (!isOpen) return null;

  const activeRole = PROFILES.find((p) => p.id === userProfile.activeProfile);
  const legacyAvailable = isAccountEmpty && hasLegacyLocalTestData();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanName = fullName.trim();
    const cleanPhone = sanitizeIndianMobile(phone);

    if (cleanName.length < 2) {
      setError(
        language === 'hi'
          ? 'कृपया कम से कम 2 अक्षर का पूरा नाम दर्ज करें।'
          : 'Full name must be at least 2 characters.'
      );
      return;
    }
    if (cleanPhone.length > 0 && !isValidIndianMobile(cleanPhone)) {
      setError(
        language === 'hi'
          ? 'मोबाइल नंबर देने पर वह 6-9 से शुरू होने वाला 10 अंकों का होना चाहिए।'
          : 'If provided, mobile number must be 10 digits starting with 6-9.'
      );
      return;
    }

    setSaving(true);
    try {
      await onUpdateProfile({ fullName: cleanName, phone: cleanPhone });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={language === 'hi' ? 'प्रोफ़ाइल प्रबंधन' : 'Profile Management'}
    >
      <div className="bg-white w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl shadow-xl border border-slate-200 max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 font-display font-bold text-base">
              {(userProfile.fullName || 'U').charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <h2 className="font-display font-bold text-base text-slate-900 truncate">
                {language === 'hi' ? 'मेरा खाता और प्रोफ़ाइल' : 'Account & Profile Management'}
              </h2>
              <p className="text-xs text-slate-500 truncate">
                {language === 'hi'
                  ? 'व्यक्तिगत डेटा केवल आपके खाते में सुरक्षित है'
                  : 'Isolated cloud workspace bound strictly to your account'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5">
          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900">
              {error}
            </div>
          )}

          {savedNotice && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-600" />
              <span>
                {language === 'hi' ? 'प्रोफ़ाइल जानकारी सेव हो गई।' : 'Profile details updated successfully.'}
              </span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {language === 'hi' ? 'पूरा नाम (Full Name)' : 'Full Name'}
              </label>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full min-h-[44px] pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {language === 'hi' ? 'मोबाइल नंबर (Mobile Number)' : 'Mobile Number'}
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="9876543210"
                  className="w-full min-h-[44px] pl-9 pr-3 py-2 text-sm font-mono-num bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {language === 'hi' ? 'पंजीकृत ईमेल' : 'Registered Email'}
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  readOnly
                  value={
                    userProfile.email ||
                    (language === 'hi' ? 'मोबाइल नंबर से लॉगिन (ईमेल नहीं जुड़ा)' : 'Signed in via mobile number (no email linked)')
                  }
                  className="w-full min-h-[44px] pl-9 pr-3 py-2 text-sm bg-slate-100 border border-slate-200 rounded-xl text-slate-600"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold"
            >
              {saving
                ? language === 'hi'
                  ? 'सेव हो रहा है...'
                  : 'Saving...'
                : language === 'hi'
                  ? 'प्रोफ़ाइल अपडेट करें'
                  : 'Save Profile Changes'}
            </button>
          </form>

          {/* Role & Language Switch */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
                  <Briefcase className="w-3.5 h-3.5 text-blue-600" />
                  <span>{language === 'hi' ? 'चुना गया कार्य प्रोफ़ाइल' : 'Selected Work Profile'}</span>
                </div>
                <div className="text-sm font-bold text-slate-900 mt-0.5">
                  {activeRole
                    ? language === 'hi'
                      ? `${activeRole.titleHi} (${activeRole.titleEn})`
                      : `${activeRole.titleEn} (${activeRole.titleHi})`
                    : language === 'hi'
                      ? 'अभी नहीं चुना गया'
                      : 'Not Selected Yet'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSwitchProfile();
                }}
                className="px-3 py-2 min-h-[40px] rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>{language === 'hi' ? 'प्रोफ़ाइल बदलें' : 'Change Role'}</span>
              </button>
            </div>

            <div className="pt-2.5 border-t border-slate-200 flex items-center justify-between gap-3">
              <div className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                <Languages className="w-4 h-4 text-blue-600" />
                <span>{language === 'hi' ? 'ऐप व वॉइस भाषा' : 'App & Voice Language'}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onLanguageChange('hi')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                    language === 'hi'
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  हिंदी
                </button>
                <button
                  type="button"
                  onClick={() => onLanguageChange('en')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                    language === 'en'
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  English
                </button>
              </div>
            </div>
          </div>

          {/* Optional One-Time Migration of Pre-Auth Local Device Records */}
          {legacyAvailable && (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-2.5">
              <div className="text-xs font-bold text-amber-950">
                {language === 'hi'
                  ? 'पुराना लोकल डेटा इम्पोर्ट करें (वैकल्पिक)'
                  : 'Previous Local Device Records Found (Optional)'}
              </div>
              <p className="text-xs text-amber-900">
                {language === 'hi'
                  ? 'इस ब्राउज़र में पहले से सेव किया गया लोकल डेटा मौजूद है। आप इसे केवल अपने इस खाते में इम्पोर्ट कर सकते हैं।'
                  : 'Pre-existing local device records exist in this browser. Import them exclusively into your account if you want to migrate them.'}
              </p>
              <button
                type="button"
                disabled={importing}
                onClick={async () => {
                  setImporting(true);
                  try {
                    await onImportLegacyData();
                  } finally {
                    setImporting(false);
                  }
                }}
                className="min-h-[40px] px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>
                  {importing
                    ? language === 'hi'
                      ? 'इम्पोर्ट हो रहा है...'
                      : 'Importing...'
                    : language === 'hi'
                      ? 'मेरे खाते में इम्पोर्ट करें'
                      : 'Import Into My Account'}
                </span>
              </button>
            </div>
          )}

          {/* Account Isolation Note */}
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>
              {language === 'hi'
                ? 'आपके ग्राहक और लेन-देन किसी भी अन्य यूज़र को दिखाई नहीं देते।'
                : 'Database security rules isolate all records strictly to your user ID.'}
            </span>
          </div>
        </div>

        {/* Footer with Logout */}
        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={loggingOut}
            onClick={async () => {
              setLoggingOut(true);
              try {
                await onLogout();
              } finally {
                setLoggingOut(false);
              }
            }}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-sm font-bold inline-flex items-center gap-2"
          >
            <LogOut className="w-4 h-4" />
            <span>{language === 'hi' ? 'लॉगआउट (Logout)' : 'Logout'}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-sm font-semibold"
          >
            {language === 'hi' ? 'बंद करें' : 'Done'}
          </button>
        </div>
      </div>
    </div>
  );
};

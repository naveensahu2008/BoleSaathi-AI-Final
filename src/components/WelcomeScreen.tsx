import React from 'react';
import {
  Store,
  GraduationCap,
  ShoppingBag,
  Briefcase,
  Warehouse,
  Sun,
  Wrench,
  LayoutGrid,
  Mic,
  ArrowRight,
  ShieldCheck,
  Languages,
  LogOut,
  User as UserIcon,
} from 'lucide-react';
import { Language, ProfileId, UserAccountProfile } from '../types';
import { PROFILES } from '../utils/i18n';

interface WelcomeScreenProps {
  language: Language;
  userProfile: UserAccountProfile;
  onLanguageChange: (lang: Language) => void;
  onSelectProfile: (profile: ProfileId) => void;
  onOpenProfile: () => void;
  onLogout: () => void;
}

const PROFILE_ICONS: Record<ProfileId, React.ReactNode> = {
  shopkeeper: <Store className="w-6 h-6" />,
  student: <GraduationCap className="w-6 h-6" />,
  ecommerce: <ShoppingBag className="w-6 h-6" />,
  business: <Briefcase className="w-6 h-6" />,
  warehouse: <Warehouse className="w-6 h-6" />,
  solar: <Sun className="w-6 h-6" />,
  service: <Wrench className="w-6 h-6" />,
  other: <LayoutGrid className="w-6 h-6" />,
};

export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({
  language,
  userProfile,
  onLanguageChange,
  onSelectProfile,
  onOpenProfile,
  onLogout,
}) => {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Clean 3-zone top bar */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center">
              <Mic className="w-4 h-4" />
            </div>
            <span className="font-display font-bold text-lg tracking-tight text-slate-900">
              BoleSaathi AI
            </span>
          </div>

          <div className="hidden md:flex items-center gap-4 text-xs text-slate-600">
            <span className="font-semibold text-slate-900">
              {language === 'hi'
                ? `नमस्ते, ${userProfile.fullName}`
                : `Welcome, ${userProfile.fullName}`}
            </span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span className="whitespace-nowrap">
              {language === 'hi' ? 'सुरक्षित क्लाउड खाता' : 'Isolated Cloud Account'}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenProfile}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-semibold rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <UserIcon className="w-4 h-4 text-blue-600" />
              <span className="hidden sm:inline">{userProfile.fullName.split(' ')[0]}</span>
            </button>

            <button
              type="button"
              onClick={() => onLanguageChange(language === 'en' ? 'hi' : 'en')}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-semibold rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              aria-label="Switch language"
            >
              <Languages className="w-4 h-4 text-blue-600" />
              <span>{language === 'en' ? 'हिंदी' : 'EN'}</span>
            </button>

            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-semibold rounded-lg border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 whitespace-nowrap shrink-0"
              aria-label="Logout"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">{language === 'hi' ? 'लॉगआउट' : 'Logout'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Role Selection Question + 8 Cards */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <div className="max-w-3xl mb-8 sm:mb-10">
          <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 mb-3">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>
              {language === 'hi'
                ? `${userProfile.fullName} जी, आपका व्यक्तिगत खाता तैयार है`
                : `Personal account ready for ${userProfile.fullName}`}
            </span>
          </div>

          <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-slate-900 leading-tight [text-wrap:balance]">
            आप BoleSaathi AI का उपयोग किस काम के लिए करना चाहते हैं?
          </h1>
          <p className="mt-2 text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl">
            {language === 'hi'
              ? 'अपना कार्य प्रोफ़ाइल चुनें। यह आपके खाते में सेव हो जाएगा और लॉगिन के बाद आपका व्यक्तिगत डैशबोर्ड खुलेगा।'
              : 'Choose your work profile to save it to your account and open your personal dashboard.'}
          </p>
        </div>

        {/* 8 Selectable Profile Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {PROFILES.map((profile, idx) => {
            const isPrimary = profile.id === 'shopkeeper';
            return (
              <button
                key={profile.id}
                type="button"
                onClick={() => onSelectProfile(profile.id)}
                className={`group text-left rounded-xl p-5 transition-all duration-150 flex flex-col justify-between min-h-[172px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 ${
                  isPrimary
                    ? 'bg-blue-600 text-white border border-blue-700 shadow-sm hover:bg-blue-700'
                    : 'bg-white text-slate-900 border border-slate-200 hover:border-blue-300 hover:shadow-sm'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-4">
                    <div
                      className={`w-11 h-11 rounded-lg flex items-center justify-center shrink-0 ${
                        isPrimary
                          ? 'bg-white/15 text-white'
                          : profile.accentColor === 'emerald'
                            ? 'bg-emerald-50 text-emerald-700'
                            : profile.accentColor === 'amber'
                              ? 'bg-amber-50 text-amber-700'
                              : 'bg-blue-50 text-blue-700'
                      }`}
                    >
                      {PROFILE_ICONS[profile.id]}
                    </div>
                    <span
                      className={`text-xs font-mono-num ${
                        isPrimary ? 'text-blue-100' : 'text-slate-400'
                      }`}
                    >
                      0{idx + 1}
                    </span>
                  </div>

                  <h2
                    className={`font-display text-lg font-bold leading-snug ${
                      isPrimary ? 'text-white' : 'text-slate-900'
                    }`}
                  >
                    {language === 'hi' ? profile.titleHi : profile.titleEn}
                  </h2>
                  <p
                    className={`text-xs font-medium mt-0.5 ${
                      isPrimary ? 'text-blue-100' : 'text-slate-500'
                    }`}
                  >
                    {language === 'hi' ? profile.titleEn : profile.titleHi}
                  </p>
                  <p
                    className={`mt-2.5 text-sm leading-relaxed ${
                      isPrimary ? 'text-blue-50' : 'text-slate-600'
                    }`}
                  >
                    {language === 'hi' ? profile.subtitleHi : profile.subtitleEn}
                  </p>
                </div>

                <div
                  className={`mt-4 pt-3 border-t flex items-center justify-between text-xs font-semibold ${
                    isPrimary
                      ? 'border-white/20 text-white'
                      : 'border-slate-100 text-blue-700 group-hover:text-blue-800'
                  }`}
                >
                  <span>
                    {isPrimary
                      ? language === 'hi'
                        ? 'वॉइस खता खोलें'
                        : 'Open Voice Khata'
                      : language === 'hi'
                        ? 'डैशबोर्ड खोलें'
                        : 'Open Workspace'}
                  </span>
                  <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                </div>
              </button>
            );
          })}
        </div>

        {/* Concise value strip */}
        <div className="mt-10 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900">
              {language === 'hi'
                ? 'बोलकर हिसाब लिखें — "रमेश ने 500 रुपये का सामान उधार लिया"'
                : 'Voice-First Accounting — "Ramesh ne 500 rupaye ka samaan udhaar liya"'}
            </h3>
            <p className="text-sm text-slate-600 mt-1">
              {language === 'hi'
                ? 'आपका सारा ग्राहक डेटा, उधार खाता, इन्वेंटरी और सूचनाएं केवल आपके निजी खाते में सुरक्षित सेव रहती हैं।'
                : 'All customers, Udhaar ledger, inventory, and balance search results stay strictly isolated in your personal cloud account.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSelectProfile('shopkeeper')}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <Mic className="w-4 h-4" />
            <span>
              {language === 'hi' ? 'दुकानदार डैशबोर्ड खोलें' : 'Open Shopkeeper Workspace'}
            </span>
          </button>
        </div>
      </main>
    </div>
  );
};

import React from 'react';
import {
  Mic,
  ArrowLeftRight,
  Languages,
  Volume2,
  VolumeX,
  Settings,
  User as UserIcon,
  LogOut,
} from 'lucide-react';
import { Language, ProfileId, UserAccountProfile } from '../types';
import { PROFILES, UI_COPY } from '../utils/i18n';

export interface NavTab {
  id: string;
  labelEn: string;
  labelHi: string;
  icon: React.ReactNode;
}

interface AppShellProps {
  profileId: ProfileId;
  userProfile: UserAccountProfile;
  language: Language;
  voiceOutputEnabled: boolean;
  tabs: NavTab[];
  activeTab: string;
  onTabChange: (tabId: string) => void;
  onLanguageChange: (lang: Language) => void;
  onToggleVoiceOutput: () => void;
  onSwitchProfile: () => void;
  onOpenVoiceAssistant: () => void;
  onOpenLiveTranslator?: () => void;
  onOpenSettings: () => void;
  onOpenProfile: () => void;
  onLogout: () => void;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  profileId,
  userProfile,
  language,
  voiceOutputEnabled,
  tabs,
  activeTab,
  onTabChange,
  onLanguageChange,
  onToggleVoiceOutput,
  onSwitchProfile,
  onOpenVoiceAssistant,
  onOpenLiveTranslator,
  onOpenSettings,
  onOpenProfile,
  onLogout,
  children,
}) => {
  const profile = PROFILES.find((p) => p.id === profileId) || PROFILES[0];
  const copy = UI_COPY[language];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-30">
        <div className="h-16 px-5 border-b border-slate-200 flex items-center justify-between">
          <button
            type="button"
            onClick={onSwitchProfile}
            className="flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-lg"
          >
            <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0">
              <Mic className="w-4 h-4" />
            </div>
            <span className="font-display font-bold text-base tracking-tight text-slate-900 whitespace-nowrap">
              BoleSaathi AI
            </span>
          </button>
        </div>

        {/* Active Profile Summary */}
        <div className="px-4 py-4 border-b border-slate-100">
          <button
            type="button"
            onClick={onOpenProfile}
            className="w-full text-left flex items-center gap-2.5 p-2 -mx-2 rounded-lg hover:bg-slate-50 transition-colors"
          >
            <div className="w-8 h-8 rounded-lg bg-slate-900 text-white text-xs font-bold flex items-center justify-center shrink-0">
              {(userProfile.fullName || 'U').charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-900 truncate">
                {userProfile.fullName}
              </div>
              <div className="text-[11px] text-slate-500 truncate">
                {userProfile.phone ? `+91 ${userProfile.phone}` : userProfile.email || 'Account'}
              </div>
            </div>
          </button>

          <div className="mt-2.5 text-xs text-slate-500 font-medium">
            {language === 'hi' ? 'सक्रिय प्रोफ़ाइल' : 'Active Workspace'}
          </div>
          <div className="mt-0.5 font-display font-bold text-base text-slate-900">
            {language === 'hi' ? profile.titleHi : profile.titleEn}
          </div>
          <button
            type="button"
            onClick={onSwitchProfile}
            className="mt-2.5 w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            <span>{copy.switchProfile}</span>
          </button>
        </div>

        {/* Desktop Nav Tabs */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Workspace navigation">
          {tabs.map((tab) => {
            const active = tab.id === activeTab;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 min-h-[44px] rounded-lg text-sm font-medium transition-colors text-left ${
                  active
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="shrink-0">{tab.icon}</span>
                <span className="truncate">{language === 'hi' ? tab.labelHi : tab.labelEn}</span>
              </button>
            );
          })}
        </nav>

        {/* Sidebar Bottom Controls */}
        <div className="p-4 border-t border-slate-200 space-y-2.5">
          <button
            type="button"
            onClick={onOpenVoiceAssistant}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[48px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-sm transition-colors whitespace-nowrap"
          >
            <Mic className="w-4 h-4" />
            <span>बोलकर बताएं</span>
          </button>

          {onOpenLiveTranslator && (
            <button
              type="button"
              onClick={onOpenLiveTranslator}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-800 text-xs font-bold transition-colors whitespace-nowrap"
            >
              <Languages className="w-4 h-4 text-blue-600" />
              <span>{language === 'hi' ? 'लाइव वॉइस अनुवादक' : 'Live Voice Translator'}</span>
            </button>
          )}

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onLanguageChange(language === 'en' ? 'hi' : 'en')}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
            >
              <Languages className="w-3.5 h-3.5 text-blue-600" />
              <span>{language === 'en' ? 'हिंदी' : 'English'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleVoiceOutput}
              title={voiceOutputEnabled ? 'Mute voice output' : 'Enable voice output'}
              aria-label={voiceOutputEnabled ? 'Mute voice output' : 'Enable voice output'}
              className="inline-flex items-center justify-center px-2.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
            >
              {voiceOutputEnabled ? (
                <Volume2 className="w-4 h-4 text-emerald-600" />
              ) : (
                <VolumeX className="w-4 h-4 text-slate-400" />
              )}
            </button>

            <button
              type="button"
              onClick={onOpenSettings}
              title={language === 'hi' ? 'सेटिंग्स' : 'Settings'}
              aria-label={language === 'hi' ? 'सेटिंग्स' : 'Settings'}
              className="inline-flex items-center justify-center px-2.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
            >
              <Settings className="w-4 h-4 text-slate-700" />
            </button>

            <button
              type="button"
              onClick={onOpenProfile}
              title={language === 'hi' ? 'मेरा खाता' : 'Account & Profile'}
              aria-label={language === 'hi' ? 'मेरा खाता' : 'Account & Profile'}
              className="inline-flex items-center justify-center px-2.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
            >
              <UserIcon className="w-4 h-4 text-slate-700" />
            </button>

            <button
              type="button"
              onClick={onLogout}
              title={language === 'hi' ? 'लॉगआउट' : 'Logout'}
              aria-label={language === 'hi' ? 'लॉगआउट' : 'Logout'}
              className="inline-flex items-center justify-center px-2.5 py-2 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-lg transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-screen">
        {/* Compact Sticky Mobile/Tablet Header (<= 56px) & Desktop Context Header */}
        <header className="sticky top-0 z-30 h-14 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onSwitchProfile}
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg bg-blue-600 text-white shrink-0"
              aria-label={copy.switchProfile}
            >
              <Mic className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 truncate">
                <span className="truncate">{language === 'hi' ? profile.titleHi : profile.titleEn}</span>
                <span aria-hidden="true" className="text-slate-300 hidden sm:inline">/</span>
                <span className="text-slate-500 font-normal hidden sm:inline truncate">
                  {tabs.find((t) => t.id === activeTab)?.[language === 'hi' ? 'labelHi' : 'labelEn']}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onLanguageChange(language === 'en' ? 'hi' : 'en')}
              className="lg:hidden inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg whitespace-nowrap"
            >
              <Languages className="w-3.5 h-3.5 text-blue-600" />
              <span>{language === 'en' ? 'हिं' : 'EN'}</span>
            </button>

            <button
              type="button"
              onClick={onOpenProfile}
              aria-label={language === 'hi' ? 'प्रोफ़ाइल' : 'Profile'}
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
            >
              <UserIcon className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onOpenSettings}
              aria-label={language === 'hi' ? 'सेटिंग्स' : 'Settings'}
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
            >
              <Settings className="w-4 h-4" />
            </button>

            {onOpenLiveTranslator && (
              <button
                type="button"
                onClick={onOpenLiveTranslator}
                title={language === 'hi' ? 'लाइव अनुवादक' : 'Live Two-Way Translator'}
                aria-label={language === 'hi' ? 'लाइव अनुवादक' : 'Live Two-Way Translator'}
                className="inline-flex items-center gap-1.5 px-2.5 py-2 min-h-[40px] rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-800 text-xs font-bold transition-colors whitespace-nowrap shrink-0"
              >
                <Languages className="w-4 h-4 text-blue-600" />
                <span className="hidden sm:inline">
                  {language === 'hi' ? 'अनुवादक' : 'Translator'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenVoiceAssistant}
              className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0"
            >
              <Mic className="w-4 h-4" />
              <span>बोलकर बताएं</span>
            </button>
          </div>
        </header>

        {/* Scrollable Workspace Content */}
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 pb-24 lg:pb-8">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Tab Navigation + Center Voice Mic */}
      <nav
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur border-t border-slate-200 h-16 px-2 flex items-center justify-around"
        aria-label="Mobile navigation"
      >
        {tabs.slice(0, 4).map((tab) => {
          const active = tab.id === activeTab;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              className={`flex flex-col items-center justify-center min-w-[56px] min-h-[44px] px-1.5 py-1 rounded-lg transition-colors ${
                active ? 'text-blue-600' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <span>{tab.icon}</span>
              <span className="text-[10px] font-medium mt-0.5 truncate max-w-[68px]">
                {language === 'hi' ? tab.labelHi : tab.labelEn}
              </span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={onOpenVoiceAssistant}
          aria-label="बोलकर बताएं"
          className="flex flex-col items-center justify-center min-w-[64px] min-h-[48px] px-2.5 py-1 rounded-xl bg-emerald-600 text-white shadow-sm active:scale-95 transition-transform"
        >
          <Mic className="w-5 h-5" />
          <span className="text-[10px] font-bold mt-0.5 whitespace-nowrap">
            बोलकर बताएं
          </span>
        </button>
      </nav>
    </div>
  );
};

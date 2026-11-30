import React, { useState } from 'react';
import {
  Check,
  Languages,
  ShieldCheck,
  Store,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  Language,
  NotificationChannel,
  ShopNotificationSettings,
  VoiceReplyLanguage,
  VoiceReplyMode,
} from '../types';
import {
  VOICE_REPLY_LANGUAGE_OPTIONS,
  getVoiceReplyLangMeta,
} from '../utils/multilingualReply';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  language: Language;
  onLanguageChange: (lang: Language) => void;
  voiceOutputEnabled: boolean;
  onToggleVoiceOutput: () => void;
  voiceReplyLanguage?: VoiceReplyLanguage;
  onChangeVoiceReplyLanguage?: (lang: VoiceReplyLanguage) => void;
  voiceReplyMode?: VoiceReplyMode;
  onChangeVoiceReplyMode?: (mode: VoiceReplyMode) => void;
  notificationSettings?: ShopNotificationSettings;
  onUpdateNotificationSettings?: (next: ShopNotificationSettings) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  language,
  onLanguageChange,
  voiceOutputEnabled,
  onToggleVoiceOutput,
  voiceReplyLanguage = 'auto',
  onChangeVoiceReplyLanguage,
  voiceReplyMode = voiceOutputEnabled ? 'text_and_voice' : 'text_only',
  onChangeVoiceReplyMode,
  notificationSettings,
  onUpdateNotificationSettings,
}) => {
  const [shopName, setShopName] = useState(
    notificationSettings?.shopName || 'BoleSaathi Kirana Store'
  );
  const [savedNotice, setSavedNotice] = useState(false);

  if (!isOpen) return null;
  const selectedReplyMeta = getVoiceReplyLangMeta(voiceReplyLanguage);

  const handleSaveShopName = (e: React.FormEvent) => {
    e.preventDefault();
    if (!notificationSettings || !onUpdateNotificationSettings) return;
    const clean = shopName.trim();
    if (!clean) return;
    onUpdateNotificationSettings({
      ...notificationSettings,
      shopName: clean,
    });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={language === 'hi' ? 'सेटिंग्स' : 'Settings'}
    >
      <div className="bg-white w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl shadow-xl border border-slate-200 max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
              <Languages className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display font-bold text-base text-slate-900 truncate">
                {language === 'hi' ? 'ऐप और भाषा सेटिंग्स' : 'App & Language Settings'}
              </h2>
              <p className="text-xs text-slate-500 truncate">
                {language === 'hi'
                  ? 'यह भाषा पूरे ऐप, वॉइस और मैसेज पर लागू होगी'
                  : 'Persisted preference across Voice AI, ledger, TTS & notifications'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-800 shrink-0"
            aria-label={language === 'hi' ? 'बंद करें' : 'Close settings'}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5">
          {/* Persistent Language Preference */}
          <div className="space-y-2.5">
            <div className="text-sm font-bold text-slate-900">
              {language === 'hi' ? 'पसंदीदा भाषा (स्थायी)' : 'Language Preference (Persistent)'}
            </div>
            <p className="text-xs text-slate-600">
              {language === 'hi'
                ? 'चुनी गई भाषा वॉइस असिस्टेंट, ग्राहक खाता विवरण, पुष्टि प्रश्न, डैशबोर्ड लेबल, टेक्स्ट-टू-स्पीच और WhatsApp/SMS ड्राफ्ट को नियंत्रित करती है।'
                : 'Controls all Voice AI replies, customer balance statements, confirmation prompts, dashboard labels, Text-to-Speech, and WhatsApp/SMS drafts.'}
            </p>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={() => onLanguageChange('hi')}
                className={`min-h-[56px] p-3.5 rounded-xl border-2 text-left transition-colors ${
                  language === 'hi'
                    ? 'border-blue-600 bg-blue-50 text-slate-900'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display font-bold text-sm">हिंदी (Hindi)</span>
                  {language === 'hi' && <Check className="w-4 h-4 text-blue-700 shrink-0" />}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  प्राकृतिक हिंदी बोल व टेक्स्ट
                </div>
              </button>

              <button
                type="button"
                onClick={() => onLanguageChange('en')}
                className={`min-h-[56px] p-3.5 rounded-xl border-2 text-left transition-colors ${
                  language === 'en'
                    ? 'border-blue-600 bg-blue-50 text-slate-900'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display font-bold text-sm">English</span>
                  {language === 'en' && <Check className="w-4 h-4 text-blue-700 shrink-0" />}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Consistent English output
                </div>
              </button>
            </div>
          </div>

          {/* Voice Assistant Multilingual Reply Language & Output Mode (Persisted) */}
          {onChangeVoiceReplyLanguage && (
            <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-200 space-y-3">
              <div>
                <div className="text-sm font-bold text-slate-900">
                  {language === 'hi'
                    ? 'वॉइस असिस्टेंट उत्तर भाषा (Multilingual AI Reply)'
                    : 'Voice Assistant Reply Language'}
                </div>
                <p className="text-xs text-slate-600 mt-0.5">
                  {language === 'hi'
                    ? 'Auto Detect चुनने पर आप हिंदी, Hinglish, English या क्षेत्रीय भाषा में बोलेंगे तो AI उसी स्क्रिप्ट और भाषा में जवाब देगा।'
                    : 'Choose Auto Detect or lock replies to Hindi (Devanagari), Hinglish (Roman script), English, or Indian regional languages. Saved to your account.'}
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {language === 'hi' ? 'पसंदीदा उत्तर भाषा चुनें' : 'Preferred Reply Language'}
                </label>
                <select
                  value={voiceReplyLanguage}
                  onChange={(e) => onChangeVoiceReplyLanguage(e.target.value as VoiceReplyLanguage)}
                  className="w-full min-h-[44px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  {VOICE_REPLY_LANGUAGE_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                {selectedReplyMeta.supportNote && (
                  <p className="text-[11px] text-amber-800 mt-1.5">
                    {selectedReplyMeta.supportNote}
                  </p>
                )}
              </div>

              {onChangeVoiceReplyMode && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    {language === 'hi' ? 'उत्तर देने का तरीका (Reply Mode)' : 'Reply Output Mode'}
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        {
                          id: 'text_and_voice' as VoiceReplyMode,
                          en: 'Text + Voice',
                          hi: 'टेक्स्ट + आवाज़',
                        },
                        {
                          id: 'text_only' as VoiceReplyMode,
                          en: 'Text Only',
                          hi: 'सिर्फ टेक्स्ट',
                        },
                        {
                          id: 'voice_only' as VoiceReplyMode,
                          en: 'Voice Only',
                          hi: 'सिर्फ आवाज़',
                        },
                      ]
                    ).map((modeOpt) => (
                      <button
                        key={modeOpt.id}
                        type="button"
                        onClick={() => onChangeVoiceReplyMode(modeOpt.id)}
                        className={`min-h-[40px] px-2.5 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                          voiceReplyMode === modeOpt.id
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {language === 'hi' ? modeOpt.hi : modeOpt.en}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Voice Output Setting */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                {voiceOutputEnabled ? (
                  <Volume2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <VolumeX className="w-4 h-4 text-slate-400 shrink-0" />
                )}
                <span>
                  {language === 'hi'
                    ? 'टेक्स्ट-टू-स्पीच (आवाज़ में जवाब)'
                    : 'Spoken Voice Replies (TTS)'}
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-0.5">
                {language === 'hi'
                  ? 'जवाब, खाता विवरण और पुष्टि प्रश्न अपने आप बोलकर सुनाएं'
                  : 'Automatically speak assistant answers, statements, and confirmation prompts'}
              </p>
            </div>
            <button
              type="button"
              onClick={onToggleVoiceOutput}
              className={`px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                voiceOutputEnabled
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  : 'bg-slate-200 hover:bg-slate-300 text-slate-800'
              }`}
            >
              {voiceOutputEnabled
                ? language === 'hi'
                  ? 'चालू (On)'
                  : 'Enabled'
                : language === 'hi'
                  ? 'बंद (Off)'
                  : 'Muted'}
            </button>
          </div>

          {/* Strict Confirmation Safety Info */}
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-2.5 text-xs text-emerald-950">
            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold">
                {language === 'hi'
                  ? 'कड़ी वॉइस पुष्टि सुरक्षा सक्रिय है'
                  : 'Strict Voice Confirmation Safety Active'}
              </div>
              <p className="mt-0.5 text-emerald-900">
                {language === 'hi'
                  ? 'कोई भी उधार, भुगतान, ग्राहक जोड़ना या खर्च बिना आपके स्पष्ट "हाँ" या पुष्टि बटन के सेव नहीं होगा।'
                  : 'No customer creation, Udhaar, payment, or expense is saved until you clearly say "Yes" / "Haan" or tap Confirm & Save.'}
              </p>
            </div>
          </div>

          {/* Shop Name & Default Alert Channel (when Shopkeeper settings available) */}
          {notificationSettings && onUpdateNotificationSettings && (
            <div className="space-y-3 pt-2 border-t border-slate-200">
              <form onSubmit={handleSaveShopName} className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                  <Store className="w-3.5 h-3.5 text-blue-600" />
                  <span>
                    {language === 'hi'
                      ? 'रसीद और संदेश पर दुकान का नाम'
                      : 'Shop Name on Receipts & Messages'}
                  </span>
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={shopName}
                    onChange={(e) => setShopName(e.target.value)}
                    className="flex-1 min-h-[42px] px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  <button
                    type="submit"
                    className="min-h-[42px] px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold whitespace-nowrap"
                  >
                    {savedNotice
                      ? language === 'hi'
                        ? 'सेव हो गया'
                        : 'Saved'
                      : language === 'hi'
                        ? 'सेव करें'
                        : 'Save'}
                  </button>
                </div>
              </form>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {language === 'hi'
                    ? 'डिफ़ॉल्ट सूचना माध्यम'
                    : 'Default Customer Notification Channel'}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['whatsapp', 'sms', 'both'] as NotificationChannel[]).map((ch) => (
                    <button
                      key={ch}
                      type="button"
                      onClick={() =>
                        onUpdateNotificationSettings({
                          ...notificationSettings,
                          defaultChannel: ch,
                        })
                      }
                      className={`min-h-[40px] px-3 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                        notificationSettings.defaultChannel === ch
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {ch === 'whatsapp'
                        ? 'WhatsApp'
                        : ch === 'sms'
                          ? 'SMS'
                          : language === 'hi'
                            ? 'दोनों (Both)'
                            : 'Both'}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold"
          >
            {language === 'hi' ? 'हो गया' : 'Done'}
          </button>
        </div>
      </div>
    </div>
  );
};

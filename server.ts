import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const NODE_ENV = process.env.NODE_ENV || 'development';

const VALID_TRANSLATOR_LANGS = new Set([
  'hi',
  'en',
  'gu',
  'pa',
  'mr',
  'bn',
  'ta',
  'te',
  'kn',
  'ml',
]);

const VALID_VOICE_REPLY_LANGS = new Set([
  'hi',
  'hinglish',
  'en',
  'gu',
  'pa',
  'mr',
  'bn',
  'ta',
  'te',
  'raj',
]);

function getGeminiTranslatorClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

interface TranslateRequestBody {
  text?: string;
  sourceLang?: string;
  targetLang?: string;
  productsContext?: Array<{
    name?: string;
    unit?: string;
    sellingPrice?: number;
    stock?: number;
  }>;
}

interface SendNotificationBody {
  transactionId?: string;
  channel?: 'whatsapp' | 'sms';
  to?: string;
  message?: string;
  customerName?: string;
  eventType?: 'purchase_credit' | 'payment_receipt';
}

interface DispatchedRecord {
  provider: string;
  providerMessageId: string;
  sentAt: string;
}

// Server-side idempotency store keyed by `${transactionId}:${channel}`
// Prevents duplicate gateway sends for the same transaction & channel.
const dispatchedTransactions = new Map<string, DispatchedRecord>();

function normalizeIndianPhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10 && /^[6-9]\d{9}$/.test(digits)) {
    return digits;
  }
  if (digits.length === 12 && digits.startsWith('91') && /^[6-9]\d{9}$/.test(digits.slice(2))) {
    return digits.slice(2);
  }
  return null;
}

function isSafeHttpsGatewayUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '0.0.0.0' ||
      host.endsWith('.local') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function getGatewayConfigStatus() {
  const whatsappToken = (process.env.WHATSAPP_CLOUD_ACCESS_TOKEN || '').trim();
  const whatsappPhoneId = (process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
  const whatsappConfigured = Boolean(whatsappToken && whatsappPhoneId);

  const twilioSid = (process.env.TWILIO_ACCOUNT_SID || '').trim();
  const twilioToken = (process.env.TWILIO_AUTH_TOKEN || '').trim();
  const twilioFrom = (process.env.TWILIO_FROM_NUMBER || '').trim();
  const twilioConfigured = Boolean(twilioSid && twilioToken && twilioFrom);

  const customSmsUrl = (process.env.SMS_GATEWAY_URL || '').trim();
  const customSmsConfigured = Boolean(customSmsUrl && isSafeHttpsGatewayUrl(customSmsUrl));

  return {
    whatsappConfigured,
    smsConfigured: twilioConfigured || customSmsConfigured,
    smsProvider: twilioConfigured
      ? 'twilio'
      : customSmsConfigured
        ? 'custom_https_gateway'
        : 'none',
  };
}

async function sendViaWhatsAppCloudApi(phone10: string, message: string) {
  const token = (process.env.WHATSAPP_CLOUD_ACCESS_TOKEN || '').trim();
  const phoneNumberId = (process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();

  if (!token || !phoneNumberId) {
    return {
      ok: false as const,
      notConfigured: true as const,
      error: 'WhatsApp Business Cloud API credentials are not configured on the server.',
    };
  }

  const endpoint = `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`;
  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: `91${phone10}`,
      type: 'text',
      text: {
        preview_url: false,
        body: message,
      },
    }),
  });

  const data = (await resp.json().catch(() => ({}))) as {
    messages?: Array<{ id?: string }>;
    error?: { message?: string };
  };

  if (!resp.ok || !data.messages?.[0]?.id) {
    return {
      ok: false as const,
      notConfigured: false as const,
      error: data.error?.message || `WhatsApp Cloud API returned HTTP ${resp.status}`,
    };
  }

  return {
    ok: true as const,
    provider: 'Meta WhatsApp Business Cloud API',
    providerMessageId: data.messages[0].id,
  };
}

async function sendViaSmsGateway(phone10: string, message: string) {
  const twilioSid = (process.env.TWILIO_ACCOUNT_SID || '').trim();
  const twilioToken = (process.env.TWILIO_AUTH_TOKEN || '').trim();
  const twilioFrom = (process.env.TWILIO_FROM_NUMBER || '').trim();

  if (twilioSid && twilioToken && twilioFrom) {
    const endpoint = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(twilioSid)}/Messages.json`;
    const auth = Buffer.from(`${twilioSid}:${twilioToken}`).toString('base64');
    const form = new URLSearchParams({
      To: `+91${phone10}`,
      From: twilioFrom,
      Body: message,
    });

    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
    });

    const data = (await resp.json().catch(() => ({}))) as {
      sid?: string;
      message?: string;
    };

    if (!resp.ok || !data.sid) {
      return {
        ok: false as const,
        notConfigured: false as const,
        error: data.message || `Twilio SMS API returned HTTP ${resp.status}`,
      };
    }

    return {
      ok: true as const,
      provider: 'Twilio SMS Gateway',
      providerMessageId: data.sid,
    };
  }

  const customUrl = (process.env.SMS_GATEWAY_URL || '').trim();
  const customKey = (process.env.SMS_GATEWAY_API_KEY || '').trim();
  if (customUrl) {
    if (!isSafeHttpsGatewayUrl(customUrl)) {
      return {
        ok: false as const,
        notConfigured: false as const,
        error: 'Configured SMS_GATEWAY_URL failed HTTPS security validation.',
      };
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (customKey) {
      headers.Authorization = `Bearer ${customKey}`;
    }

    const resp = await fetch(customUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        to: `+91${phone10}`,
        message,
      }),
    });

    const data = (await resp.json().catch(() => ({}))) as {
      id?: string;
      messageId?: string;
      error?: string;
    };

    if (!resp.ok) {
      return {
        ok: false as const,
        notConfigured: false as const,
        error: data.error || `SMS Gateway returned HTTP ${resp.status}`,
      };
    }

    return {
      ok: true as const,
      provider: 'HTTPS SMS Gateway',
      providerMessageId: data.messageId || data.id || `sms-${Date.now()}`,
    };
  }

  return {
    ok: false as const,
    notConfigured: true as const,
    error: 'No SMS gateway credentials are configured on the server.',
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/notifications/status', (_req: Request, res: Response) => {
    res.json(getGatewayConfigStatus());
  });

  app.post('/api/notifications/send', async (req: Request, res: Response) => {
    const body = (req.body || {}) as SendNotificationBody;
    const channel = body.channel;
    const transactionId = typeof body.transactionId === 'string' ? body.transactionId.trim() : '';
    const message = typeof body.message === 'string' ? body.message.trim() : '';
    const phone10 = typeof body.to === 'string' ? normalizeIndianPhone(body.to) : null;

    if (channel !== 'whatsapp' && channel !== 'sms') {
      res.status(400).json({
        acceptedByGateway: false,
        status: 'failed',
        error: 'Invalid notification channel. Must be whatsapp or sms.',
      });
      return;
    }

    if (!transactionId || transactionId.length > 100) {
      res.status(400).json({
        acceptedByGateway: false,
        status: 'failed',
        error: 'Valid transactionId is required for deduplication.',
      });
      return;
    }

    if (!phone10) {
      res.status(400).json({
        acceptedByGateway: false,
        status: 'failed',
        error: 'Customer 10-digit Indian mobile number is missing or invalid.',
      });
      return;
    }

    if (!message || message.length > 2000) {
      res.status(400).json({
        acceptedByGateway: false,
        status: 'failed',
        error: 'Notification message must be between 1 and 2000 characters.',
      });
      return;
    }

    const dedupKey = `${transactionId}:${channel}`;
    const existing = dispatchedTransactions.get(dedupKey);
    if (existing) {
      res.json({
        acceptedByGateway: true,
        duplicate: true,
        status: 'sent_via_api',
        provider: existing.provider,
        providerMessageId: existing.providerMessageId,
        sentAt: existing.sentAt,
        honestStatusMessage: `Already accepted by ${existing.provider} (Ref: ${existing.providerMessageId}). Duplicate send prevented.`,
      });
      return;
    }

    try {
      const result =
        channel === 'whatsapp'
          ? await sendViaWhatsAppCloudApi(phone10, message)
          : await sendViaSmsGateway(phone10, message);

      if (result.ok) {
        const sentAt = new Date().toISOString();
        dispatchedTransactions.set(dedupKey, {
          provider: result.provider,
          providerMessageId: result.providerMessageId,
          sentAt,
        });
        res.json({
          acceptedByGateway: true,
          duplicate: false,
          status: 'sent_via_api',
          provider: result.provider,
          providerMessageId: result.providerMessageId,
          sentAt,
          honestStatusMessage: `Accepted by ${result.provider} (Ref: ${result.providerMessageId}). Handset delivery confirmation requires provider webhooks.`,
        });
        return;
      }

      if (result.notConfigured) {
        res.json({
          acceptedByGateway: false,
          fallbackRequired: true,
          status: 'not_configured',
          honestStatusMessage: `${result.error} Generated ready-to-send message for manual Share / Copy.`,
        });
        return;
      }

      res.status(502).json({
        acceptedByGateway: false,
        fallbackRequired: true,
        status: 'failed',
        error: result.error,
        honestStatusMessage: `Gateway request failed: ${result.error}`,
      });
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Unexpected gateway error';
      res.status(502).json({
        acceptedByGateway: false,
        fallbackRequired: true,
        status: 'failed',
        error: errMsg,
        honestStatusMessage: `Gateway network error: ${errMsg}`,
      });
    }
  });

  app.get('/api/translator/status', (_req: Request, res: Response) => {
    const ai = getGeminiTranslatorClient();
    const externalAiConfigured = Boolean(ai);
    res.json({
      externalAiConfigured,
      providerLabel: externalAiConfigured
        ? 'Gemini AI + Offline Dictionary'
        : 'Built-in Offline Shopkeeper Translator',
      freeOfflineEngineReady: true,
    });
  });

  app.post('/api/translator/translate', async (req: Request, res: Response) => {
    const body = (req.body || {}) as TranslateRequestBody;
    const text = typeof body.text === 'string' ? body.text.trim() : '';
    const sourceLang = typeof body.sourceLang === 'string' ? body.sourceLang.trim() : 'auto';
    const targetLang = typeof body.targetLang === 'string' ? body.targetLang.trim() : 'hi';

    if (!text || text.length > 1500) {
      res.status(400).json({
        configured: false,
        mode: 'validation_error',
        error: 'Text must be between 1 and 1500 characters.',
      });
      return;
    }

    if (!VALID_TRANSLATOR_LANGS.has(targetLang)) {
      res.status(400).json({
        configured: false,
        mode: 'validation_error',
        error: 'Unsupported target language code.',
      });
      return;
    }

    const ai = getGeminiTranslatorClient();
    if (!ai) {
      res.json({
        configured: false,
        mode: 'local_fallback',
      });
      return;
    }

    try {
      const productsList = Array.isArray(body.productsContext)
        ? body.productsContext
            .slice(0, 40)
            .map(
              (p) =>
                `- ${String(p.name || '').slice(0, 80)}: ₹${Number(p.sellingPrice) || 0} per ${String(p.unit || 'pcs').slice(0, 20)}, stock ${Number(p.stock) || 0}`
            )
            .join('\n')
        : '';

      const prompt = [
        'You are a strict two-way shopkeeper-customer voice translator for an Indian retail store.',
        `Detect the spoken language (if sourceLang="${sourceLang}" is "auto", choose the exact ISO code from: hi, en, gu, pa, mr, bn, ta, te, kn, ml).`,
        `Translate the utterance accurately and naturally into targetLang="${targetLang}".`,
        'CRITICAL RULES:',
        '1. Translate ONLY what the speaker actually said. Keep numbers and quantities exact.',
        '2. NEVER invent product prices, stock availability, offers, or shop details not present in the utterance.',
        productsList
          ? `Reference saved inventory names for terminology accuracy (do not add extra unrequested sentences):\n${productsList}`
          : '',
        `Utterance: """${text}"""`,
      ]
        .filter(Boolean)
        .join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              detectedLang: { type: Type.STRING },
              translatedText: { type: Type.STRING },
            },
            required: ['detectedLang', 'translatedText'],
          },
        },
      });

      const rawJson = response.text?.trim() || '';
      const parsed = JSON.parse(rawJson) as {
        detectedLang?: string;
        translatedText?: string;
      };

      const detectedLang =
        parsed.detectedLang && VALID_TRANSLATOR_LANGS.has(parsed.detectedLang)
          ? parsed.detectedLang
          : sourceLang !== 'auto' && VALID_TRANSLATOR_LANGS.has(sourceLang)
            ? sourceLang
            : 'hi';

      if (parsed.translatedText && parsed.translatedText.trim()) {
        res.json({
          configured: true,
          mode: 'external_ai',
          detectedLang,
          translatedText: parsed.translatedText.trim(),
        });
        return;
      }

      res.json({ configured: false, mode: 'local_fallback' });
    } catch {
      res.json({
        configured: false,
        mode: 'local_fallback',
      });
    }
  });

  app.post('/api/voice/localize-reply', async (req: Request, res: Response) => {
    const body = (req.body || {}) as { text?: string; targetLang?: string };
    const text = typeof body.text === 'string' ? body.text.trim() : '';
    const targetLang = typeof body.targetLang === 'string' ? body.targetLang.trim() : 'hi';

    if (!text || text.length > 1500 || !VALID_VOICE_REPLY_LANGS.has(targetLang)) {
      res.status(400).json({ ok: false, mode: 'validation_error' });
      return;
    }

    const ai = getGeminiTranslatorClient();
    if (!ai) {
      res.json({ ok: false, mode: 'local_fallback' });
      return;
    }

    const langNames: Record<string, string> = {
      hi: 'Hindi (Devanagari script)',
      hinglish: 'Hinglish (natural Hindi + English in Roman Latin script)',
      en: 'English',
      gu: 'Gujarati (ગુજરાતી script)',
      pa: 'Punjabi (Gurmukhi ਪੰਜਾਬੀ script)',
      mr: 'Marathi (Devanagari मराठी script)',
      bn: 'Bengali (বাংলা script)',
      ta: 'Tamil (தமிழ் script)',
      te: 'Telugu (తెలుగు script)',
      raj: 'Rajasthani (Devanagari)',
    };

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [
          `Rewrite this exact verified shopkeeper assistant reply into ${langNames[targetLang] || targetLang}.`,
          'RULES:',
          '1. Preserve every single customer name, product name, number, quantity, and ₹ amount verbatim.',
          '2. Do NOT invent or add any facts, balances, prices, or promises.',
          `Text: """${text}"""`,
        ].join('\n'),
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              localizedText: { type: Type.STRING },
            },
            required: ['localizedText'],
          },
        },
      });

      const parsed = JSON.parse((response.text || '').trim()) as { localizedText?: string };
      if (parsed.localizedText && parsed.localizedText.trim()) {
        res.json({ ok: true, mode: 'external_ai', localizedText: parsed.localizedText.trim() });
        return;
      }
      res.json({ ok: false, mode: 'local_fallback' });
    } catch {
      res.json({ ok: false, mode: 'local_fallback' });
    }
  });

  if (NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BoleSaathi AI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

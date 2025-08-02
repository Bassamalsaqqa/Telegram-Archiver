'use server';

import { TelegramClient } from 'telegram';
import { StringSession } from 'telegram/sessions';
import { z } from 'zod';

type ConnectResponse = {
  step: 'credentials' | 'phone' | 'code' | 'password' | 'connected';
  session: string;
  error?: string;
  phoneNumber?: string;
};

const InputSchema = z.object({
  apiId: z.number(),
  apiHash: z.string(),
  session: z.string().optional(),
  phoneNumber: z.string().optional(),
  phoneCode: z.string().optional(),
  password: z.string().optional(),
  forceSMS: z.boolean().optional(),
});

export async function connect(input: z.infer<typeof InputSchema>): Promise<ConnectResponse> {
  console.log('--- connect Server Action Called ---');

  const validatedInput = InputSchema.safeParse(input);
  if (!validatedInput.success) {
    console.error('Validation error:', validatedInput.error.errors);
    return { step: 'credentials', session: '', error: 'Invalid input.' };
  }

  const { apiId, apiHash, session, phoneNumber, phoneCode, password, forceSMS } = validatedInput.data;

  let stringSession: StringSession;
  try {
    stringSession = new StringSession(session || '');
  } catch (err) {
    console.error('Invalid session string.', err);
    return { step: 'credentials', session: '', error: 'Invalid session string.' };
  }

  const client = new TelegramClient(stringSession, apiId, apiHash, {
    connectionRetries: 5,
  });

  const sessionSnapshot = client.session.save() ?? '';

  if (!phoneNumber) {
    return { step: 'phone', session: sessionSnapshot };
  }

  try {
    await client.start({
      phoneNumber: async (): Promise<string> => phoneNumber,
      phoneCode: async (isCodeViaApp?: boolean): Promise<string> => {
        console.log(`[DEBUG] Code requested; delivery method = ${isCodeViaApp ? 'App' : 'SMS'}`);
        if (!phoneCode) {
          // This should be handled by the frontend, but as a fallback:
          throw new Error('PHONE_CODE_EMPTY');
        }
        return phoneCode;
      },
      password: async (): Promise<string> => {
        if (!password) {
          throw new Error('TELEGRAM_ACTION_SESSION_PASSWORD_NEEDED');
        }
        return password;
      },
      onError: (err) => {
        console.error('Telegram interactive error:', err.message);
        throw err;
      },
      forceSMS: forceSMS ?? false,
    });

    const me = await client.getMe();
    const userPhone: string = (me && 'phone' in me && (me as any).phone) || '';
    const finalSession = client.session.save() ?? '';

    return {
      step: 'connected',
      session: finalSession,
      phoneNumber: userPhone,
    };
  } catch (err: any) {
    const msg = err.message || 'Unknown error';
    const currentSession = client.session.save() ?? '';

    if (client.connected) {
      await client.disconnect();
    }
    
    // Specific error handling for empty phoneCode before it gets to other checks
    if (!phoneCode && !msg.includes('TELEGRAM_ACTION_SESSION_PASSWORD_NEEDED')) {
      return { step: 'code', session: currentSession };
    }

    if (msg.includes('TELEGRAM_ACTION_SESSION_PASSWORD_NEEDED')) {
      return { step: 'password', session: currentSession, error: '2FA password required.' };
    }
    if (msg.includes('PHONE_CODE_EMPTY') || msg.includes('PHONE_CODE_INVALID')) {
      return { step: 'code', session: currentSession, error: 'Invalid verification code. Please try again.' };
    }
    if (msg.includes('PASSWORD_HASH_INVALID')) {
      return { step: 'password', session: currentSession, error: 'Invalid 2FA password.' };
    }
    if (msg.includes('PHONE_NUMBER_INVALID')) {
      return { step: 'credentials', session: '', error: 'Invalid phone number format.' };
    }
    if (msg.includes('API_ID_INVALID') || msg.includes('API_ID_BLOCKED') || msg.includes('API_ID_PUBLISHED_FLOOD')) {
      return { step: 'credentials', session: '', error: 'Invalid or blocked API credentials.' };
    }
    if (msg.includes('AuthKeyUnregisteredError') || msg.includes('USER_DEACTIVATED')) {
      return { step: 'credentials', session: '', error: 'Session expired or user deactivated.' };
    }
    if (msg.includes('TIMEOUT') || msg.includes('NETWORK_ERROR') || msg.includes('socket hung up')) {
      return { step: 'credentials', session: currentSession, error: 'Network issue. Please try again.' };
    }

    console.error('Unhandled error during connect():', msg, err);
    return {
      step: 'credentials',
      session: '',
      error: `Unexpected server error: ${msg}`,
    };
  }
}

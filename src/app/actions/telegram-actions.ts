
'use server';

import { TelegramClient } from 'telegram';
import { StringSession } from 'telegram/sessions';
import { z } from 'zod';

/**
 * Defines the shape of the response from the `connect` server action.
 * This structure helps manage the multi-step login flow on the client.
 */
type ConnectResponse = {
  /** The current step in the authentication process. */
  step: 'credentials' | 'phone' | 'code' | 'password' | 'connected';
  /** The session string, which can be persisted and reused. */
  session: string;
  /** An optional error message to display to the user. */
  error?: string;
  /** The user's phone number, returned upon successful connection. */
  phoneNumber?: string;
};

/**
 * Zod schema for validating the input to the `connect` server action.
 * This ensures type safety and prevents invalid data from being processed.
 */
const InputSchema = z.object({
  apiId: z.number(),
  apiHash: z.string(),
  session: z.string().optional(),
  phoneNumber: z.string().optional(),
  phoneCode: z.string().optional(),
  password: z.string().optional(),
  forceSMS: z.boolean().optional(),
});

/**
 * Handles the interactive connection flow to Telegram.
 * This server action manages the multi-step authentication process, including
 * API credentials, phone number, verification code, and 2FA password.
 * It is designed to be called multiple times by the client, with the `step`
 * in the response indicating what information is needed next.
 *
 * @param input - The input data from the client, validated against `InputSchema`.
 * @returns A `ConnectResponse` object indicating the current status of the connection attempt.
 */
export async function connect(input: z.infer<typeof InputSchema>): Promise<ConnectResponse> {
  console.log('--- connect Server Action Called ---');

  const validatedInput = InputSchema.safeParse(input);
  if (!validatedInput.success) {
    console.error('Validation error:', validatedInput.error.errors);
    return { step: 'credentials', session: '', error: 'Invalid input.' };
  }

  const { apiId, apiHash, session, phoneNumber, phoneCode, password, forceSMS } = validatedInput.data;

  // Initialize the session from the provided string, or an empty one if none exists.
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

  try {
    // The `start` method orchestrates the entire login flow.
    // It throws specific errors to signal what information it needs next.
    await client.start({
      phoneNumber: async (): Promise<string> => {
        // If the library needs a phone number, but we don't have one from the client,
        // we throw a specific error to signal the frontend to ask for it.
        if (!phoneNumber) {
          throw new Error('TELEGRAM_ACTION_PHONE_NUMBER_NEEDED');
        }
        return phoneNumber;
      },
      phoneCode: async (isCodeViaApp?: boolean): Promise<string> => {
        console.log(`[DEBUG] Code requested; delivery method = ${isCodeViaApp ? 'App' : 'SMS'}`);
        // If the library needs a verification code, but we don't have one,
        // we throw an error to signal the frontend to ask for it.
        if (!phoneCode) {
          throw new Error('TELEGRAM_ACTION_PHONE_CODE_NEEDED');
        }
        return phoneCode;
      },
      password: async (): Promise<string> => {
        // If the library needs a 2FA password, but we don't have one,
        // we throw an error to signal the frontend to ask for it.
        if (!password) {
          throw new Error('TELEGRAM_ACTION_SESSION_PASSWORD_NEEDED');
        }
        return password;
      },
      onError: (err) => {
        // This is a fallback for any unexpected errors during the interactive flow.
        console.error('Telegram interactive error:', err.message);
        throw err;
      },
      forceSMS: forceSMS ?? false,
    });

    // If `client.start()` completes without throwing, we are connected.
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

    // Gracefully disconnect if an error occurred after connecting.
    if (client.connected) {
      await client.disconnect();
    }
    
    // Handle the specific errors we threw in the callbacks above.
    if (msg.includes('TELEGRAM_ACTION_PHONE_NUMBER_NEEDED')) {
      return { step: 'phone', session: currentSession };
    }
    if (msg.includes('TELEGRAM_ACTION_PHONE_CODE_NEEDED')) {
      return { step: 'code', session: currentSession };
    }
    if (msg.includes('TELEGRAM_ACTION_SESSION_PASSWORD_NEEDED')) {
      return { step: 'password', session: currentSession, error: '2FA password required.' };
    }
    
    // Handle specific errors from the Telegram library itself.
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
      // This indicates the session is invalid and we should start over.
      return { step: 'credentials', session: '', error: 'Session expired or user deactivated.' };
    }
    if (msg.includes('TIMEOUT') || msg.includes('NETWORK_ERROR') || msg.includes('socket hung up')) {
      return { step: 'credentials', session: currentSession, error: 'Network issue. Please try again.' };
    }

    // Catch-all for any other unhandled errors.
    console.error('Unhandled error during connect():', msg, err);
    return {
      step: 'credentials',
      session: '',
      error: `Unexpected server error: ${msg}`,
    };
  }
}

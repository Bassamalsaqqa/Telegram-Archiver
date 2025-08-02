// app/actions/telegram-actions.tsx
'use server';

import { TelegramClient } from "telegram";
import { StringSession } from "telegram/sessions";
import { z } from 'zod';

// Define the return type explicitly for clarity and type safety
type ConnectResponse = {
    step: 'credentials' | 'phone' | 'code' | 'password' | 'connected';
    session: string;
    error?: string;
    phoneNumber?: string; // Optional, only for 'connected'
};

const InputSchema = z.object({
    apiId: z.number(),
    apiHash: z.string(),
    session: z.string().optional(),
    phoneNumber: z.string().optional(),
    phoneCode: z.string().optional(),
    password: z.string().optional(),
});

export async function connect(input: z.infer<typeof InputSchema>): Promise<ConnectResponse> {
    console.log('--- connect Server Action Called ---');
    console.log(`Current Time (Server): ${new Date().toISOString()}`);
    console.log('Received payload:', {
        apiId: input.apiId,
        apiHash: input.apiHash ? '[REDACTED]' : undefined,
        session: input.session ? '[REDACTED]' : undefined,
        phoneNumber: input.phoneNumber ? '[REDACTED]' : undefined,
        phoneCode: input.phoneCode ? '[REDACTED]' : undefined,
        password: input.password ? '[REDACTED]' : undefined,
    });

    const validatedInput = InputSchema.safeParse(input);

    if (!validatedInput.success) {
        console.error('Validation error:', validatedInput.error.errors);
        return { step: 'credentials', session: '', error: 'Invalid input.' };
    }

    const { apiId, apiHash, session, phoneNumber, phoneCode, password } = validatedInput.data;

    const stringSession = new StringSession(session || "");
    const client = new TelegramClient(stringSession, apiId, apiHash, {
        connectionRetries: 5,
    });

    try {
        console.log('Attempting client.start()...');
        await client.start({
            phoneNumber: async () => {
                console.log('client.start() callback: Asking for phone number.');
                if (!phoneNumber) {
                    throw new Error('TELEGRAM_ACTION_PHONE_NEEDED'); // Frontend needs to provide this
                }
                console.log('client.start() callback: Providing phone number.');
                return phoneNumber;
            },
            phoneCode: async () => {
                console.log('client.start() callback: Asking for phone code.');
                if (!phoneCode) {
                    throw new Error('TELEGRAM_ACTION_PHONE_CODE_NEEDED'); // Frontend needs to provide this
                }
                console.log('client.start() callback: Providing phone code.');
                return phoneCode;
            },
            password: async () => {
                console.log('client.start() callback: Asking for 2FA password.');
                if (!password) {
                    throw new Error('TELEGRAM_ACTION_SESSION_PASSWORD_NEEDED'); // Frontend needs to provide this
                }
                console.log('client.start() callback: Providing 2FA password.');
                return password;
            },
            onError: (err) => {
                console.error('Error within client.start() interactive flow (onError callback):', err.message, err);
                throw err;
            },
        });

        console.log('client.start() completed successfully. User is authorized.');
        const me = await client.getMe();
        const userPhone = (me && 'phone' in me) ? (me as any).phone : undefined;

        const finalSession = client.session.save();
        const sessionString: string = typeof finalSession === 'string' ? finalSession : '';

        console.log('Returning "connected" step.');
        return {
            step: 'connected',
            session: sessionString,
            phoneNumber: userPhone
        };

    } catch (err: any) {
        const errorMessage = err.message || 'Unknown error';
        console.error('Caught error in Telegram connection server action (main catch block):');
        console.error('Error Message:', errorMessage);
        console.error('Full Error Object:', err);

        // Disconnect only if client is connected and not authorized (or if it's a hard error)
        if (client.connected && !(await client.isUserAuthorized())) {
            console.log('Client connected but not authorized/error state, attempting to disconnect.');
            await client.disconnect();
        }

        const currentSessionResult = client.session.save();
        const currentSession: string = typeof currentSessionResult === 'string' ? currentSessionResult : '';

        // Prioritize custom errors indicating next input needed
        if (errorMessage.includes('TELEGRAM_ACTION_PHONE_NEEDED')) {
            console.log('Returning step: phone (requested by action, input not provided).');
            return { step: 'phone', session: currentSession };
        }
        if (errorMessage.includes('TELEGRAM_ACTION_PHONE_CODE_NEEDED')) {
            console.log('Returning step: code (requested by action, input not provided).');
            return { step: 'code', session: currentSession };
        }
        if (errorMessage.includes('TELEGRAM_ACTION_SESSION_PASSWORD_NEEDED')) {
            console.log('Returning step: password (requested by action, input not provided).');
            return { step: 'password', session: currentSession };
        }

        // Handle specific gramjs or Telegram API errors based on message
        if (errorMessage.includes('PHONE_CODE_EMPTY') || errorMessage.includes('PHONE_CODE_INVALID')) {
            console.log('Returning step: code (invalid verification code).');
            return { step: 'code', session: currentSession, error: 'Invalid verification code. Please try again.' };
        }
        if (errorMessage.includes('PASSWORD_HASH_INVALID')) {
            console.log('Returning step: password (invalid 2FA password).');
            return { step: 'password', session: currentSession, error: 'Invalid password. Please try again.' };
        }
        if (errorMessage.includes('AuthKeyUnregisteredError') || errorMessage.includes('USER_DEACTIVATED') || errorMessage.includes('AUTH_KEY_UNREGISTERED')) {
            console.log('Returning step: credentials (session expired or user deactivated).');
            return { step: 'credentials', session: '', error: 'Session expired or user deactivated. Please log in again.' };
        }
        if (errorMessage.includes('PHONE_NUMBER_INVALID')) {
            console.log('Returning step: credentials (invalid phone number).');
            return { step: 'credentials', session: '', error: 'Invalid phone number format. Please try again.' };
        }
        if (errorMessage.includes('API_ID_INVALID') || errorMessage.includes('API_ID_BLOCKED') || errorMessage.includes('API_ID_PUBLISHED_FLOOD')) {
            console.log('Returning step: credentials (invalid API ID or blocked/flooded).');
            return { step: 'credentials', session: '', error: 'Invalid API ID or it has been blocked/flooded. Please check your credentials.' };
        }
        if (errorMessage.includes('FLOOD_WAIT_')) {
            const match = errorMessage.match(/FLOOD_WAIT_(\d+)/);
            const waitTime = match ? parseInt(match[1]) : 'some';
            console.log(`Returning step: credentials (flood wait error for ${waitTime}s).`);
            return { step: 'credentials', session: currentSession, error: `Too many requests. Please wait ${waitTime} seconds before trying again.` };
        }
        if (errorMessage.includes('Timeout') || errorMessage.includes('NETWORK_ERROR') || errorMessage.includes('socket hung up') || errorMessage.includes('ETIMEDOUT') || errorMessage.includes('EAI_AGAIN')) {
            console.log('Returning step: credentials (network issue or Telegram servers unreachable).');
            return { step: 'credentials', session: currentSession, error: 'Network issue or Telegram servers unreachable. Please check your connection and try again.' };
        }

        // Generic fallback for any other unexpected errors from Telegram API or gramjs
        console.error('Unhandled Telegram API error or unexpected issue. Returning generic error to frontend.');
        return { step: 'credentials', session: '', error: `An unexpected Telegram API error occurred: ${errorMessage}. Please check server logs for details.` };

    }
}

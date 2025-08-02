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

    // Always create a new StringSession from the provided session string
    // This is crucial for stateless serverless functions
    const stringSession = new StringSession(session || "");
    const client = new TelegramClient(stringSession, apiId, apiHash, {
        connectionRetries: 5,
    });

    try {
        await client.start({
            phoneNumber: async () => {
                console.log('client.start() needs phone number.');
                if (!phoneNumber) {
                    throw new Error('TELEGRAM_ACTION_PHONE_NEEDED'); // Distinct error
                }
                console.log('Providing phone number to client.start().');
                return phoneNumber;
            },
            phoneCode: async () => {
                console.log('client.start() needs phone code.');
                if (!phoneCode) {
                    throw new Error('TELEGRAM_ACTION_PHONE_CODE_NEEDED'); // Distinct error
                }
                console.log('Providing phone code to client.start().');
                return phoneCode;
            },
            password: async () => {
                console.log('client.start() needs 2FA password.');
                if (!password) {
                    throw new Error('TELEGRAM_ACTION_SESSION_PASSWORD_NEEDED'); // Distinct error
                }
                console.log('Providing 2FA password to client.start().');
                return password;
            },
            onError: (err) => {
                console.error('Error within client.start() interactive flow:', err.message, err);
                throw err; // Re-throw to be caught by the outer try-catch
            },
        });

        // If client.start() completes without throwing, it means the user is authorized.
        const me = await client.getMe();
        // Safely access phone number. 'me' can be null or undefined.
        const userPhone = (me && 'phone' in me) ? (me as any).phone : undefined;

        // Safely get session string. `client.session.save()` can return void.
        const finalSession = client.session.save();

        console.log('Client successfully connected and authorized. Returning "connected" step.');
        return {
            step: 'connected',
            session: finalSession || '',
            phoneNumber: userPhone
        };

    } catch (err: any) {
        const errorMessage = err.message || 'Unknown error';
        console.error('Caught error in Telegram connection server action:', errorMessage, err);

        // Disconnect immediately on error to avoid lingering connections,
        // unless it's an expected intermediate step.
        if (client.connected) {
            console.log('Client connected during error, attempting to disconnect.');
            await client.disconnect();
        }

        // Safely get session string even in case of error.
        const currentSession = client.session.save();
        
        // Map errors to frontend steps
        if (errorMessage.includes('TELEGRAM_ACTION_PHONE_NEEDED')) {
            console.log('Returning step: phone (client needs phone number).');
            return { step: 'phone', session: currentSession };
        }
        if (errorMessage.includes('TELEGRAM_ACTION_PHONE_CODE_NEEDED')) {
            console.log('Returning step: code (client needs verification code).');
            return { step: 'code', session: currentSession };
        }
        if (errorMessage.includes('TELEGRAM_ACTION_SESSION_PASSWORD_NEEDED')) {
            console.log('Returning step: password', '(client needs 2FA password).');
            return { step: 'password', session: currentSession };
        }
        // Specific gramjs errors
        if (errorMessage.includes('PHONE_CODE_EMPTY') || errorMessage.includes('PHONE_CODE_INVALID')) {
            console.log('Returning step: code (invalid verification code).');
            return { step: 'code', session: currentSession, error: 'Invalid verification code. Please try again.' };
        }
        if (errorMessage.includes('PASSWORD_HASH_INVALID')) {
            console.log('Returning step: password (invalid 2FA password).');
            return { step: 'password', session: currentSession, error: 'Invalid password. Please try again.' };
        }
        if (errorMessage.includes('AuthKeyUnregisteredError') || errorMessage.includes('USER_DEACTIVATED')) {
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
        if (errorMessage.includes('TIMEOUT') || errorMessage.includes('NETWORK_ERROR') || errorMessage.includes('socket hung up')) {
            console.log('Returning step: credentials (network issue or Telegram servers unreachable).');
            return { step: 'credentials', session: currentSession, error: 'Network issue or Telegram servers unreachable. Please check your connection and try again.' };
        }

        // Fallback for any other unexpected errors
        console.error('Unhandled error. Returning generic error to frontend.');
        return { step: 'credentials', session: '', error: `An unexpected server error occurred: ${errorMessage}. Please check server logs.` };
    } finally {
        // No additional disconnection logic needed here, as it's handled in the catch block.
    }
}

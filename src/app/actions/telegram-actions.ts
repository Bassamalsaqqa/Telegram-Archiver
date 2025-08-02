
'use server';

import { TelegramClient } from "telegram";
import { StringSession } from "telegram/sessions";
import { z } from 'zod';

const InputSchema = z.object({
    apiId: z.number(),
    apiHash: z.string(),
    session: z.string().optional(),
    phoneNumber: z.string().optional(),
    phoneCode: z.string().optional(),
    password: z.string().optional(),
});

export async function connect(input: z.infer<typeof InputSchema>) {
    const validatedInput = InputSchema.safeParse(input);

    if (!validatedInput.success) {
        return { step: 'credentials' as const, session: '', error: 'Invalid input.' };
    }

    const { apiId, apiHash, session, phoneNumber, phoneCode, password } = validatedInput.data;

    const stringSession = new StringSession(session || "");
    const client = new TelegramClient(stringSession, apiId, apiHash, {
        connectionRetries: 5,
    });

    try {
        // Using client.start() is the recommended way to handle the interactive login flow.
        await client.start({
            phoneNumber: async () => {
                if (!phoneNumber) {
                    // Signal to the frontend that we need the phone number.
                    // We throw an error here to stop the execution of client.start and return the state.
                    throw new Error('PHONE_NUMBER_NEEDED');
                }
                return phoneNumber;
            },
            phoneCode: async () => {
                if (!phoneCode) {
                    // Signal that we need the verification code.
                    throw new Error('PHONE_CODE_NEEDED');
                }
                return phoneCode;
            },
            password: async () => {
                if (!password) {
                    // Signal that we need the 2FA password.
                    throw new Error('SESSION_PASSWORD_NEEDED');
                }
                return password;
            },
            onError: (err) => {
                // This will catch errors during the sign-in process, like invalid codes.
                throw err;
            },
        });
        
        const me = await client.getMe();
        const userPhone = (me as any)?.phone;
        
        return { 
            step: 'connected' as const, 
            session: client.session.save() as string, 
            phoneNumber: userPhone 
        };

    } catch (err: any) {
        const errorMessage = err.message || '';
        const currentSession = client.session.save() as string;
        
        // Ensure client is disconnected on failure to avoid lingering connections
        if (client.connected) {
            await client.disconnect();
        }

        if (errorMessage.includes('PHONE_NUMBER_NEEDED')) {
            return { step: 'phone' as const, session: currentSession };
        }
        if (errorMessage.includes('PHONE_CODE_NEEDED')) {
            // This is hit after the phone number is submitted successfully.
            return { step: 'code' as const, session: currentSession };
        }
        if (errorMessage.includes('SESSION_PASSWORD_NEEDED') || errorMessage.includes('2FA_PASSWORD_NEEDED')) {
            return { step: 'password' as const, session: currentSession };
        }
        if (errorMessage.includes('PHONE_CODE_INVALID')) {
             return { step: 'code' as const, session: currentSession, error: 'Invalid verification code. Please try again.' };
        }
        if (errorMessage.includes('PASSWORD_HASH_INVALID')) {
            return { step: 'password' as const, session: currentSession, error: 'Invalid password. Please try again.' };
        }
        if (errorMessage.includes('PHONE_NUMBER_INVALID')) {
            return { step: 'credentials' as const, session: '', error: 'Invalid phone number. Please try again.' };
        }
        if (errorMessage.includes('API_ID_INVALID') || errorMessage.includes('API_HASH_INVALID')) {
            return { step: 'credentials' as const, session: '', error: 'Invalid API ID or Hash.' };
        }
        
        // For any other unexpected errors, return a generic error message
        return { step: 'credentials' as const, session: '', error: `An unexpected error occurred: ${errorMessage}` };
    } finally {
        // Ensure client is disconnected if not fully authorized
        if (client.connected && !await client.isUserAuthorized()) {
            await client.disconnect();
        }
    }
}

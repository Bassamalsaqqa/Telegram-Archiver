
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
    const validatedInput = InputSchema.parse(input);
    const { apiId, apiHash, session, phoneNumber, phoneCode, password } = validatedInput;

    const stringSession = new StringSession(session || "");
    const client = new TelegramClient(stringSession, apiId, apiHash, {
        connectionRetries: 5,
    });
    
    try {
        await client.start({
            phoneNumber: async () => {
                if (!phoneNumber) throw new Error("PHONE_NUMBER_NEEDED");
                return phoneNumber;
            },
            phoneCode: async () => {
                if (!phoneCode) throw new Error("PHONE_CODE_NEEDED");
                return phoneCode;
            },
            password: async () => {
                if (!password) throw new Error("PASSWORD_NEEDED");
                return password;
            },
            onError: (err) => {
                // This is crucial to properly handle login errors
                throw err;
            },
        });
        
        return { step: 'connected' as const, session: client.session.save() as string };

    } catch (err: any) {
        const errorMessage = err.message || '';
        const currentSession = client.session.save() as string;

        if (errorMessage.includes('PHONE_NUMBER_NEEDED')) {
            return { step: 'phone' as const, session: currentSession };
        }
        if (errorMessage.includes('PHONE_CODE_NEEDED') || errorMessage.includes('PHONE_CODE_INVALID') || errorMessage.includes('A code has been sent')) {
             return { step: 'code' as const, session: currentSession };
        }
        if (errorMessage.includes('SESSION_PASSWORD_NEEDED') || errorMessage.includes('2FA_PASSWORD_NEEDED')) {
            return { step: 'password' as const, session: currentSession };
        }
        if (errorMessage.includes('PHONE_NUMBER_INVALID')) {
            if(client.connected){
                await client.disconnect();
            }
            return { step: 'phone' as const, session: '' };
        }
        if (errorMessage.includes('API_ID_INVALID') || errorMessage.includes('API_HASH_INVALID')) {
            if(client.connected){
                await client.disconnect();
            }
            return { step: 'credentials' as const, session: '', error: 'Invalid API ID or Hash.' };
        }

        if (client.connected) {
            await client.disconnect();
        }
        
        // Throw for any other unexpected errors
        throw new Error(`An unexpected error occurred: ${errorMessage}`);
    }
}

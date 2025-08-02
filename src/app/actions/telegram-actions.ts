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
                // This is crucial to propagate errors correctly.
                throw err;
            },
        });
        
        // If we get here, connection is successful
        return { step: 'connected' as const, session: client.session.save() as string };

    } catch (err: any) {
        // The error messages from the library guide us to the next step.
        const errorMessage = err.message || err.errorMessage || '';
        
        if (errorMessage.includes('PHONE_NUMBER_NEEDED')) {
            return { step: 'phone' as const, session: client.session.save() as string };
        }
        if (errorMessage.includes('PHONE_CODE_NEEDED') || errorMessage.includes('PHONE_CODE_INVALID') || errorMessage.includes('A code has been sent')) {
             return { step: 'code' as const, session: client.session.save() as string };
        }
        if (errorMessage.includes('SESSION_PASSWORD_NEEDED') || errorMessage.includes('PASSWORD_NEEDED')) {
            return { step: 'password' as const, session: client.session.save() as string };
        }
        if (errorMessage.includes('PHONE_NUMBER_INVALID')) {
            // If the number is bad, reset the session and start over.
            await client.disconnect();
            return { step: 'phone' as const, session: '' };
        }

        // For unknown errors, disconnect if we are connected and rethrow.
        if (client.connected) {
            await client.disconnect();
        }
        
        // Let the frontend know about the error.
        throw new Error(`An unexpected error occurred: ${errorMessage}`);
    }
}

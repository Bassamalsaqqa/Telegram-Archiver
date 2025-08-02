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
    
    // The .start() method will handle the entire connection and login flow.
    // It will return the next step required from the user if the login is not complete.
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
                throw err;
            },
        });
        
        // If we get here, connection is successful
        return { step: 'connected' as const, session: client.session.save() as string };

    } catch (err: any) {
        if (err.message === 'PHONE_NUMBER_NEEDED') {
            return { step: 'phone' as const, session: client.session.save() as string };
        }
        if (err.message === 'PHONE_CODE_NEEDED' || err.errorMessage === 'PHONE_CODE_INVALID') {
            return { step: 'code' as const, session: client.session.save() as string };
        }
        if (err.message === 'PASSWORD_NEEDED' || err.errorMessage === 'SESSION_PASSWORD_NEEDED') {
            return { step: 'password' as const, session: client.session.save() as string };
        }
        // For other errors, like invalid phone number, let's reset the flow.
        if (err.errorMessage === 'PHONE_NUMBER_INVALID') {
            await client.disconnect();
            return { step: 'phone' as const, session: '' };
        }
        if (err.message === 'A code has been sent to your phone number') {
             return { step: 'code' as const, session: client.session.save() as string };
        }


        // Disconnect and rethrow for unknown errors
        if(client.connected) {
            await client.disconnect();
        }
        throw err;
    }
}

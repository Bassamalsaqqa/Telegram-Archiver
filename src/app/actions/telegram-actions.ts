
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
        await client.connect(); // Use connect() instead of start() for more control

        if (await client.isUserAuthorized()) {
            const me = await client.getMe();
            const userPhone = (me as any)?.phone;
            return { step: 'connected' as const, session: client.session.save() as string, phoneNumber: userPhone };
        }

        // If not authorized, start the sign-in process
        if (!phoneNumber) {
             return { step: 'phone' as const, session: client.session.save() as string };
        }
        
        const phoneCodeHash = await client.sendCode({ apiId, apiHash }, phoneNumber);
        
        if (!phoneCode) {
            return { step: 'code' as const, session: client.session.save() as string, error: 'A verification code has been sent. Please enter it.' };
        }
        
        try {
            await client.invoke(
              new (require('telegram/tl/functions/auth/SignIn'))({
                phoneNumber: phoneNumber,
                phoneCodeHash: phoneCodeHash.phoneCodeHash,
                phoneCode: phoneCode,
              })
            );
        } catch (err: any) {
             if (err.errorMessage === 'SESSION_PASSWORD_NEEDED') {
                if (!password) {
                    return { step: 'password' as const, session: client.session.save() as string };
                }
                
                const passwordSrp = await client.invoke(
                    new (require('telegram/tl/functions/account/GetPassword'))({})
                );

                const { g, p, srp_id, current_algo } = passwordSrp;
                const { A, M1 } = await (require('telegram/Password')).computeCheck(passwordSrp, password);

                await client.invoke(
                  new (require('telegram/tl/functions/auth/CheckPassword'))({
                    password: {
                      srpId: srp_id,
                      A,
                      M1,
                      _: 'inputCheckPasswordSRP'
                    }
                  })
                );
             } else {
                 throw err; // Re-throw other sign-in errors
             }
        }

        const me = await client.getMe();
        const userPhone = (me as any)?.phone;

        return { step: 'connected' as const, session: client.session.save() as string, phoneNumber: userPhone };

    } catch (err: any) {
        const errorMessage = err.message || '';
        const currentSession = client.session.save() as string;
        
        // Disconnect only if it was actually connected
        if (client.connected) {
            await client.disconnect();
        }

        if (errorMessage.includes('PHONE_NUMBER_NEEDED')) {
            return { step: 'phone' as const, session: currentSession };
        }
        if (errorMessage.includes('PHONE_CODE_NEEDED')) {
            return { step: 'code' as const, session: currentSession };
        }
        if (errorMessage.includes('SESSION_PASSWORD_NEEDED') || errorMessage.includes('2FA_PASSWORD_NEEDED')) {
            return { step: 'password' as const, session: currentSession };
        }
        if (errorMessage.includes('PHONE_CODE_INVALID')) {
             return { step: 'code' as const, session: currentSession, error: 'Invalid verification code. Please try again.' };
        }
        if (errorMessage.includes('PHONE_NUMBER_INVALID')) {
            return { step: 'phone' as const, session: '', error: 'Invalid phone number. Please try again.' };
        }
        if (errorMessage.includes('API_ID_INVALID') || errorMessage.includes('API_HASH_INVALID')) {
            return { step: 'credentials' as const, session: '', error: 'Invalid API ID or Hash.' };
        }
        
        console.error('Unhandled Telegram Error:', err);
        // For any other unexpected errors, return a generic error message
        return { step: 'credentials' as const, session: '', error: `An unexpected error occurred: ${errorMessage}` };
    }
}

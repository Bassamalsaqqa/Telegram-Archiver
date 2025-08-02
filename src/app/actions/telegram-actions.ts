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

// A global variable to hold the client and phoneCodeHash
const state: {
    client?: TelegramClient,
    phoneCodeHash?: string
} = {};

export async function connect(input: z.infer<typeof InputSchema>) {
    const validatedInput = InputSchema.parse(input);
    const { apiId, apiHash, session, phoneNumber, phoneCode, password } = validatedInput;

    const stringSession = new StringSession(session || "");
    // Use existing client if it exists, otherwise create a new one
    if (!state.client) {
      state.client = new TelegramClient(stringSession, apiId, apiHash, {
          connectionRetries: 5,
      });
    }

    await state.client.connect();

    if (await state.client.isUserAuthorized()) {
        return { step: 'connected' as const, session: state.client.session.save() as string };
    }

    // Step 2: Phone number provided, send code
    if (phoneNumber && !phoneCode && !password) {
        try {
            const result = await state.client.sendCode({
                apiId,
                apiHash,
            }, phoneNumber);
            state.phoneCodeHash = result.phoneCodeHash;
            return { step: 'code' as const, session: state.client.session.save() as string };
        } catch (err: any) {
            // Sometimes the phone number is not accepted, we need to ask for it again
             if (err.message.includes('PHONE_NUMBER_INVALID')) {
                return { step: 'phone' as const, session: '' };
            }
            throw err;
        }
    }

    // Step 3: Phone code provided, sign in
    if (phoneNumber && phoneCode) {
        try {
            if (!state.phoneCodeHash) {
                // This can happen if the server restarts. For simplicity, we ask for the phone again.
                return { step: 'phone' as const, session: '' };
            }
            await state.client.signIn(phoneNumber, {
                phoneCodeHash: state.phoneCodeHash,
                phoneCode,
            });
            // This will throw SESSION_PASSWORD_NEEDED if 2FA is enabled
            // or will complete the login.
            return { step: 'connected' as const, session: state.client.session.save() as string };
        } catch (err: any) {
            if (err.errorMessage === "SESSION_PASSWORD_NEEDED") {
                return { step: 'password' as const, session: state.client.session.save() as string };
            }
            throw err;
        }
    }

    // Step 4: Password provided for 2FA
    if (password) {
        if (!state.client.session.save()) {
            // Lost session, restart flow
             return { step: 'phone' as const, session: '' };
        }
        await state.client.checkPassword(password);
        return { step: 'connected' as const, session: state.client.session.save() as string };
    }

    // Step 1: Initial state, ask for phone
    return { step: 'phone' as const, session: state.client.session.save() as string };
}

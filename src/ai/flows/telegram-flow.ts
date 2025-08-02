'use server';
/**
 * @fileOverview A Telegram connection AI agent.
 *
 * - connect - A function that handles the telegram connection process.
 */

import { ai } from '@/ai/genkit';
import { z } from 'genkit';
import { TelegramClient } from "telegram";
import { StringSession } from "telegram/sessions";

let client: TelegramClient;

const ConnectInputSchema = z.object({
    apiId: z.number(),
    apiHash: z.string(),
    session: z.string().optional(),
    phoneNumber: z.string().optional(),
    phoneCode: z.string().optional(),
    password: z.string().optional(),
});
export type ConnectInput = z.infer<typeof ConnectInputSchema>;

const ConnectOutputSchema = z.object({
  step: z.enum(['phone', 'code', 'password', 'connected']),
  session: z.string(),
});
export type ConnectOutput = z.infer<typeof ConnectOutputSchema>;


export const connect = ai.defineFlow(
  {
    name: 'connect',
    inputSchema: ConnectInputSchema,
    outputSchema: ConnectOutputSchema,
  },
  async (input: ConnectInput): Promise<ConnectOutput> => {
    const stringSession = new StringSession(input.session || "");
    client = new TelegramClient(stringSession, input.apiId, input.apiHash, {
        connectionRetries: 5,
    });
    
    await client.connect();

    if (await client.isUserAuthorized()) {
        return { step: 'connected', session: client.session.save() as string };
    }
    
    if (input.phoneNumber && !input.phoneCode && !input.password) {
        const result = await client.sendCode({
            apiId: input.apiId,
            apiHash: input.apiHash,
        }, input.phoneNumber);
        // a session is created after sendCode, so we need to save it
        const sessionString = client.session.save();
        
        // we need to store the phoneCodeHash to use it in the next step
        (client as any).phoneCodeHash = result.phoneCodeHash;

        return { step: 'code', session: sessionString as string };
    }
    
    if(input.phoneNumber && input.phoneCode) {
        try {
            const phoneCodeHash = (client as any).phoneCodeHash;
            if (!phoneCodeHash) {
                // This case can happen if the server restarts, for simplicity we restart the login flow
                return { step: 'phone', session: '' };
            }
            await client.signIn({
                phoneNumber: input.phoneNumber,
                phoneCodeHash: phoneCodeHash,
                phoneCode: input.phoneCode,
            } as any);

            return { step: 'connected', session: client.session.save() as string };
        } catch (err: any) {
            if (err.errorMessage === "SESSION_PASSWORD_NEEDED") {
                return { step: 'password', session: client.session.save() as string };
            }
            throw err;
        }
    }
    
    if (input.password) {
        await client.checkPassword(input.password);
        return { step: 'connected', session: client.session.save() as string };
    }
    
    return { step: 'phone', session: client.session.save() as string };
  }
);

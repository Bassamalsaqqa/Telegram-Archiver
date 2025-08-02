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
import { tool } from 'genkit';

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


export const connect = tool(
  {
    name: 'connect',
    description: 'Connects to Telegram, handling the multi-step login process.',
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
        await client.sendCode({
            apiId: input.apiId,
            apiHash: input.apiHash,
        }, input.phoneNumber);
        return { step: 'code', session: client.session.save() as string };
    }
    
    if(input.phoneNumber && input.phoneCode) {
        try {
            await client.invoke(new (require('telegram/tl/functions/auth/SignIn'))({
                phoneNumber: input.phoneNumber,
                phoneCodeHash: (await client.sendCode({apiId: input.apiId, apiHash: input.apiHash}, input.phoneNumber)).phoneCodeHash,
                phoneCode: input.phoneCode
            }));
            return { step: 'connected', session: client.session.save() as string };
        } catch (err: any) {
            if (err.errorMessage === "SESSION_PASSWORD_NEEDED") {
                return { step: 'password', session: client.session.save() as string };
            }
        }
    }
    
    if (input.password) {
        await client.checkPassword(input.password);
        return { step: 'connected', session: client.session.save() as string };
    }
    
    return { step: 'phone', session: client.session.save() as string };
  }
);

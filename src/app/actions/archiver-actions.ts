
'use server';

import { TelegramClient } from 'telegram';
import { StringSession } from 'telegram/sessions';
import { z } from 'zod';
import type { JobConfig } from '@/app/page';
import { promises as fs } from 'fs';
import path from 'path';

/**
 * Defines the shape of the progress update object sent from the server.
 */
export type ProgressUpdate = {
  type: 'progress' | 'log' | 'error' | 'complete';
  message: string;
  progress?: number;
};

/**
 * Zod schema for validating the input to the `startArchiving` server action.
 */
const InputSchema = z.object({
  session: z.string(),
  config: z.object({
    channelId: z.string(),
    destinationPath: z.string(),
    dates: z.object({
      start: z.string().optional(),
      end: z.string().optional(),
    }),
    mediaTypes: z.object({
      videos: z.boolean(),
      photos: z.boolean(),
      documents: z.boolean(),
      audio: z.boolean(),
    }),
    overwrite: z.boolean(),
    concurrency: z.number(),
    speedLimitKb: z.number(),
  }),
});

// A Map to keep track of running archiving processes for each session.
// This is a simple in-memory solution to prevent multiple concurrent runs for the same user.
const runningProcesses = new Map<string, boolean>();

/**
 * Starts the media archiving process based on the provided job configuration.
 *
 * NOTE: This server action is designed to be long-running. It currently does not
 * support real-time progress streaming back to the client. The `onProgress` callback
 * is a placeholder for future enhancement. The client will poll or use another
 * mechanism to get status updates.
 *
 * @param input - The input containing the session string and job configuration.
 * @param onProgress - A callback function to report progress updates.
 * @returns A promise that resolves when the process is complete or rejects on error.
 */
export async function startArchiving(
  input: z.infer<typeof InputSchema>,
  onProgress: (update: ProgressUpdate) => void
): Promise<void> {
    const validatedInput = InputSchema.safeParse(input);
    if (!validatedInput.success) {
        const errorMsg = 'Invalid input to startArchiving.';
        console.error(errorMsg, validatedInput.error.errors);
        onProgress({ type: 'error', message: errorMsg });
        return;
    }
    
    const { session, config } = validatedInput.data;

    if (runningProcesses.get(session)) {
        onProgress({ type: 'error', message: 'An archiving process is already running for this session.' });
        return;
    }

    // --- Initialize Client ---
    // The API ID and Hash are not needed here as they are embedded in the session string.
    const client = new TelegramClient(new StringSession(session), 12345, "abcdef", {});

    try {
        runningProcesses.set(session, true);
        onProgress({ type: 'log', message: 'Connecting to Telegram...' });

        await client.connect();
        
        if (!await client.isUserAuthorized()) {
            onProgress({ type: 'error', message: 'Session expired or invalid. Please reconnect.' });
            return;
        }

        onProgress({ type: 'log', message: `Fetching channel: ${config.channelId}` });
        const channel = await client.getEntity(config.channelId);

        onProgress({ type: 'log', message: 'Starting to iterate through messages...' });
        
        const messages = await client.getMessages(channel, {
            limit: 100 // Example limit, you might want to make this configurable
        });

        const totalMessages = messages.length;
        let processedMessages = 0;

        for (const message of messages) {
            processedMessages++;
            let mediaDownloaded = false;
            
            // Check if the message contains media and if its type is selected for download.
            if (message.media) {
                 if (config.mediaTypes.photos && message.photo) {
                    onProgress({ type: 'log', message: `Found photo in message ${message.id}` });
                    mediaDownloaded = true;
                } else if (config.mediaTypes.videos && message.video) {
                    onProgress({ type: 'log', message: `Found video in message ${message.id}` });
                    mediaDownloaded = true;
                } else if (config.mediaTypes.documents && message.document) {
                     onProgress({ type: 'log', message: `Found document in message ${message.id}` });
                    mediaDownloaded = true;
                } else if (config.mediaTypes.audio && message.audio) {
                    onProgress({ type: 'log', message: `Found audio file in message ${message.id}` });
                    mediaDownloaded = true;
                }
            }

            if(mediaDownloaded) {
                // TODO: Implement actual file download and saving here.
                // For now, we just simulate a delay.
                await new Promise(resolve => setTimeout(resolve, 500)); 
            }

            const currentProgress = Math.round((processedMessages / totalMessages) * 100);
            onProgress({ type: 'progress', message: `Processed message ${processedMessages} of ${totalMessages}`, progress: currentProgress });
        }


        onProgress({ type: 'complete', message: 'Archiving process finished successfully.' });

    } catch (err: any) {
        const errorMsg = `An error occurred: ${err.message}`;
        console.error("Archiving Error:", err);
        onProgress({ type: 'error', message: errorMsg });
    } finally {
        if (client.connected) {
            await client.disconnect();
        }
        runningProcesses.delete(session);
        onProgress({ type: 'log', message: 'Process finished and disconnected.' });
    }
}

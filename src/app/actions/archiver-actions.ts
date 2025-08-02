
'use server';

import { TelegramClient } from 'telegram';
import { StringSession } from 'telegram/sessions';
import { z } from 'zod';
import type { JobConfig } from '@/app/page';

/**
 * Zod schema for validating the input to the `startArchiving` server action.
 */
const InputSchema = z.object({
  session: z.string(),
  config: z.object({
    channelId: z.string(),
    destinationPath: z.string(),
    dates: z.object({
      start: z.date().optional(),
      end: z.date().optional(),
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
const runningProcesses = new Map<string, boolean>();

/**
 * Starts the media archiving process based on the provided job configuration.
 *
 * NOTE: This is a long-running server action. It collects log messages and returns
 * them all at once upon completion. It does not currently support real-time streaming.
 *
 * @param input - The input containing the session string and job configuration.
 * @returns A promise that resolves to an array of log messages.
 */
export async function startArchiving(
  input: z.infer<typeof InputSchema>
): Promise<string[]> {
  const logs: string[] = [];

  const validatedInput = InputSchema.safeParse(input);
  if (!validatedInput.success) {
    const errorMsg = 'Invalid input to startArchiving.';
    console.error(errorMsg, validatedInput.error.errors);
    logs.push(`[Error] ${errorMsg}`);
    return logs;
  }

  const { session, config } = validatedInput.data;

  if (runningProcesses.get(session)) {
    logs.push('[Error] An archiving process is already running for this session.');
    return logs;
  }

  // NOTE: The API ID and Hash are not strictly needed here as they are embedded
  // in the session string, but the library requires placeholder values.
  const client = new TelegramClient(new StringSession(session), 12345, 'abcdef', {});

  try {
    runningProcesses.set(session, true);
    logs.push('Connecting to Telegram...');

    await client.connect();

    if (!(await client.isUserAuthorized())) {
      logs.push('[Error] Session expired or invalid. Please reconnect.');
      return logs;
    }

    logs.push(`Fetching channel: ${config.channelId}`);
    const channel = await client.getEntity(config.channelId);

    logs.push('Starting to iterate through messages...');

    // This is a placeholder. A real implementation would iterate through all messages,
    // handling pagination, respecting date ranges, etc.
    const messages = await client.getMessages(channel, {
      limit: 100,
    });

    const totalMessages = messages.length;
    let processedMessages = 0;
    let filesDownloaded = 0;

    for (const message of messages) {
      processedMessages++;
      let mediaFound = false;

      // Check if the message contains media and if its type is selected.
      if (message.media) {
        if (config.mediaTypes.photos && message.photo) {
          logs.push(`[Photo] Found in message ${message.id}. (Simulating download)`);
          mediaFound = true;
        } else if (config.mediaTypes.videos && message.video) {
          logs.push(`[Video] Found in message ${message.id}. (Simulating download)`);
          mediaFound = true;
        } else if (config.mediaTypes.documents && message.document) {
          logs.push(`[Document] Found in message ${message.id}. (Simulating download)`);
          mediaFound = true;
        } else if (config.mediaTypes.audio && message.audio) {
          logs.push(`[Audio] Found in message ${message.id}. (Simulating download)`);
          mediaFound = true;
        }
      }

      if (mediaFound) {
        filesDownloaded++;
        // TODO: Implement actual file download logic here using `client.downloadMedia`.
        // This includes saving the file to `config.destinationPath` and saving
        // `message.text` to a corresponding .txt file.
        await new Promise((resolve) => setTimeout(resolve, 500)); // Simulate download time
      }
    }

    logs.push(`Processed ${totalMessages} messages. Found and "downloaded" ${filesDownloaded} files.`);
    logs.push('Archiving process finished successfully.');
  } catch (err: any) {
    const errorMsg = `An error occurred during archiving: ${err.message}`;
    console.error('Archiving Error:', err);
    logs.push(`[Error] ${errorMsg}`);
  } finally {
    if (client.connected) {
      await client.disconnect();
    }
    runningProcesses.delete(session);
    logs.push('Process finished and disconnected.');
  }

  return logs;
}

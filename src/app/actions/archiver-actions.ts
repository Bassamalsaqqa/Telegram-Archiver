
'use server';

import { TelegramClient, Api } from 'telegram';
import { StringSession } from 'telegram/sessions';
import { z } from 'zod';
import fs from 'fs/promises';
import path from 'path';

/**
 * Zod schema for validating the input to the `startArchiving` server action.
 */
const InputSchema = z.object({
  session: z.string(),
  apiId: z.number(),
  apiHash: z.string(),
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
    maxMessages: z.number().optional().default(10000),
  }),
});

/**
 * Generates a descriptive filename for a given media message.
 * Appends appropriate extensions and uses message ID as a fallback.
 * @param message - The Telegram message object.
 * @param mediaType - The type of media ('Photo', 'Video', etc.).
 * @returns A generated filename string (e.g., "12345.jpg").
 */
function generateFileName(message: Api.Message, mediaType: string): string {
    const messageId = message.id;

    if (mediaType === 'Document' && message.document) {
        const doc = message.document as Api.Document;
        const fileNameAttr = doc.attributes.find(
            (attr): attr is Api.DocumentAttributeFilename => attr instanceof Api.DocumentAttributeFilename
        );
        if (fileNameAttr?.fileName) {
            return fileNameAttr.fileName;
        }
    }
    
    if (mediaType === 'Audio' && message.audio) {
         const audio = message.audio as Api.Audio;
         const fileNameAttr = audio.attributes.find(
             (attr): attr is Api.DocumentAttributeFilename => attr instanceof Api.DocumentAttributeFilename
         );
         if (fileNameAttr?.fileName) {
             return fileNameAttr.fileName;
         }
         return `${messageId}.mp3`;
    }

    if (mediaType === 'Video') {
        return `${messageId}.mp4`;
    }

    if (mediaType === 'Photo') {
        return `${messageId}.jpg`;
    }
    
    // Fallback for documents without a filename attribute
    const doc = message.document as Api.Document;
    const extension = doc?.mimeType?.split('/')[1] || 'bin';
    return `${messageId}.${extension}`;
}

/**
 * Sanitizes a string to be used as a valid directory name.
 * Allows Unicode characters but removes characters that are unsafe for file systems.
 * @param name - The input string.
 * @returns A sanitized string safe for use as a directory name.
 */
function sanitizeDirName(name: string): string {
    return name.replace(/[\\/:\*\?"<>\|]/g, '_');
}

/**
 * Downloads a specific piece of media from a message and saves it with metadata.
 * @param client - The connected TelegramClient instance.
 * @param message - The message containing the media.
 * @param mediaType - The type of media to download.
 * @param config - The job configuration.
 * @param logs - The array of log messages to append to.
 * @returns A boolean indicating whether the file was downloaded (true) or skipped (false).
 */
async function downloadMedia(
    client: TelegramClient,
    message: Api.Message,
    mediaType: 'Video' | 'Photo' | 'Document' | 'Audio',
    config: z.infer<typeof InputSchema>['config'],
    logs: string[]
): Promise<boolean> {
    const messageDate = new Date(message.date * 1000); // Telegram timestamp is in seconds
    const year = messageDate.getUTCFullYear();
    const month = (messageDate.getUTCMonth() + 1).toString().padStart(2, '0');
    const day = messageDate.getUTCDate().toString().padStart(2, '0');
    const sanitizedChannelId = sanitizeDirName(config.channelId);

    const dateBasedPath = path.join(config.destinationPath, sanitizedChannelId, year.toString(), month, day);
    await fs.mkdir(dateBasedPath, { recursive: true });
    
    const baseFileName = generateFileName(message, mediaType);
    const mediaFilePath = path.join(dateBasedPath, baseFileName);
    const metaFilePath = path.join(dateBasedPath, `${path.parse(baseFileName).name}.txt`);

    if (!config.overwrite) {
        try {
            await fs.access(mediaFilePath);
            logs.push(`[Skip] File already exists: ${baseFileName}`);
            return false;
        } catch (e) {
            // File does not exist, proceed to download.
        }
    }
    
    logs.push(`[${mediaType}] Found in message ${message.id}. Downloading ${baseFileName}...`);

    const fileBuffer = await client.downloadMedia(message, {
        // progressCallback can be used here in the future
    });

    if (fileBuffer) {
        // Save media file
        await fs.writeFile(mediaFilePath, fileBuffer);

        // Create and save metadata file
        const senderId = message.senderId?.toString() || 'N/A';
        const metadataContent = [
            `Message ID: ${message.id}`,
            `Date: ${messageDate.toISOString()}`,
            `Sender ID: ${senderId}`,
            `Text:`,
            message.text || ''
        ].join('\n');
        
        await fs.writeFile(metaFilePath, metadataContent, { encoding: 'utf-8' });

        return true;
    }
    return false;
}

/**
 * Starts the media archiving process based on the provided job configuration.
 * This server action connects to Telegram, iterates through messages with pagination,
 * downloads selected media types, and saves them to the server's filesystem.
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

  const { session, apiId, apiHash, config } = validatedInput.data;
  
  if (!config.mediaTypes.videos && !config.mediaTypes.photos && !config.mediaTypes.documents && !config.mediaTypes.audio) {
      logs.push('[Error] No media types selected. Please select at least one.');
      return logs;
  }
  
  const client = new TelegramClient(new StringSession(session), apiId, apiHash, {
      connectionRetries: 5,
  });

  try {
    logs.push('Connecting to Telegram...');
    await client.connect();
    logs.push('Connection successful.');

    if (!(await client.isUserAuthorized())) {
      logs.push('[Error] Session expired or invalid. Please reconnect.');
      return logs;
    }
    
    let channel;
    try {
        logs.push(`Fetching channel: ${config.channelId}`);
        channel = await client.getEntity(config.channelId);
        logs.push('Channel entity fetched successfully.');
    } catch (err: any) {
        const errorMsg = `Could not access channel "${config.channelId}". Please ensure the ID is correct and the channel is public or you are a member.`;
        console.error('GetEntity Error:', err);
        logs.push(`[Error] ${errorMsg}`);
        return logs;
    }

    logs.push('Starting to iterate through messages...');

    let offsetId = 0;
    let totalMessagesProcessed = 0;
    let filesDownloaded = 0;
    let filesSkipped = 0;
    const maxMessages = config.maxMessages || 10000;

    while (totalMessagesProcessed < maxMessages) {
        let messages;
        try {
            logs.push(`Fetching batch of messages (offset ID: ${offsetId})...`);
            messages = await client.getMessages(channel, {
                limit: 100,
                offsetId: offsetId,
                filter: new Api.InputMessagesFilterEmpty()
            });
            logs.push(`Fetched ${messages.length} messages.`);
        } catch(err: any) {
            logs.push(`[Error] Failed to fetch a batch of messages: ${err.message}`);
            break;
        }

        if (messages.length === 0) {
            logs.push('No more messages found.');
            break;
        }

        for (const message of messages) {
            totalMessagesProcessed++;
            offsetId = message.id;
            const messageDate = new Date(message.date * 1000);

            if (config.dates.start && messageDate < config.dates.start) {
                logs.push(`Reached start date limit. Stopping at message ${message.id}.`);
                totalMessagesProcessed = maxMessages; 
                break;
            }
            if (config.dates.end && messageDate > config.dates.end) continue;


            let downloaded = false;
            let mediaFound = false;

            if (config.mediaTypes.videos && message.video) {
                mediaFound = true;
                downloaded = await downloadMedia(client, message, 'Video', config, logs);
            } else if (config.mediaTypes.photos && message.photo) {
                mediaFound = true;
                downloaded = await downloadMedia(client, message, 'Photo', config, logs);
            } else if (config.mediaTypes.documents && message.document) {
                mediaFound = true;
                downloaded = await downloadMedia(client, message, 'Document', config, logs);
            } else if (config.mediaTypes.audio && message.audio) {
                mediaFound = true;
                downloaded = await downloadMedia(client, message, 'Audio', config, logs);
            }

            if (mediaFound) {
                if (downloaded) {
                    filesDownloaded++;
                } else {
                    filesSkipped++;
                }
            }
            if (totalMessagesProcessed >= maxMessages) break;
        }
        logs.push(`-- Processed ${totalMessagesProcessed} messages so far...`);
    }


    logs.push(`--- Archive Summary ---`);
    logs.push(`Processed ${totalMessagesProcessed} messages.`);
    logs.push(`Downloaded ${filesDownloaded} new files.`);
    logs.push(`Skipped ${filesSkipped} existing files.`);
    logs.push('-----------------------');
    logs.push('Archiving process finished successfully.');
  } catch (err: any) {
    const errorMsg = `An error occurred during archiving: ${err.message}`;
    console.error('Archiving Error:', err);
    logs.push(`[Error] ${errorMsg}`);
  } finally {
    if (client.connected) {
      await client.disconnect();
    }
    logs.push('Process finished and disconnected.');
  }

  return logs;
}

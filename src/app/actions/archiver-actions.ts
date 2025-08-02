
'use server';

import { TelegramClient } from 'telegram';
import { StringSession } from 'telegram/sessions';
import { z } from 'zod';
import { Api } from 'telegram';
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
  }),
});

// A Map to keep track of running archiving processes for each session.
const runningProcesses = new Map<string, boolean>();

/**
 * Checks if a given message contains a media type that the user has selected for download.
 * @param message - The Telegram message object.
 * @param mediaTypes - The user's selected media types from the job configuration.
 * @returns A string representing the type of media found, or null if no selected media is present.
 */
function getSelectedMediaType(message: Api.Message, mediaTypes: z.infer<typeof InputSchema>['config']['mediaTypes']): string | null {
    if (mediaTypes.photos && message.photo) return 'Photo';
    if (mediaTypes.videos && message.video) return 'Video';
    if (mediaTypes.documents && message.document) return 'Document';
    if (mediaTypes.audio && message.audio) return 'Audio';
    return null;
}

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
 * @param name - The input string.
 * @returns A sanitized string safe for use as a directory name.
 */
function sanitizeDirName(name: string): string {
    return name.replace(/[^a-z0-9_.-]/gi, '_');
}


/**
 * Starts the media archiving process based on the provided job configuration.
 * This server action connects to Telegram, iterates through messages, downloads selected media types,
 * and saves them to the server's filesystem along with their corresponding text captions.
 * The files are organized into a directory structure: destination/channel_id/year/month/day/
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

  if (runningProcesses.get(session)) {
    logs.push('[Error] An archiving process is already running for this session.');
    return logs;
  }
  
  const client = new TelegramClient(new StringSession(session), apiId, apiHash, {
      connectionRetries: 5,
  });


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
    const sanitizedChannelId = sanitizeDirName(config.channelId);


    logs.push('Starting to iterate through messages...');

    const messages = await client.getMessages(channel, {
      limit: 100, // TODO: Implement full pagination
      // NOTE: The library does not currently support date range filters directly
      // in getMessages. This would need to be handled by iterating and checking timestamps.
    });

    const totalMessages = messages.length;
    let processedMessages = 0;
    let filesDownloaded = 0;
    let filesSkipped = 0;

    for (const message of messages) {
      processedMessages++;
      const mediaType = getSelectedMediaType(message, config.mediaTypes);

      if (message.media && mediaType) {
        
        const messageDate = new Date(message.date * 1000); // Telegram timestamp is in seconds
        const year = messageDate.getUTCFullYear();
        const month = (messageDate.getUTCMonth() + 1).toString().padStart(2, '0');
        const day = messageDate.getUTCDate().toString().padStart(2, '0');

        const dateBasedPath = path.join(config.destinationPath, sanitizedChannelId, year.toString(), month, day);
        await fs.mkdir(dateBasedPath, { recursive: true });
        
        const baseFileName = generateFileName(message, mediaType);
        const mediaFilePath = path.join(dateBasedPath, baseFileName);
        const metaFilePath = path.join(dateBasedPath, `${path.parse(baseFileName).name}.txt`);

        if (!config.overwrite) {
          try {
            await fs.access(mediaFilePath);
            logs.push(`[Skip] File already exists: ${baseFileName}`);
            filesSkipped++;
            continue;
          } catch (e) {
            // File does not exist, proceed to download.
          }
        }
        
        logs.push(`[${mediaType}] Found in message ${message.id}. Downloading ${baseFileName}...`);

        const fileBuffer = await client.downloadMedia(message, {
            // progressCallback can be used in the future for real-time progress
        });

        if (fileBuffer) {
            await fs.writeFile(mediaFilePath, fileBuffer);

            if (message.text) {
                await fs.writeFile(metaFilePath, message.text);
            }
            filesDownloaded++;
        }
      }
    }

    logs.push(`--- Archive Summary ---`);
    logs.push(`Processed ${totalMessages} messages.`);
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
    runningProcesses.delete(session);
    logs.push('Process finished and disconnected.');
  }

  return logs;
}

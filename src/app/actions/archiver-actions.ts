
'use server';

import { TelegramClient, Api } from 'telegram';
import { StringSession } from 'telegram/sessions';
import { z } from 'zod';
import fs from 'fs/promises';
import path from 'path';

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

function generateFileName(message: Api.Message, mediaType: string): string {
  const messageId = message.id;
  if (mediaType === 'Document' && message.document) {
    const doc = message.document as Api.Document;
    const fileNameAttr = doc.attributes.find((attr): attr is Api.DocumentAttributeFilename => attr instanceof Api.DocumentAttributeFilename);
    if (fileNameAttr?.fileName) return fileNameAttr.fileName;
  }
  if (mediaType === 'Audio' && message.audio) {
    const audio = message.audio as Api.Audio;
    const fileNameAttr = audio.attributes.find((attr): attr is Api.DocumentAttributeFilename => attr instanceof Api.DocumentAttributeFilename);
    if (fileNameAttr?.fileName) return fileNameAttr.fileName;
    return `${messageId}.mp3`;
  }
  if (mediaType === 'Video') return `${messageId}.mp4`;
  if (mediaType === 'Photo') return `${messageId}.jpg`;
  const doc = message.document as Api.Document;
  const extension = doc?.mimeType?.split('/')[1] || 'bin';
  return `${messageId}.${extension}`;
}

function sanitizeDirName(name: string): string {
  return name.replace(/[\\/:*?"<>|]/g, '_');
}

async function downloadMedia(client: TelegramClient, message: Api.Message, mediaType: 'Video' | 'Photo' | 'Document' | 'Audio', config: z.infer<typeof InputSchema>['config'], logs: string[]): Promise<boolean> {
  const messageDate = new Date(message.date * 1000);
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
      return false; // File exists, indicate skip
    } catch {}
  }
  
  logs.push(`[${mediaType}] Found in message ${message.id}. Downloading ${baseFileName}...`);
  try {
    const fileBuffer = await client.downloadMedia(message);
    if (fileBuffer) {
      await fs.writeFile(mediaFilePath, fileBuffer);
      const senderId = message.senderId?.toString() || 'N/A';
      const metadataContent = [`Message ID: ${message.id}`, `Date: ${messageDate.toISOString()}`, `Sender ID: ${senderId}`, `Text:`, message.text || ''].join('\n');
      await fs.writeFile(metaFilePath, metadataContent, { encoding: 'utf-8' });
      return true; // Download successful
    } else {
      logs.push(`[Error] No file buffer for message ${message.id}`);
    }
  } catch (err: any) {
    logs.push(`[Error] Failed to download media from message ${message.id}: ${err.message}`);
  }
  return false; // Download failed or was skipped
}

export async function startArchiving(input: z.infer<typeof InputSchema>): Promise<string[]> {
  const logs: string[] = [];
  const validatedInput = InputSchema.safeParse(input);
  if (!validatedInput.success) {
    const errorMsg = 'Invalid input to startArchiving.';
    console.error(errorMsg, validatedInput.error.errors);
    logs.push(`[Error] ${errorMsg}`);
    return logs;
  }

  const { session, apiId, apiHash, config } = validatedInput.data;
  
  if (!Object.values(config.mediaTypes).some(Boolean)) {
    logs.push('[Error] No media types selected. Please select at least one.');
    return logs;
  }

  const client = new TelegramClient(new StringSession(session), apiId, apiHash, { connectionRetries: 5 });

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
      const errorMsg = `Could not access channel "${config.channelId}". This could be due to an invalid name, or it might be a private channel. Please check the channel ID and your permissions. Full error: ${err.message}`;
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
          filter: new Api.InputMessagesFilterEmpty(),
        });
        logs.push(`Fetched ${messages.length} messages in this batch.`);
      } catch (err: any) {
        logs.push(`[Error] Failed to fetch a batch of messages: ${err.message}`);
        break; 
      }
      
      if (!messages.length) {
        logs.push('No more messages found in the channel.');
        break;
      }
      
      let batchHasMedia = false;
      for (const message of messages) {
        offsetId = message.id;
        totalMessagesProcessed++;
        
        const messageDate = new Date(message.date * 1000);
        if (config.dates.start && messageDate < config.dates.start) {
          logs.push(`Reached start date limit at message ${message.id}. Stopping.`);
          totalMessagesProcessed = maxMessages; // Force outer loop to terminate
          break;
        }
        if (config.dates.end && messageDate > config.dates.end) {
          continue;
        }

        let downloaded = false;
        if (config.mediaTypes.videos && message.video) {
          downloaded = await downloadMedia(client, message, 'Video', config, logs);
          batchHasMedia = true;
        } else if (config.mediaTypes.photos && message.photo) {
          downloaded = await downloadMedia(client, message, 'Photo', config, logs);
          batchHasMedia = true;
        } else if (config.mediaTypes.documents && message.document) {
          downloaded = await downloadMedia(client, message, 'Document', config, logs);
          batchHasMedia = true;
        } else if (config.mediaTypes.audio && message.audio) {
          downloaded = await downloadMedia(client, message, 'Audio', config, logs);
          batchHasMedia = true;
        }

        if (downloaded) {
          filesDownloaded++;
        } else if(batchHasMedia) {
           filesSkipped++;
        }

        if (totalMessagesProcessed >= maxMessages) {
            logs.push(`Reached max message limit of ${maxMessages}.`);
            break;
        }
      }
      logs.push(`-- Processed ${totalMessagesProcessed} messages so far.`);
    }

    logs.push(`--- Archive Summary ---`);
    logs.push(`Total messages processed: ${totalMessagesProcessed}`);
    logs.push(`Files downloaded: ${filesDownloaded}`);
    logs.push(`Files skipped (already exist): ${filesSkipped}`);
    logs.push('Archiving finished successfully.');

  } catch (err: any) {
    const errorMsg = `A fatal, unexpected error occurred during the archiving process: ${err.message}`;
    logs.push(`[Fatal] ${errorMsg}`);
  } finally {
    if (client.connected) {
      await client.disconnect();
    }
    logs.push('Disconnected from Telegram.');
  }
  return logs;
}

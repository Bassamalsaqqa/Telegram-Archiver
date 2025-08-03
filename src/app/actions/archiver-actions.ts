
'use server';

import { TelegramClient, Api } from 'telegram';
import { StringSession } from 'telegram/sessions';
import { z } from 'zod';
import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';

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
    resume: z.boolean().optional().default(true),
  }),
});

type Checkpoint = {
  lastProcessedId: number;
  totalMessagesProcessed: number;
  filesDownloaded: number;
  filesSkipped: number;
  startTime: string;
  lastUpdatedTime: string;
  configHash: string;
};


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
      return false; 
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
      logs.push(`[Success] Downloaded ${baseFileName}`);
      return true;
    } else {
      logs.push(`[Error] No file buffer for message ${message.id}`);
    }
  } catch (err: any) {
    logs.push(`[Error] Failed to download media from message ${message.id}: ${err.message}`);
  }
  return false; 
}

export async function startArchiving(input: z.infer<typeof InputSchema>): Promise<string[]> {
  const logs: string[] = [`[${new Date().toISOString()}] Archiving process started.`];
  const validatedInput = InputSchema.safeParse(input);
  if (!validatedInput.success) {
    const errorMsg = '[Fatal] Invalid input provided to startArchiving.';
    console.error(errorMsg, validatedInput.error.errors);
    logs.push(errorMsg);
    return logs;
  }

  const { session, apiId, apiHash, config } = validatedInput.data;
  logs.push(`[Debug] Input validated. Config: ${JSON.stringify(config)}`);
  
  if (!Object.values(config.mediaTypes).some(Boolean)) {
    logs.push('[Error] No media types selected. Please select at least one.');
    return logs;
  }

  const client = new TelegramClient(new StringSession(session), apiId, apiHash, { connectionRetries: 5 });

  const sanitizedChannelId = sanitizeDirName(config.channelId);
  const channelDownloadPath = path.join(config.destinationPath, sanitizedChannelId);
  await fs.mkdir(channelDownloadPath, { recursive: true });
  const checkpointPath = path.join(channelDownloadPath, 'checkpoint.json');
  const configHash = crypto.createHash('md5').update(JSON.stringify(config.mediaTypes) + JSON.stringify(config.dates)).digest('hex');

  let offsetId = 0;
  let totalMessagesProcessed = 0;
  let filesDownloaded = 0;
  let filesSkipped = 0;
  const startTime = new Date().toISOString();

  if (config.resume) {
    try {
      const checkpointData = await fs.readFile(checkpointPath, 'utf-8');
      const checkpoint: Checkpoint = JSON.parse(checkpointData);
      if (checkpoint.configHash === configHash) {
        logs.push(`[Info] Resuming from checkpoint. Last processed ID: ${checkpoint.lastProcessedId}`);
        offsetId = checkpoint.lastProcessedId;
        totalMessagesProcessed = checkpoint.totalMessagesProcessed;
        filesDownloaded = checkpoint.filesDownloaded;
        filesSkipped = checkpoint.filesSkipped;
      } else {
        logs.push('[Info] Config changed. Starting a fresh archive.');
      }
    } catch (err) {
      logs.push('[Info] No valid checkpoint found. Starting a fresh archive.');
    }
  }


  const saveCheckpoint = async () => {
    const checkpoint: Checkpoint = {
      lastProcessedId: offsetId,
      totalMessagesProcessed,
      filesDownloaded,
      filesSkipped,
      startTime,
      lastUpdatedTime: new Date().toISOString(),
      configHash
    };
    await fs.writeFile(checkpointPath, JSON.stringify(checkpoint, null, 2), 'utf-8');
    logs.push(`[Checkpoint] Progress saved. Last ID: ${offsetId}`);
  };


  try {
    logs.push('Connecting to Telegram...');
    await client.connect();
    logs.push('Connection successful.');

    logs.push('Checking authorization...');
    if (!(await client.isUserAuthorized())) {
      logs.push('[Fatal] Session expired or invalid. Please reconnect.');
      return logs;
    }
    logs.push('User is authorized.');

    let channel;
    try {
      logs.push(`Fetching entity for channel: ${config.channelId}`);
      channel = await client.getEntity(config.channelId);
      logs.push(`Channel entity fetched successfully: ${JSON.stringify((channel as any).title)}`);
    } catch (err: any) {
      const errorMsg = `[Fatal] Could not access channel "${config.channelId}". Error: ${err.message}`;
      logs.push(errorMsg);
      return logs;
    }

    logs.push('Starting to iterate through messages...');
    const maxMessages = config.maxMessages || 10000;

    while (totalMessagesProcessed < maxMessages) {
      let messages: Api.Message[];
      try {
        logs.push(`Fetching batch of messages (offset ID: ${offsetId})...`);
        messages = await client.getMessages(channel, {
          limit: 20, 
          offsetId: offsetId,
        }) as Api.Message[];
        logs.push(`Fetched ${messages.length} messages in this batch.`);
      } catch (err: any) {
        logs.push(`[Fatal] Failed to fetch a batch of messages: ${err.message}`);
        break; 
      }
      
      if (!messages.length) {
        logs.push('No more messages found in the channel.');
        break;
      }
      
      for (const message of messages) {
        if (!message) continue;
        offsetId = message.id;
        
        const messageDate = new Date(message.date * 1000);
        if (config.dates.start && messageDate < config.dates.start) {
          logs.push(`Reached start date limit at message ${message.id}. Stopping.`);
          totalMessagesProcessed = maxMessages; 
          break;
        }
        if (config.dates.end && messageDate > config.dates.end) {
          continue;
        }

        totalMessagesProcessed++;
        let downloadedInLoop = false;
        let mediaFoundInMessage = false;

        if (config.mediaTypes.videos && message.video) {
            mediaFoundInMessage = true;
            downloadedInLoop = await downloadMedia(client, message, 'Video', config, logs);
        } else if (config.mediaTypes.photos && message.photo) {
            mediaFoundInMessage = true;
            downloadedInLoop = await downloadMedia(client, message, 'Photo', config, logs);
        } else if (config.mediaTypes.documents && message.document) {
            mediaFoundInMessage = true;
            downloadedInLoop = await downloadMedia(client, message, 'Document', config, logs);
        } else if (config.mediaTypes.audio && message.audio) {
            mediaFoundInMessage = true;
            downloadedInLoop = await downloadMedia(client, message, 'Audio', config, logs);
        }

        if (mediaFoundInMessage) {
            if (downloadedInLoop) {
                filesDownloaded++;
            } else {
                filesSkipped++;
            }
        }
        
        if (totalMessagesProcessed >= maxMessages) {
            logs.push(`Reached max message limit of ${maxMessages}.`);
            break;
        }
      }
      if (totalMessagesProcessed >= maxMessages) {
        break;
      }
      logs.push(`-- Processed ${totalMessagesProcessed} messages so far.`);
      await saveCheckpoint(); // Save after each batch
    }

    logs.push(`--- Archive Summary ---`);
    logs.push(`Total messages processed: ${totalMessagesProcessed}`);
    logs.push(`Files downloaded: ${filesDownloaded}`);
    logs.push(`Files skipped (already exist): ${filesSkipped}`);
    logs.push('Archiving finished successfully.');
    await saveCheckpoint(); // Final save

  } catch (err: any) {
    const errorMsg = `[Fatal] A fatal, unexpected error occurred during the archiving process.`;
    logs.push(errorMsg);
    logs.push(`Error Message: ${err.message}`);
    logs.push(`Error Stack: ${err.stack}`);
    console.error(errorMsg, err);
  } finally {
    if (client.connected) {
      await client.disconnect();
    }
    logs.push(`[${new Date().toISOString()}] Disconnected from Telegram.`);
  }
  return logs;
}

    
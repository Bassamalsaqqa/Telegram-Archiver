
"use client";

import React, { useEffect, useRef, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import type { JobConfig, ArchivingStatus } from '@/app/page';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Label } from '@/components/ui/label';
import { Play, StopCircle, CheckCircle, XCircle, LoaderCircle } from 'lucide-react';
import { startArchiving, type ProgressUpdate } from '@/app/actions/archiver-actions';

/** Props for the ExecuteCard component. */
interface ExecuteCardProps {
  /** The Telegram session string. */
  session: string;
  /** The current job configuration. */
  config: JobConfig;
  /** Whether the card's controls should be disabled. */
  disabled: boolean;
  /** The current status of the archiving process. */
  status: ArchivingStatus;
  /** Function to update the archiving status. */
  setStatus: Dispatch<SetStateAction<ArchivingStatus>>;
  /** The current progress of the archiving job (0-100). */
  progress: number;
  /** Function to update the progress. */
  setProgress: Dispatch<SetStateAction<number>>;
  /** The array of log messages. */
  logs: string[];
  /** Function to update the log messages. */
  setLogs: Dispatch<SetStateAction<string[]>>;
}

/**
 * A UI component for starting, stopping, and monitoring the archiving process.
 * It displays the current status, a progress bar, and a live activity log.
 * It communicates with a server action to perform the actual archiving.
 */
export default function ExecuteCard({ session, disabled, config, status, setStatus, progress, setProgress, logs, setLogs }: ExecuteCardProps) {
  // A ref to track if the stop process was initiated by the user.
  const stopInitiated = useRef(false);

  // Ref to the log container for auto-scrolling.
  const logContainerRef = useRef<HTMLDivElement>(null);

  // Effect to automatically scroll the log view to the bottom when new logs are added.
  useEffect(() => {
    const scrollViewport = logContainerRef.current?.querySelector('div');
    if (scrollViewport) {
      scrollViewport.scrollTop = scrollViewport.scrollHeight;
    }
  }, [logs]);

  /**
   * Handles progress updates from the server action.
   * @param update - The progress update object from the server.
   */
  const handleProgress = (update: ProgressUpdate) => {
    if (update.message) {
      setLogs(prev => [...prev, update.message]);
    }
    if (update.progress !== undefined) {
      setProgress(update.progress);
    }
    if (update.type === 'error') {
      setStatus('error');
    }
    if (update.type === 'complete') {
      setStatus('success');
      setProgress(100);
    }
  };
  
  /**
   * Starts the archiving process by calling the server action.
   */
  const handleStartArchiving = async () => {
    if (!config.channelId || !config.destinationPath) {
      setLogs(prev => [...prev, '[Error] Channel ID and Destination Path are required to start.']);
      return;
    }
    
    setStatus('running');
    setProgress(0);
    setLogs([`Starting archive for ${config.channelId}...`]);
    stopInitiated.current = false;

    try {
      // The server action is not awaited here, as it's a long-running process.
      // Progress is handled by the callback.
      await startArchiving({ session, config }, (update) => {
          // If user clicked "Stop", we ignore further updates from the server.
          if (stopInitiated.current) return;
          handleProgress(update)
      });
    } catch (e: any) {
        setLogs(prev => [...prev, `[Fatal] Failed to start archiving process: ${e.message}`]);
        setStatus('error');
    }
  };

  /**
   * Stops the archiving process.
   * NOTE: This is a client-side stop. The server process might continue running
   * until it completes or times out. A more robust implementation would involve
   * a separate server action to signal the running process to terminate.
   */
  const stopArchiving = () => {
    stopInitiated.current = true;
    setStatus('stopped');
    setLogs(prev => [...prev, 'Process stopped by user. Further updates will be ignored.']);
  };

  /**
   * Returns a JSX element with an icon and text for the current archiving status.
   */
  const getStatusDisplay = () => {
    switch (status) {
      case 'running':
        return <span className="flex items-center gap-2 text-blue-500"><LoaderCircle className="animate-spin"/> In Progress</span>
      case 'success':
        return <span className="flex items-center gap-2 text-green-500"><CheckCircle /> Success</span>
      case 'stopped':
        return <span className="flex items-center gap-2 text-yellow-500"><StopCircle /> Stopped</span>
      case 'error':
        return <span className="flex items-center gap-2 text-destructive"><XCircle /> Error</span>
      case 'idle':
      default:
        return <span className="text-muted-foreground">Idle</span>
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Execute & Monitor</CardTitle>
        <CardDescription>Start the archiving process and monitor its progress in real-time.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <Label className="text-sm font-medium">Live Monitoring</Label>
          <div className="mt-2 space-y-2">
            <div className="flex justify-between items-center">
              <span className="text-sm">Status: {getStatusDisplay()}</span>
              <span className="text-sm font-mono">{progress}%</span>
            </div>
            <Progress value={progress} aria-label="Archiving progress" />
          </div>
        </div>
        <div>
          <Label htmlFor="activity-log" className="text-sm font-medium">Activity Log</Label>
          <ScrollArea ref={logContainerRef} className="h-48 w-full rounded-md border mt-2">
            <div className="p-4 text-sm font-mono">
              {logs.map((log, i) => (
                <div key={i}>{log}</div>
              ))}
            </div>
          </ScrollArea>
        </div>
      </CardContent>
      <CardFooter className="gap-4">
        <Button onClick={handleStartArchiving} disabled={disabled || status === 'running'} className="w-full"><Play /> Start Archiving</Button>
        <Button onClick={stopArchiving} disabled={status !== 'running'} variant="destructive" className="w-full"><StopCircle /> Stop Process</Button>
      </CardFooter>
    </Card>
  );
}

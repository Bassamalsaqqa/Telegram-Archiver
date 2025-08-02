
"use client";

import React, { useEffect, useRef, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import type { JobConfig, ArchivingStatus } from '@/app/page';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Label } from '@/components/ui/label';
import { Play, StopCircle, CheckCircle, XCircle, LoaderCircle, Hourglass } from 'lucide-react';
import { startArchiving } from '@/app/actions/archiver-actions';
import { useToast } from '@/hooks/use-toast';

/**
 * Props for the ExecuteCard component.
 * @param session The Telegram session string.
 * @param config The current job configuration.
 * @param disabled Whether the card's controls should be disabled.
 * @param status The current status of the archiving process.
 * @param setStatus Function to update the archiving status.
 * @param progress The current progress of the archiving job (0-100).
 * @param setProgress Function to update the progress.
 * @param logs The array of log messages.
 * @param setLogs Function to update the log messages.
 */
interface ExecuteCardProps {
  session: string;
  apiId: string;
  apiHash: string;
  config: JobConfig;
  disabled: boolean;
  status: ArchivingStatus;
  setStatus: Dispatch<SetStateAction<ArchivingStatus>>;
  progress: number;
  setProgress: Dispatch<SetStateAction<number>>;
  logs: string[];
  setLogs: Dispatch<SetStateAction<string[]>>;
}

/**
 * A UI component for starting, stopping, and monitoring the archiving process.
 * It displays the current status, a progress bar, and a live activity log.
 * It communicates with a server action to perform the actual archiving.
 */
export default function ExecuteCard({ session, apiId, apiHash, disabled, config, status, setStatus, progress, setProgress, logs, setLogs }: ExecuteCardProps) {
  const { toast } = useToast();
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
   * Starts the archiving process by calling the server action.
   * This function now awaits the server action and updates the logs with the
   * results all at once.
   */
  const handleStartArchiving = async () => {
    if (!config.channelId || !config.destinationPath) {
      toast({
        variant: "destructive",
        title: "Missing Configuration",
        description: "Channel ID and Destination Path are required.",
      });
      return;
    }
     if (!apiId || !apiHash) {
      toast({
        variant: "destructive",
        title: "Missing Credentials",
        description: "API ID and Hash are missing. Please reconnect.",
      });
      return;
    }

    setStatus('running');
    setProgress(50); // Use an indeterminate progress state
    setLogs([`Starting archive for ${config.channelId}... This may take a while.`]);

    try {
      const resultLogs = await startArchiving({ session, apiId: parseInt(apiId), apiHash, config });
      setLogs(prev => [...prev, ...resultLogs]);

      // Determine final status based on the logs from the server
      const hasError = resultLogs.some(log => log.toLowerCase().includes('[error]'));
      if (hasError) {
        setStatus('error');
        setProgress(0);
      } else {
        setStatus('success');
        setProgress(100);
      }
    } catch (e: any) {
      const errorMessage = `[Fatal] Failed to start archiving process: ${e.message}`;
      setLogs(prev => [...prev, errorMessage]);
      setStatus('error');
      setProgress(0);
      toast({
        variant: "destructive",
        title: "Execution Error",
        description: "The server action failed unexpectedly. Check the activity log.",
      });
    }
  };

  /**
   * Stops the archiving process.
   * NOTE: This is currently a client-side only "stop". Because the server action
   * runs to completion, this button primarily serves to reset the UI state. A more
   * robust implementation would require a mechanism to cancel the server process.
   */
  const stopArchiving = () => {
    setStatus('stopped');
    setProgress(0);
    setLogs(prev => [...prev, 'UI reset by user. Note: The server process may still be running.']);
    toast({
        title: "Process Stopped",
        description: "The interface has been reset.",
    });
  };

  /**
   * Returns a JSX element with an icon and text for the current archiving status.
   */
  const getStatusDisplay = () => {
    switch (status) {
      case 'running':
        return <span className="flex items-center gap-2 text-blue-500"><LoaderCircle className="animate-spin"/> In Progress...</span>;
      case 'success':
        return <span className="flex items-center gap-2 text-green-500"><CheckCircle /> Success</span>;
      case 'stopped':
        return <span className="flex items-center gap-2 text-yellow-500"><StopCircle /> Stopped</span>;
      case 'error':
        return <span className="flex items-center gap-2 text-destructive"><XCircle /> Error</span>;
      case 'idle':
      default:
        return <span className="text-muted-foreground">Idle</span>;
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Execute & Monitor</CardTitle>
        <CardDescription>Start the archiving process and monitor its progress.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <Label className="text-sm font-medium">Monitoring</Label>
          <div className="mt-2 space-y-2">
            <div className="flex justify-between items-center">
              <span className="text-sm">Status: {getStatusDisplay()}</span>
              <span className="text-sm font-mono">{status === 'running' ? '' : `${progress}%`}</span>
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
        <Button onClick={stopArchiving} disabled={status !== 'running'} variant="outline" className="w-full"><StopCircle /> Stop / Reset</Button>
      </CardFooter>
    </Card>
  );
}

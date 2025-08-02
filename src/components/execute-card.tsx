
"use client";

import React, { useEffect, useRef } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import type { JobConfig, ArchivingStatus } from '@/app/page';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Label } from '@/components/ui/label';
import { Play, StopCircle, CheckCircle, XCircle, LoaderCircle } from 'lucide-react';

/** Props for the ExecuteCard component. */
interface ExecuteCardProps {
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
 * NOTE: The current implementation uses a simulated progress timer and does not
 * yet perform a real archiving operation.
 */
export default function ExecuteCard({ disabled, config, status, setStatus, progress, setProgress, logs, setLogs }: ExecuteCardProps) {
  // Ref to hold the interval ID for the simulated progress.
  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  // Ref to the log container for auto-scrolling.
  const logContainerRef = useRef<HTMLDivElement>(null);

  // Effect to automatically scroll the log view to the bottom when new logs are added.
  useEffect(() => {
    if (logContainerRef.current) {
      const scrollElement = logContainerRef.current.parentElement?.parentElement;
      if (scrollElement) {
        scrollElement.scrollTop = scrollElement.scrollHeight;
      }
    }
  }, [logs]);
  
  /**
   * Starts the (currently simulated) archiving process.
   * It validates required inputs and kicks off a timer to update progress.
   */
  const startArchiving = () => {
    if (!config.channelId || !config.destinationPath) {
      setLogs(prev => [...prev, '[Error] Channel ID and Destination Path are required to start.']);
      return;
    }
    
    setStatus('running');
    setProgress(0);
    setLogs([`Starting archive for ${config.channelId}...`]);

    // ** SIMULATION LOGIC **
    // This will be replaced with real progress updates from the server.
    intervalRef.current = setInterval(() => {
      setProgress(prev => {
        if (prev >= 100) {
          if (intervalRef.current) clearInterval(intervalRef.current);
          setStatus('success');
          setLogs(prevLogs => [...prevLogs, 'Archiving complete!']);
          return 100;
        }
        const newProgress = prev + 10;
        setLogs(prevLogs => [...prevLogs, `Downloading media... (${newProgress}%)`]);
        return newProgress;
      });
    }, 1000);
  };

  /**
   * Stops the archiving process.
   */
  const stopArchiving = () => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    setStatus('stopped');
    setLogs(prev => [...prev, 'Process stopped by user.']);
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
        <Button onClick={startArchiving} disabled={disabled || status === 'running'} className="w-full"><Play /> Start Archiving</Button>
        <Button onClick={stopArchiving} disabled={status !== 'running'} variant="destructive" className="w-full"><StopCircle /> Stop Process</Button>
      </CardFooter>
    </Card>
  );
}

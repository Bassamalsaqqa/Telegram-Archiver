
"use client";

import React, { useState, useEffect } from 'react';
import Header from '@/components/header';
import Footer from '@/components/footer';
import ConnectionCard from '@/components/connection-card';
import JobConfigCard from '@/components/job-config-card';
import PerformanceCard from '@/components/performance-card';
import ExecuteCard from '@/components/execute-card';

/**
 * Type definition for the connection status.
 * - `disconnected`: Not connected.
 * - `connecting`: In the process of connecting (may involve multiple steps).
 * - `connected`: Successfully connected to Telegram.
 * - `error`: An error occurred during connection.
 */
export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error';

/**
 * Type definition for the archiving process status.
 * - `idle`: Waiting for user to start the process.
 * - `running`: Archiving is currently in progress.
 * - `stopped`: The process was manually stopped by the user.
 * - `success`: The archiving process completed successfully.
 * - `error`: An error occurred during archiving.
 */
export type ArchivingStatus = 'idle' | 'running' | 'stopped' | 'success' | 'error';

/**
 * Interface defining the entire configuration for an archiving job.
 * This state is managed by the main page and passed down to child components.
 */
export interface JobConfig {
  channelId: string;
  destinationPath: string;
  dates: {
    start?: Date;
    end?: Date;
  };
  mediaTypes: {
    videos: boolean;
    photos: boolean;
    documents: boolean;
    audio: boolean;
  };
  overwrite: boolean;
  concurrency: number;
  speedLimitKb: number;
  maxMessages?: number;
  resume?: boolean;
}

/**
 * The main page component for the Tele-Archiver application.
 * It manages the overall state and orchestrates the different UI components.
 */
export default function Home() {
  // State for the Telegram connection status.
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('disconnected');
  // State for the user's phone number, displayed on the connection card.
  const [phoneNumber, setPhoneNumber] = useState<string>('');
  // State for the active Telegram session string.
  const [session, setSession] = useState('');
  // State for the API credentials.
  const [apiId, setApiId] = useState('');
  const [apiHash, setApiHash] = useState('');
  
  // State for the job configuration, editable by the user.
  const [jobConfig, setJobConfig] = useState<JobConfig>({
    channelId: '',
    destinationPath: '/tmp/downloads',
    dates: {
      start: undefined,
      end: undefined,
    },
    mediaTypes: {
      videos: true,
      photos: false,
      documents: false,
      audio: false,
    },
    overwrite: false,
    concurrency: 5,
    speedLimitKb: 0,
    maxMessages: 10000,
    resume: true,
  });

  // State for the archiving process.
  const [archivingStatus, setArchivingStatus] = useState<ArchivingStatus>('idle');
  // State for the progress of the archiving job (0-100).
  const [progress, setProgress] = useState(0);
  // State for the activity log messages displayed to the user.
  const [logs, setLogs] = useState<string[]>(['Welcome to Tele আর্কাইভ! Please connect to start.']);
  
  const isConnected = connectionStatus === 'connected';

  // Effect to reset the UI and logs if the connection is lost.
  useEffect(() => {
    if (!isConnected && archivingStatus !== 'idle') {
      const message = 'Connection lost. Please reconnect.';
       if (logs[logs.length - 1] !== message) {
            setLogs(prev => [...prev, message]);
       }
      setArchivingStatus('idle');
      setProgress(0);
    }
  }, [isConnected, logs, archivingStatus]);

  return (
    <div className="flex min-h-screen flex-col bg-background font-body text-foreground">
      <Header />
      <main className="flex-1 p-4 sm:p-6 md:p-8">
        <div className="mx-auto max-w-7xl space-y-8">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
            {/* Left Column: Connection */}
            <div className="lg:col-span-1 space-y-8">
              <ConnectionCard
                status={connectionStatus}
                setStatus={setConnectionStatus}
                phoneNumber={phoneNumber}
                setPhoneNumber={setPhoneNumber}
                session={session}
                setSession={setSession}
                logs={logs}
                setLogs={setLogs}
                apiId={apiId}
                setApiId={setApiId}
                apiHash={apiHash}
                setApiHash={setApiHash}
              />
            </div>
            {/* Right Column: Configuration and Execution */}
            <div className="lg:col-span-2 space-y-8">
              <JobConfigCard
                config={jobConfig}
                setConfig={setJobConfig}
                disabled={!isConnected || archivingStatus === 'running'}
              />
              <PerformanceCard
                config={jobConfig}
                setConfig={setJobConfig}
                disabled={!isConnected || archivingStatus === 'running'}
              />
              <ExecuteCard
                session={session}
                apiId={apiId}
                apiHash={apiHash}
                config={jobConfig}
                disabled={!isConnected}
                status={archivingStatus}
                setStatus={setArchivingStatus}
                progress={progress}
                setProgress={setProgress}
                logs={logs}
                setLogs={setLogs}
              />
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}

    
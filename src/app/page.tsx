"use client";

import React, { useState, useEffect } from 'react';
import Header from '@/components/header';
import Footer from '@/components/footer';
import ConnectionCard from '@/components/connection-card';
import JobConfigCard from '@/components/job-config-card';
import PerformanceCard from '@/components/performance-card';
import ExecuteCard from '@/components/execute-card';

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error';
export type ArchivingStatus = 'idle' | 'running' | 'stopped' | 'success' | 'error';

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
}

export default function Home() {
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('disconnected');
  const [phoneNumber, setPhoneNumber] = useState<string>('');
  
  const [jobConfig, setJobConfig] = useState<JobConfig>({
    channelId: '',
    destinationPath: '/downloads',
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
  });

  const [archivingStatus, setArchivingStatus] = useState<ArchivingStatus>('idle');
  const [progress, setProgress] = useState(0);
  const [logs, setLogs] = useState<string[]>(['Welcome to Tele আর্কাইভ! Please connect to start.']);
  
  const isConnected = connectionStatus === 'connected';

  // Effect to clear logs when connection is lost
  useEffect(() => {
    if (!isConnected) {
      setLogs(['Connection lost. Please reconnect.']);
      setArchivingStatus('idle');
      setProgress(0);
    }
  }, [isConnected]);

  return (
    <div className="flex min-h-screen flex-col bg-background font-body text-foreground">
      <Header />
      <main className="flex-1 p-4 sm:p-6 md:p-8">
        <div className="mx-auto max-w-7xl space-y-8">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
            <div className="lg:col-span-1 space-y-8">
              <ConnectionCard
                status={connectionStatus}
                setStatus={setConnectionStatus}
                phoneNumber={phoneNumber}
                setPhoneNumber={setPhoneNumber}
                logs={logs}
                setLogs={setLogs}
              />
            </div>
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

"use client";

import React, { useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { LogIn, LogOut, Wifi, WifiOff, LoaderCircle } from 'lucide-react';
import type { ConnectionStatus } from '@/app/page';

type LoginStep = 'credentials' | 'phone' | 'code' | 'password';

interface ConnectionCardProps {
  status: ConnectionStatus;
  setStatus: Dispatch<SetStateAction<ConnectionStatus>>;
  phoneNumber: string;
  setPhoneNumber: Dispatch<SetStateAction<string>>;
  setLogs: Dispatch<SetStateAction<string[]>>;
}

export default function ConnectionCard({ status, setStatus, phoneNumber, setPhoneNumber, setLogs }: ConnectionCardProps) {
  const [loginStep, setLoginStep] = useState<LoginStep>('credentials');
  const [apiId, setApiId] = useState('');
  const [apiHash, setApiHash] = useState('');
  
  const handleConnect = () => {
    if (!apiId || !apiHash) {
      setLogs(prev => [...prev, '[Error] API ID and API Hash are required.']);
      return;
    }
    setStatus('connecting');
    setLogs(prev => [...prev, 'Attempting to connect...']);
    setLoginStep('phone');
  };

  const handlePhoneSubmit = () => {
    if (!phoneNumber) {
      setLogs(prev => [...prev, '[Error] Phone number is required.']);
      return;
    }
    setLogs(prev => [...prev, 'Phone number submitted. Awaiting code...']);
    setLoginStep('code');
  };
  
  const handleCodeSubmit = () => {
    setLogs(prev => [...prev, 'Verification code accepted.']);
    // Simulate successful login
    setTimeout(() => {
      setStatus('connected');
      setLogs(prev => [...prev, 'Successfully connected!']);
      setLoginStep('credentials');
    }, 1000);
  };

  const handleLogout = () => {
    setStatus('disconnected');
    setPhoneNumber('');
    setApiId('');
    setApiHash('');
    setLoginStep('credentials');
    setLogs(['Successfully logged out.']);
  };

  const getStatusIndicator = () => {
    switch (status) {
      case 'connected':
        return <><Wifi className="text-green-500" /> Status: Connected as {phoneNumber}</>;
      case 'connecting':
        return <><LoaderCircle className="animate-spin" /> Status: {
          loginStep === 'phone' ? 'Awaiting Phone Number...' :
          loginStep === 'code' ? 'Awaiting Code...' :
          'Connecting...'
        }</>;
      case 'error':
        return <><WifiOff className="text-destructive" /> Status: Connection Failed</>;
      default:
        return <><WifiOff className="text-muted-foreground" /> Status: Not Connected</>;
    }
  };

  return (
    <Card className="h-full flex flex-col">
      <CardHeader>
        <CardTitle>Connection Settings</CardTitle>
        <CardDescription>Configure your Telegram API credentials and connect.</CardDescription>
      </CardHeader>
      <CardContent className="flex-grow space-y-4">
        {status === 'disconnected' && loginStep === 'credentials' && (
          <>
            <div className="space-y-2">
              <Label htmlFor="apiId">API ID</Label>
              <Input id="apiId" placeholder="Your API ID" value={apiId} onChange={e => setApiId(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="apiHash">API Hash</Label>
              <Input id="apiHash" type="password" placeholder="Your API Hash" value={apiHash} onChange={e => setApiHash(e.target.value)} />
            </div>
          </>
        )}
        {status === 'connecting' && loginStep === 'phone' && (
          <div className="space-y-2">
            <Label htmlFor="phone">Phone Number</Label>
            <Input id="phone" placeholder="+1234567890" value={phoneNumber} onChange={e => setPhoneNumber(e.target.value)} />
          </div>
        )}
        {status === 'connecting' && loginStep === 'code' && (
          <div className="space-y-2">
            <Label htmlFor="code">Verification Code</Label>
            <Input id="code" placeholder="Enter code from Telegram" />
          </div>
        )}
        <div className="flex items-center gap-2 text-sm text-muted-foreground pt-4">
          {getStatusIndicator()}
        </div>
      </CardContent>
      <CardFooter>
        {status === 'disconnected' && <Button onClick={handleConnect} className="w-full"><LogIn /> Connect</Button>}
        {status === 'connecting' && loginStep === 'phone' && <Button onClick={handlePhoneSubmit} className="w-full">Submit Phone</Button>}
        {status === 'connecting' && loginStep === 'code' && <Button onClick={handleCodeSubmit} className="w-full">Submit Code</Button>}
        {status === 'connected' && <Button variant="destructive" onClick={handleLogout} className="w-full"><LogOut /> Logout</Button>}
      </CardFooter>
    </Card>
  );
}

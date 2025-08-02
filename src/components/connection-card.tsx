"use client";

import React, { useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { LogIn, LogOut, Wifi, WifiOff, LoaderCircle } from 'lucide-react';
import type { ConnectionStatus } from '@/app/page';
import { connect } from '@/ai/flows/telegram-flow';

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
  const [session, setSession] = useState('');
  const [phoneCode, setPhoneCode] = useState('');
  const [password, setPassword] = useState('');

  const runConnect = async (payload: any) => {
    setStatus('connecting');
    try {
      const response = await connect(payload);
      setSession(response.session);

      if (response.step === 'connected') {
        setStatus('connected');
        setLogs(prev => [...prev, 'Successfully connected!']);
        setLoginStep('credentials'); // Reset for logout view
      } else {
        setLoginStep(response.step);
        let logMessage = '';
        if (response.step === 'phone') logMessage = 'Please enter your phone number.';
        if (response.step === 'code') logMessage = 'Please enter the code sent to you.';
        if (response.step === 'password') logMessage = 'Please enter your two-factor authentication password.';
        setLogs(prev => [...prev, logMessage]);
      }
    } catch (e: any) {
      console.error(e);
      setStatus('error');
      setLogs(prev => [...prev, `[Error] ${e.message}`]);
    }
  }

  const handleConnect = async () => {
    if (!apiId || !apiHash) {
      setLogs(prev => [...prev, '[Error] API ID and API Hash are required.']);
      return;
    }
    setLogs(prev => [...prev, 'Attempting to connect...']);
    runConnect({ apiId: parseInt(apiId), apiHash });
  };

  const handlePhoneSubmit = async () => {
    if (!phoneNumber) {
      setLogs(prev => [...prev, '[Error] Phone number is required.']);
      return;
    }
    setLogs(prev => [...prev, 'Phone number submitted. Awaiting code...']);
    runConnect({ apiId: parseInt(apiId), apiHash, session, phoneNumber });
  };
  
  const handleCodeSubmit = async () => {
    setLogs(prev => [...prev, 'Verification code submitted.']);
    runConnect({ apiId: parseInt(apiId), apiHash, session, phoneNumber, phoneCode });
  };

  const handlePasswordSubmit = async () => {
    setLogs(prev => [...prev, 'Password submitted.']);
    runConnect({ apiId: parseInt(apiId), apiHash, session, phoneNumber, phoneCode, password });
  }

  const handleLogout = () => {
    setStatus('disconnected');
    setPhoneNumber('');
    setApiId('');
    setApiHash('');
    setSession('');
    setPhoneCode('');
    setPassword('');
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
          loginStep === 'password' ? 'Awaiting Password...' :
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
        {status !== 'connected' && (
          <>
            {(loginStep === 'credentials') && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="apiId">API ID</Label>
                  <Input id="apiId" placeholder="Your API ID" value={apiId} onChange={e => setApiId(e.target.value)} disabled={status === 'connecting'} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="apiHash">API Hash</Label>
                  <Input id="apiHash" type="password" placeholder="Your API Hash" value={apiHash} onChange={e => setApiHash(e.target.value)} disabled={status === 'connecting'} />
                </div>
              </>
            )}
            {loginStep === 'phone' && (
              <div className="space-y-2">
                <Label htmlFor="phone">Phone Number</Label>
                <Input id="phone" placeholder="+1234567890" value={phoneNumber} onChange={e => setPhoneNumber(e.target.value)} />
              </div>
            )}
            {loginStep === 'code' && (
              <div className="space-y-2">
                <Label htmlFor="code">Verification Code</Label>
                <Input id="code" placeholder="Enter code from Telegram" value={phoneCode} onChange={e => setPhoneCode(e.target.value)} />
              </div>
            )}
            {loginStep === 'password' && (
              <div className="space-y-2">
                <Label htmlFor="password">2FA Password</Label>
                <Input id="password" type="password" placeholder="Enter your 2FA password" value={password} onChange={e => setPassword(e.target.value)} />
              </div>
            )}
          </>
        )}
        <div className="flex items-center gap-2 text-sm text-muted-foreground pt-4">
          {getStatusIndicator()}
        </div>
      </CardContent>
      <CardFooter>
        {status !== 'connected' && loginStep === 'credentials' && <Button onClick={handleConnect} className="w-full" disabled={status === 'connecting'}><LogIn /> Connect</Button>}
        {status === 'connecting' && loginStep === 'phone' && <Button onClick={handlePhoneSubmit} className="w-full">Submit Phone</Button>}
        {status === 'connecting' && loginStep === 'code' && <Button onClick={handleCodeSubmit} className="w-full">Submit Code</Button>}
        {status === 'connecting' && loginStep === 'password' && <Button onClick={handlePasswordSubmit} className="w-full">Submit Password</Button>}
        {status === 'connected' && <Button variant="destructive" onClick={handleLogout} className="w-full"><LogOut /> Logout</Button>}
      </CardFooter>
    </Card>
  );
}

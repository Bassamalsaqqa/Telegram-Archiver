
"use client";

import React, { useState, useEffect } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { LogIn, LogOut, Wifi, WifiOff, LoaderCircle, MessageSquareWarning } from 'lucide-react';
import type { ConnectionStatus } from '@/app/page';
import { connect } from '@/app/actions/telegram-actions';

type LoginStep = 'credentials' | 'phone' | 'code' | 'password' | 'connected';

interface ConnectionCardProps {
  status: ConnectionStatus;
  setStatus: Dispatch<SetStateAction<ConnectionStatus>>;
  phoneNumber: string;
  setPhoneNumber: Dispatch<SetStateAction<string>>;
  logs: string[];
  setLogs: Dispatch<SetStateAction<string[]>>;
}

const SESSION_STORAGE_KEY = 'telegram_session';
const API_ID_KEY = 'telegram_api_id';
const API_HASH_KEY = 'telegram_api_hash';

export default function ConnectionCard({ status, setStatus, phoneNumber, setPhoneNumber, logs, setLogs }: ConnectionCardProps) {
  const [loginStep, setLoginStep] = useState<LoginStep>('credentials');
  const [apiId, setApiId] = useState('');
  const [apiHash, setApiHash] = useState('');
  const [session, setSession] = useState('');
  const [phoneCode, setPhoneCode] = useState('');
  const [password, setPassword] = useState('');
  const [forceSMS, setForceSMS] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [userPhoneDisplay, setUserPhoneDisplay] = useState('');

  useEffect(() => {
    const savedApiId = localStorage.getItem(API_ID_KEY);
    const savedApiHash = localStorage.getItem(API_HASH_KEY);
    const savedSession = localStorage.getItem(SESSION_STORAGE_KEY);
    
    if (savedApiId && savedApiHash) {
      setApiId(savedApiId);
      setApiHash(savedApiHash);
      if (savedSession) {
          setSession(savedSession);
          // Try to auto-connect if session exists
          handleConnect(parseInt(savedApiId), savedApiHash, savedSession);
      }
    }
  }, []);

  const runConnect = async (payload: any) => {
    setIsProcessing(true);
    setStatus('connecting');
    setErrorMessage('');
    
    try {
      const response = await connect(payload);
      setLogs(prev => [...prev, `Server Response: ${JSON.stringify(response)}`]);
      
      if (response.session) {
        setSession(response.session);
      }
      
      if (response.step === 'connected') {
        setStatus('connected');
        setLoginStep('connected');
        if (response.session) {
          localStorage.setItem(SESSION_STORAGE_KEY, response.session);
        }
        // Save API ID and Hash only on successful connection
        if (payload.apiId && payload.apiHash) {
            localStorage.setItem(API_ID_KEY, payload.apiId.toString());
            localStorage.setItem(API_HASH_KEY, payload.apiHash);
        }
        if(response.phoneNumber){
            setUserPhoneDisplay(response.phoneNumber);
        }
        setLogs(prev => [...prev, 'Successfully connected!']);
      } else {
        setStatus(response.step === 'credentials' ? 'disconnected' : 'connecting'); 
        let logMessage = '';
        if (response.step === 'phone') logMessage = response.error || 'Please enter your phone number.';
        else if (response.step === 'code') logMessage = response.error || 'A verification code has been sent to you. Please enter it.';
        else if (response.step === 'password') logMessage = response.error || 'Please enter your two-factor authentication password.';
        else if (response.error) logMessage = `[Error] ${response.error}`;
        
        if (logMessage && logs[logs.length - 1] !== logMessage) {
            setLogs(prev => [...prev, logMessage]);
        }
        if (response.error) {
             setErrorMessage(response.error);
        } else {
             setErrorMessage('');
        }
        setLoginStep(response.step);
      }
    } catch (e: any) {
      console.error(e);
      const errorText = `[Error] An unexpected error occurred: ${e.message}`;
      if (logs[logs.length - 1] !== errorText) {
          setLogs(prev => [...prev, errorText]);
      }
      setErrorMessage("An unexpected error occurred. Check logs.");
      setStatus('error');
      setLoginStep('credentials');
      setSession('');
      localStorage.removeItem(SESSION_STORAGE_KEY);
    } finally {
      setIsProcessing(false);
    }
  }

  const handleConnect = async (apiIdParam?: number, apiHashParam?: string, sessionParam?: string) => {
    const currentApiId = apiIdParam ? apiIdParam.toString() : apiId;
    const currentApiHash = apiHashParam || apiHash;
    
    if (!currentApiId || !currentApiHash) {
      const errorText = '[Error] API ID and API Hash are required.';
      setLogs(prev => [...prev, errorText]);
      setErrorMessage(errorText);
      return;
    }
    setLogs(prev => [...prev, 'Attempting to connect...']);
    runConnect({ apiId: parseInt(currentApiId), apiHash: currentApiHash, session: sessionParam || session });
  };

  const handlePhoneSubmit = async () => {
    if (!phoneNumber) {
      const errorText = '[Error] Phone number is required.';
      setLogs(prev => [...prev, errorText]);
      setErrorMessage(errorText);
      return;
    }
    setLogs(prev => [...prev, 'Phone number submitted. Requesting code...']);
    runConnect({ apiId: parseInt(apiId), apiHash, session, phoneNumber, forceSMS });
  };
  
  const handleCodeSubmit = async () => {
    if(!phoneCode) {
        const errorText = '[Error] Verification code is required.';
        setLogs(prev => [...prev, errorText]);
        setErrorMessage(errorText);
        return;
    }
    setLogs(prev => [...prev, 'Verification code submitted.']);
    runConnect({ apiId: parseInt(apiId), apiHash, session, phoneNumber, phoneCode });
  };

  const handlePasswordSubmit = async () => {
    if(!password){
        const errorText = '[Error] Password is required.';
        setLogs(prev => [...prev, errorText]);
        setErrorMessage(errorText);
        return;
    }
    setLogs(prev => [...prev, 'Password submitted.']);
    runConnect({ apiId: parseInt(apiId), apiHash, session, phoneNumber, phoneCode, password });
  }

  const handleLogout = () => {
    setStatus('disconnected');
    setPhoneNumber('');
    setSession('');
    setPhoneCode('');
    setPassword('');
    setLoginStep('credentials');
    localStorage.removeItem(SESSION_STORAGE_KEY);
    setUserPhoneDisplay('');
    setLogs(['Successfully logged out.']);
    setErrorMessage('');
  };
  
  const isInputDisabled = isProcessing;

  const getStatusIndicator = () => {
    if (isProcessing) {
      return <><LoaderCircle className="animate-spin" /> Status: Connecting...</>;
    }
    switch (status) {
      case 'connected':
        return <><Wifi className="text-green-500" /> Status: Connected {userPhoneDisplay ? `as ${userPhoneDisplay}`: ''}</>;
      case 'connecting':
         let message = 'Connecting...';
         if (loginStep === 'phone') message = 'Awaiting Phone Number...';
         if (loginStep === 'code') message = 'Awaiting Code...';
         if (loginStep === 'password') message = 'Awaiting Password...';
        return <><Wifi className="text-yellow-500" /> Status: {message}</>;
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
        <CardDescription>Enter your Telegram API credentials to connect.</CardDescription>
      </CardHeader>
      <CardContent className="flex-grow space-y-4">
        {errorMessage && <p className="text-sm text-destructive">{errorMessage}</p>}
        {loginStep !== 'connected' && (
          <>
            {(loginStep === 'credentials') && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="apiId">API ID</Label>
                  <Input id="apiId" placeholder="Your Telegram API ID" value={apiId} onChange={e => setApiId(e.target.value)} disabled={isInputDisabled} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="apiHash">API Hash</Label>
                  <Input id="apiHash" type="password" placeholder="Your Telegram API Hash" value={apiHash} onChange={e => setApiHash(e.target.value)} disabled={isInputDisabled} />
                </div>
              </>
            )}
            {loginStep === 'phone' && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="phone">Phone Number</Label>
                  <Input id="phone" placeholder="+1234567890" value={phoneNumber} onChange={e => setPhoneNumber(e.target.value)} disabled={isInputDisabled} />
                </div>
                <div className="flex items-center space-x-2">
                  <Switch id="forceSMS" checked={forceSMS} onCheckedChange={setForceSMS} disabled={isInputDisabled} />
                  <Label htmlFor="forceSMS" className="flex items-center gap-2">
                    <MessageSquareWarning className="text-muted-foreground"/>
                    Force code via SMS
                  </Label>
                </div>
              </div>
            )}
            {loginStep === 'code' && (
              <div className="space-y-2">
                <Label htmlFor="code">Verification Code</Label>
                <Input id="code" placeholder="Enter code from Telegram" value={phoneCode} onChange={e => setPhoneCode(e.target.value)} disabled={isInputDisabled}/>
              </div>
            )}
            {loginStep === 'password' && (
              <div className="space-y-2">
                <Label htmlFor="password">2FA Password</Label>
                <Input id="password" type="password" placeholder="Enter your 2FA password" value={password} onChange={e => setPassword(e.target.value)} disabled={isInputDisabled}/>
              </div>
            )}
          </>
        )}
        <div className="flex items-center gap-2 text-sm text-muted-foreground pt-4">
          {getStatusIndicator()}
        </div>
      </CardContent>
      <CardFooter>
        {loginStep === 'credentials' && <Button onClick={() => handleConnect()} className="w-full" disabled={isInputDisabled}><LogIn /> Connect</Button>}
        {loginStep === 'phone' && <Button onClick={handlePhoneSubmit} className="w-full" disabled={isInputDisabled}>Submit Phone</Button>}
        {loginStep === 'code' && <Button onClick={handleCodeSubmit} className="w-full" disabled={isInputDisabled}>Submit Code</Button>}
        {loginStep === 'password' && <Button onClick={handlePasswordSubmit} className="w-full" disabled={isInputDisabled}>Submit Password</Button>}
        {loginStep === 'connected' && <Button variant="destructive" onClick={handleLogout} className="w-full" disabled={isProcessing}><LogOut /> Logout</Button>}
      </CardFooter>
    </Card>
  );
}

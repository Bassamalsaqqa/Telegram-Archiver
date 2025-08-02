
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

/** The different steps in the multi-stage login process. */
type LoginStep = 'credentials' | 'phone' | 'code' | 'password' | 'connected';

/** Props for the ConnectionCard component. */
interface ConnectionCardProps {
  /** The current connection status. */
  status: ConnectionStatus;
  /** Function to update the connection status. */
  setStatus: Dispatch<SetStateAction<ConnectionStatus>>;
  /** The user's phone number. */
  phoneNumber: string;
  /** Function to update the user's phone number. */
  setPhoneNumber: Dispatch<SetStateAction<string>>;
  /** The current session string. */
  session: string;
  /** Function to update the session string. */
  setSession: Dispatch<SetStateAction<string>>;
  /** The array of log messages. */
  logs: string[];
  /** Function to update the log messages. */
  setLogs: Dispatch<SetStateAction<string[]>>;
  /** The user's API ID. */
  apiId: string;
  /** Function to update the user's API ID. */
  setApiId: Dispatch<SetStateAction<string>>;
  /** The user's API Hash. */
  apiHash: string;
  /** Function to update the user's API Hash. */
  setApiHash: Dispatch<SetStateAction<string>>;
}

/** Local storage keys for persisting connection info. */
const SESSION_STORAGE_KEY = 'telegram_session';
const API_ID_KEY = 'telegram_api_id';
const API_HASH_KEY = 'telegram_api_hash';

/**
 * A UI component that manages the connection to Telegram.
 * It handles user input for API credentials, phone number, verification codes,
 * and 2FA passwords. It also persists session data to local storage for automatic reconnections.
 */
export default function ConnectionCard({ status, setStatus, phoneNumber, setPhoneNumber, session, setSession, logs, setLogs, apiId, setApiId, apiHash, setApiHash }: ConnectionCardProps) {
  // The current step in the login flow (e.g., 'credentials', 'phone').
  const [loginStep, setLoginStep] = useState<LoginStep>('credentials');
  // State for user inputs during the login process.
  const [phoneCode, setPhoneCode] = useState('');
  const [password, setPassword] = useState('');
  const [forceSMS, setForceSMS] = useState(false);
  // State for UI feedback.
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [userPhoneDisplay, setUserPhoneDisplay] = useState('');

  // On component mount, load saved credentials from local storage and attempt to auto-connect.
  useEffect(() => {
    const savedApiId = localStorage.getItem(API_ID_KEY);
    const savedApiHash = localStorage.getItem(API_HASH_KEY);
    const savedSession = localStorage.getItem(SESSION_STORAGE_KEY);
    
    if (savedApiId && savedApiHash) {
      setApiId(savedApiId);
      setApiHash(savedApiHash);
      if (savedSession) {
          setSession(savedSession);
          // If a session exists, try to auto-connect.
          handleConnect({
            apiId: parseInt(savedApiId, 10),
            apiHash: savedApiHash,
            session: savedSession
          });
      }
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /**
   * The core function that calls the `connect` server action.
   * It handles the response and updates the component's state accordingly.
   * @param payload The data to send to the server action.
   */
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
        if (payload.apiId && payload.apiHash) {
            localStorage.setItem(API_ID_KEY, payload.apiId.toString());
            localStorage.setItem(API_HASH_KEY, payload.apiHash);
        }
        if(response.phoneNumber){
            setUserPhoneDisplay(response.phoneNumber);
            setPhoneNumber(response.phoneNumber);
        }
        setLogs(prev => [...prev, 'Successfully connected!']);
      } else {
        setStatus(response.step === 'credentials' ? 'disconnected' : 'connecting'); 
        let logMessage = '';
        if (response.step === 'phone') logMessage = response.error || 'Please enter your phone number.';
        else if (response.step === 'code') logMessage = response.error || 'A verification code has been sent. Please enter it.';
        else if (response.step === 'password') logMessage = response.error || 'Please enter your 2FA password.';
        else if (response.error) logMessage = `[Error] ${response.error}`;
        
        if (logMessage && logs[logs.length - 1] !== logMessage) {
            setLogs(prev => [...prev, logMessage]);
        }
        setErrorMessage(response.error || '');
        setLoginStep(response.step);
      }
    } catch (e: any) {
      console.error(e);
      const errorText = `[Error] An unexpected error occurred: ${e.message || 'Unknown. Check browser console.'}`;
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

  /** Wrapper for `runConnect` to handle the initial connection attempt. */
  const handleConnect = (params?: { apiId?: number, apiHash?: string, session?: string }) => {
    const currentApiId = params?.apiId ? params.apiId.toString() : apiId;
    const currentApiHash = params?.apiHash || apiHash;
    
    if (!currentApiId || !currentApiHash) {
      const errorText = '[Error] API ID and API Hash are required.';
      if (logs[logs.length-1] !== errorText) setLogs(prev => [...prev, errorText]);
      setErrorMessage(errorText);
      return;
    }
    setLogs(prev => [...prev, 'Attempting to connect...']);
    runConnect({ apiId: parseInt(currentApiId, 10), apiHash: currentApiHash, session: params?.session || session });
  };

  /** Handles submission of the phone number. */
  const handlePhoneSubmit = () => {
    if (!phoneNumber) {
      const errorText = '[Error] Phone number is required.';
      if (logs[logs.length-1] !== errorText) setLogs(prev => [...prev, errorText]);
      setErrorMessage(errorText);
      return;
    }
    setLogs(prev => [...prev, 'Phone number submitted. Requesting code...']);
    runConnect({ apiId: parseInt(apiId, 10), apiHash, session, phoneNumber, forceSMS });
  };
  
  /** Handles submission of the verification code. */
  const handleCodeSubmit = () => {
    if(!phoneCode) {
        const errorText = '[Error] Verification code is required.';
        if (logs[logs.length-1] !== errorText) setLogs(prev => [...prev, errorText]);
        setErrorMessage(errorText);
        return;
    }
    setLogs(prev => [...prev, 'Verification code submitted.']);
    runConnect({ apiId: parseInt(apiId, 10), apiHash, session, phoneNumber, phoneCode });
  };

  /** Handles submission of the 2FA password. */
  const handlePasswordSubmit = () => {
    if(!password){
        const errorText = '[Error] Password is required.';
        if (logs[logs.length-1] !== errorText) setLogs(prev => [...prev, errorText]);
        setErrorMessage(errorText);
        return;
    }
    setLogs(prev => [...prev, 'Password submitted.']);
    runConnect({ apiId: parseInt(apiId, 10), apiHash, session, phoneNumber, phoneCode, password });
  }

  /** Logs the user out and clears all session data. */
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

  /** Returns a JSX element with an icon and text indicating the current connection status. */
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
        {errorMessage && <p className="text-sm font-bold text-destructive">{errorMessage}</p>}
        
        {/* Render different input forms based on the current loginStep */}
        {loginStep !== 'connected' && (
          <>
            {loginStep === 'credentials' && (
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
        {/* Render the appropriate button for the current login step */}
        {loginStep === 'credentials' && <Button onClick={() => handleConnect()} className="w-full" disabled={isInputDisabled}><LogIn /> Connect</Button>}
        {loginStep === 'phone' && <Button onClick={handlePhoneSubmit} className="w-full" disabled={isInputDisabled}>Submit Phone</Button>}
        {loginStep === 'code' && <Button onClick={handleCodeSubmit} className="w-full" disabled={isInputDisabled}>Submit Code</Button>}
        {loginStep === 'password' && <Button onClick={handlePasswordSubmit} className="w-full" disabled={isInputDisabled}>Submit Password</Button>}
        {loginStep === 'connected' && <Button variant="destructive" onClick={handleLogout} className="w-full" disabled={isProcessing}><LogOut /> Logout</Button>}
      </CardFooter>
    </Card>
  );
}

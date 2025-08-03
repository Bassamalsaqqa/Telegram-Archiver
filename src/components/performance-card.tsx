
"use client";

import React, { useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { ChevronsUpDown, DownloadCloud, Replace, History, RefreshCw } from 'lucide-react';
import type { JobConfig } from '@/app/page';
import { Button } from '@/components/ui/button';

/** Props for the PerformanceCard component. */
interface PerformanceCardProps {
  config: JobConfig;
  setConfig: Dispatch<SetStateAction<JobConfig>>;
  disabled: boolean;
}

/**
 * A UI component for configuring performance-related settings for the archiving job.
 * This includes concurrency, speed limits, and file overwrite settings.
 * The card is collapsible to save space.
 */
export default function PerformanceCard({ config, setConfig, disabled }: PerformanceCardProps) {
  const [isOpen, setIsOpen] = useState(false);
  
  return (
    <Card className={disabled ? 'opacity-50 pointer-events-none' : ''}>
      <Collapsible open={isOpen} onOpenChange={setIsOpen}>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Performance & Advanced</CardTitle>
              <CardDescription>Fine-tune the download process.</CardDescription>
            </div>
            <CollapsibleTrigger asChild>
              <Button variant="ghost" size="sm">
                <ChevronsUpDown className="h-4 w-4" />
                <span className="sr-only">Toggle</span>
              </Button>
            </CollapsibleTrigger>
          </div>
        </CardHeader>
        <CollapsibleContent>
          <CardContent className="space-y-6">
            {/* Concurrency Slider */}
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <DownloadCloud className="text-muted-foreground" />
                <Label htmlFor="concurrency">Concurrent Downloads: <span className="font-bold text-primary">{config.concurrency}</span></Label>
              </div>
              <Slider
                id="concurrency"
                min={1}
                max={10}
                step={1}
                value={[config.concurrency]}
                onValueChange={(value) => setConfig(p => ({ ...p, concurrency: value[0] }))}
              />
            </div>
             {/* Max Messages Input */}
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                 <History className="text-muted-foreground" />
                <Label htmlFor="maxMessages">Max Messages to Scan</Label>
              </div>
              <Input
                id="maxMessages"
                type="number"
                placeholder="e.g., 10000"
                value={config.maxMessages}
                onChange={(e) => setConfig(p => ({...p, maxMessages: Number(e.target.value)}))}
              />
            </div>
            {/* Speed Limit Input */}
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                 <DownloadCloud className="text-muted-foreground" />
                <Label htmlFor="speedLimit">Download Speed Limit (KB/s)</Label>
              </div>
              <Input
                id="speedLimit"
                type="number"
                placeholder="0 for unlimited"
                value={config.speedLimitKb}
                onChange={(e) => setConfig(p => ({...p, speedLimitKb: Number(e.target.value)}))}
              />
            </div>
            {/* Overwrite Files Switch */}
            <div className="flex items-center space-x-2 pt-2">
              <Replace className="text-muted-foreground" />
              <Switch id="overwrite" checked={config.overwrite} onCheckedChange={(checked) => setConfig(p => ({...p, overwrite: checked}))} />
              <Label htmlFor="overwrite">Overwrite Existing Files</Label>
            </div>
            {/* Resume Switch */}
            <div className="flex items-center space-x-2 pt-2">
              <RefreshCw className="text-muted-foreground" />
              <Switch id="resume" checked={config.resume} onCheckedChange={(checked) => setConfig(p => ({...p, resume: checked}))} />
              <Label htmlFor="resume">Resume from Checkpoint (if available)</Label>
            </div>
          </CardContent>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  );
}


      
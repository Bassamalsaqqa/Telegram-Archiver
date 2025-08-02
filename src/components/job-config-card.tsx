
"use client";

import React from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { format } from 'date-fns';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { useToast } from "@/hooks/use-toast"
import { Calendar as CalendarIcon, TestTube2, Video, Image as ImageIcon, FileText, Music } from 'lucide-react';
import type { JobConfig } from '@/app/page';

/** Props for the JobConfigCard component. */
interface JobConfigCardProps {
  config: JobConfig;
  setConfig: Dispatch<SetStateAction<JobConfig>>;
  disabled: boolean;
}

/**
 * A UI component for configuring the specifics of an archiving job.
 * This includes the target channel, destination, date range, and media types.
 */
export default function JobConfigCard({ config, setConfig, disabled }: JobConfigCardProps) {
  const { toast } = useToast();

  /**
   * Tests the connection to the specified channel ID.
   * NOTE: This is currently a simulation and does not perform a real API call.
   */
  const handleTestConnection = () => {
    if (!config.channelId) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Please enter a Channel ID to test.",
      });
      return;
    }
    toast({
      title: "Testing Connection...",
      description: `Pinging channel: ${config.channelId}`,
    });

    // ** SIMULATION LOGIC **
    // This will be replaced with a real API call to check channel existence.
    setTimeout(() => {
      // Simulate a failure for channel IDs containing "fail".
      if (config.channelId.includes("fail")) {
        toast({
          variant: "destructive",
          title: "Connection Failed",
          description: "Could not find the specified channel.",
        });
      } else {
        toast({
          title: "Connection Successful!",
          description: "Channel found and is accessible.",
          className: "bg-green-100 dark:bg-green-900 border-green-500"
        });
      }
    }, 1500);
  };

  /**
   * Handles changes to the media type checkboxes.
   * @param mediaType The key of the media type being changed.
   * @param checked The new checked state.
   */
  const handleMediaTypeChange = (mediaType: keyof JobConfig['mediaTypes'], checked: boolean) => {
    setConfig(prev => ({
      ...prev,
      mediaTypes: { ...prev.mediaTypes, [mediaType]: checked }
    }));
  };

  return (
    <Card className={disabled ? 'opacity-50 pointer-events-none' : ''}>
      <CardHeader>
        <CardTitle>Job Configuration</CardTitle>
        <CardDescription>Specify the details for the media you want to archive.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Channel ID and Test Button */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
          <div className="md:col-span-2 space-y-2">
            <Label htmlFor="channelId">Target Channel ID</Label>
            <Input id="channelId" placeholder="@public_channel_name or chat ID" value={config.channelId} onChange={e => setConfig(p => ({...p, channelId: e.target.value}))} />
          </div>
          <Button onClick={handleTestConnection} variant="outline"><TestTube2 /> Test Channel</Button>
        </div>

        {/* Destination Path */}
        <div className="space-y-2">
          <Label htmlFor="destinationPath">Download Destination</Label>
          <Input id="destinationPath" placeholder="/path/to/downloads" value={config.destinationPath} onChange={e => setConfig(p => ({...p, destinationPath: e.target.value}))} />
        </div>

        {/* Date Range Pickers */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label>Date Range (Optional)</Label>
            <div className="flex gap-2">
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className="w-full justify-start text-left font-normal">
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {config.dates.start ? format(config.dates.start, 'PPP') : <span>Start Date</span>}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0">
                  <Calendar mode="single" selected={config.dates.start} onSelect={(date) => setConfig(p => ({...p, dates: {...p.dates, start: date as Date}}))} initialFocus />
                </PopoverContent>
              </Popover>
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className="w-full justify-start text-left font-normal">
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {config.dates.end ? format(config.dates.end, 'PPP') : <span>End Date</span>}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0">
                  <Calendar mode="single" selected={config.dates.end} onSelect={(date) => setConfig(p => ({...p, dates: {...p.dates, end: date as Date}}))} initialFocus />
                </PopoverContent>
              </Popover>
            </div>
          </div>
        </div>

        {/* Media Type Checkboxes */}
        <div>
          <Label>Media Types</Label>
          <div className="mt-2 grid grid-cols-2 md:grid-cols-4 gap-4">
            {Object.entries({
              videos: <><Video className="mr-2"/> Videos</>,
              photos: <><ImageIcon className="mr-2"/> Photos</>,
              documents: <><FileText className="mr-2"/> Documents</>,
              audio: <><Music className="mr-2"/> Audio Files</>,
            }).map(([key, label]) => (
              <div key={key} className="flex items-center space-x-2">
                <Checkbox
                  id={key}
                  checked={config.mediaTypes[key as keyof JobConfig['mediaTypes']]}
                  onCheckedChange={(checked) => handleMediaTypeChange(key as keyof JobConfig['mediaTypes'], !!checked)}
                />
                <label htmlFor={key} className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 flex items-center">
                  {label}
                </label>
              </div>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

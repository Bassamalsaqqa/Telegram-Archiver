"use client";

import React from 'react';
import { ThemeToggle } from './theme-toggle';

export default function Header() {
  return (
    <header className="sticky top-0 z-40 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container flex h-14 items-center">
        <div className="flex-1">
          <h1 className="text-xl font-bold tracking-tight">
            Tele আর্কাইভ
          </h1>
        </div>
        <ThemeToggle />
      </div>
    </header>
  );
}

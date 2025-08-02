"use client";

import React from 'react';

export default function Footer() {
  return (
    <footer className="py-6 md:px-8 md:py-0 border-t">
      <div className="container flex flex-col items-center justify-center gap-4 md:h-24 md:flex-row">
        <p className="text-center text-sm leading-loose text-muted-foreground">
          Developer: Bassam Alsaqqa - <a href="https://linkedin.com/in/bassamalsaqqa/" target="_blank" rel="noopener noreferrer" className="font-medium underline underline-offset-4 hover:text-primary">linkedin.com/in/bassamalsaqqa/</a>
        </p>
      </div>
    </footer>
  );
}

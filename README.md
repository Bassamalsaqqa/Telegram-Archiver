
# Tele-Archiver: Interactive Telegram Media Archiver

Tele-Archiver is a web-based application built with Next.js that provides a user-friendly interface for downloading and archiving media from public Telegram channels. It allows users to connect to their Telegram account, specify a target channel, configure various download parameters, and monitor the archiving process in real-time.

## Table of Contents

1.  [Core Features](#core-features)
2.  [Technical Stack & Libraries](#technical-stack--libraries)
3.  [Application Architecture](#application-architecture)
    *   [Frontend (Client-Side)](#frontend-client-side)
    *   [Backend (Server Actions)](#backend-server-actions)
    *   [State Management](#state-management)
    *   [Styling & Theming](#styling--theming)
4.  [File Structure & Component Breakdown](#file-structure--component-breakdown)
5.  [In-Depth: The Connection Flow](#in-depth-the-connection-flow)
6.  [In-Depth: The Archiving Process](#in-depth-the-archiving-process)
7.  [Running the Project](#running-the-project)
    *   [Prerequisites](#prerequisites)
    *   [Installation](#installation)
    *   [Development Server](#development-server)

---

## Core Features

-   **Secure Telegram Connection**: An interactive, multi-step login flow to connect to the Telegram API using your credentials. Sessions are saved to local storage for easy reconnection.
-   **Job Configuration**: A detailed UI to specify the target channel, local download destination, date ranges for archiving, and specific media types (videos, photos, documents, audio).
-   **Performance Tuning**: Advanced options to control download concurrency, set speed limits, manage message history scan depth, and decide whether to overwrite existing files.
-   **Execution & Monitoring**: A dedicated panel to start/stop the archiving process, view live progress, and read detailed activity logs.

## Technical Stack & Libraries

-   **Framework**: [Next.js](https://nextjs.org/) (React Framework)
-   **Language**: [TypeScript](https://www.typescriptlang.org/)
-   **Styling**: [Tailwind CSS](https://tailwindcss.com/) with a custom theme.
-   **UI Components**: [ShadCN/UI](https://ui.shadcn.com/) - A collection of beautifully designed, accessible, and composable components.
-   **Telegram API**: [Gram.js (telegram library)](https://github.com/gram-js/gramjs) - A powerful library for interacting with the Telegram API.
-   **Icons**: [Lucide React](https://lucide.dev/guide/packages/lucide-react)
-   **Schema Validation**: [Zod](https://zod.dev/) - Used for type-safe validation of server action inputs.

---

## Application Architecture

The application follows a modern Next.js App Router architecture, cleanly separating client-side concerns from server-side logic using Server Actions.

### Frontend (Client-Side)

The entire user interface is built as a single-page application located at `src/app/page.tsx`. It is composed of several modular, reusable components found in `src/components/`. All components are client components (`"use client"`) to allow for interactive state management with React hooks.

### Backend (Server Actions)

All server-side logic is encapsulated in Next.js Server Actions, located in the `src/app/actions/` directory. These are special functions marked with `'use server'` that can be imported directly into client components and called as if they were local functions. This provides a secure way to execute server-only code (like using the `telegram` library or accessing the filesystem) without exposing sensitive logic or credentials to the client.

-   `telegram-actions.ts`: Manages the entire interactive login flow for the Telegram client.
-   `archiver-actions.ts`: Handles the core logic of iterating through a channel's messages and downloading the specified media.

### State Management

The primary state is managed within the main page component (`src/app/page.tsx`) using React's `useState` hook. There is no external state management library (like Redux or Zustand). The top-level state is passed down to child components as props.

-   **`connectionStatus`**: Tracks the state of the Telegram connection (`disconnected`, `connecting`, `connected`, `error`).
-   **`session`**, **`apiId`**, **`apiHash`**: Holds the credentials and session string for the Telegram client.
-   **`jobConfig`**: An object containing all user-configurable settings for the archiving job (channel ID, paths, dates, media types, etc.).
-   **`archivingStatus`**: Tracks the state of the archiving process (`idle`, `running`, `success`, `error`).
-   **`logs`**: An array of strings that are displayed in the activity log panel.

### Styling & Theming

The application uses Tailwind CSS for utility-first styling. The theme is defined in `src/app/globals.css` using HSL CSS variables, making it easy to customize the color palette. The fonts (`Inter` for body, `Space Grotesk` for headlines) are loaded from Google Fonts in `src/app/layout.tsx`. Dark mode is supported via `ThemeProvider`.

---

## File Structure & Component Breakdown

```
/
├── src/
│   ├── app/
│   │   ├── actions/
│   │   │   ├── archiver-actions.ts   # Server action for the archiving engine.
│   │   │   └── telegram-actions.ts   # Server action for the connection flow.
│   │   ├── globals.css             # Global styles and theme variables.
│   │   ├── layout.tsx              # Root layout, loads fonts and theme.
│   │   └── page.tsx                # Main page, holds state and components.
│   └── components/
│       ├── connection-card.tsx       # UI for API credentials & login steps.
│       ├── execute-card.tsx          # UI for starting/monitoring the job.
│       ├── job-config-card.tsx       # UI for channel, path, date, media types.
│       ├── performance-card.tsx      # UI for concurrency, speed, overwrite.
│       ├── header.tsx                # Application header.
│       ├── footer.tsx                # Application footer.
│       └── ui/                       # ShadCN UI library components.
├── public/                         # Static assets (if any).
├── package.json                    # Project dependencies and scripts.
└── next.config.ts                  # Next.js configuration.
```

---

## In-Depth: The Connection Flow

The connection process is a state machine managed by `ConnectionCard` and orchestrated by the `connect` server action.

1.  **Initial State**: The user provides their `API ID` and `API Hash` in the `ConnectionCard`.
2.  **`runConnect` Called**: The component calls the `connect` server action.
3.  **Server Action Logic**:
    *   The `connect` action initializes the `TelegramClient`.
    *   It calls `client.start()`, which is an interactive process. The library throws specific errors to signal what it needs next.
    *   **Phone Number**: If the library needs a phone number, the server action throws a `TELEGRAM_ACTION_PHONE_NUMBER_NEEDED` error.
    *   **Verification Code**: If it needs a code, it throws `TELEGRAM_ACTION_PHONE_CODE_NEEDED`.
    *   **2FA Password**: If it needs a password, it throws `TELEGRAM_ACTION_SESSION_PASSWORD_NEEDED`.
4.  **Client-Side State Update**:
    *   The `ConnectionCard` catches the response from the server action.
    *   Based on the `step` property in the response (`phone`, `code`, `password`), it updates its own `loginStep` state.
    *   This state change causes the UI to render the correct input field (for phone number, code, or password).
5.  **Loop**: The user fills in the requested information, and the process repeats, sending the new information to the `connect` server action until the library successfully connects.
6.  **Connected**: Once `client.start()` completes without errors, the server action returns `{ step: 'connected' }`, along with the final, authenticated session string.
7.  **Session Persisted**: The `ConnectionCard` receives the session string, saves it to the browser's local storage (key: `telegram_session`), and sets the global status to `connected`. On subsequent visits, it will try to auto-connect using the saved session.

---

## In-Depth: The Archiving Process

The archiving process is managed by `ExecuteCard` and powered by the `startArchiving` server action.

1.  **Validation**: When the user clicks "Start Archiving", the `ExecuteCard` first performs basic client-side validation (e.g., ensuring Channel ID is present).
2.  **`startArchiving` Called**: It calls the server action, passing the current session string, API credentials, and the entire `jobConfig` object.
3.  **Server Action Logic**:
    *   The action validates the input using `Zod`.
    *   It creates a new `TelegramClient` and connects using the provided session string.
    *   It fetches the target channel entity to ensure it's accessible.
    *   It enters a `while` loop to iterate through the channel's message history in batches using `client.getMessages()`.
    *   For each message, it checks:
        *   If the message date is within the user-specified range.
        *   If the message contains a media type the user wants to download (video, photo, etc.).
    *   **Media Download**: If a message matches the criteria, the `downloadMedia` helper function is called.
        *   This function constructs a local file path based on the channel name and message date (`/destination/channel_name/YYYY/MM/DD/`).
        *   It uses `fs.mkdir` to create the directory structure if it doesn't exist.
        *   It calls `client.downloadMedia()` to get the file buffer.
        *   It writes the file to the disk using `fs.writeFile`.
        *   It also creates a companion `.txt` file with metadata about the message.
    *   **Logging**: Throughout the entire process, the action pushes detailed log strings into a `logs` array.
4.  **Process Completion**: Once the loop finishes (either by reaching the end of the history or a configured limit), the server action returns the entire `logs` array to the client.
5.  **Client-Side Update**:
    *   The `ExecuteCard` receives the array of logs from the server.
    *   It appends these logs to its existing `logs` state, which causes the Activity Log panel to update.
    *   It determines the final status (`success` or `error`) by inspecting the returned logs for error messages and updates the UI accordingly.

## Running the Project

### Prerequisites

-   [Node.js](https://nodejs.org/) (v18 or later recommended)
-   [npm](https://www.npmjs.com/) (or yarn/pnpm)
-   A Telegram account.
-   Telegram API credentials (`API_ID` and `API_HASH`). You can obtain these from [my.telegram.org](https://my.telegram.org).

### Installation

1.  Clone the repository:
    ```bash
    git clone <repository_url>
    ```
2.  Navigate to the project directory:
    ```bash
    cd <project_directory>
    ```
3.  Install the dependencies:
    ```bash
    npm install
    ```

### Development Server

Run the following command to start the Next.js development server:

```bash
npm run dev
```

The application will be accessible at [http://localhost:9002](http://localhost:9002).

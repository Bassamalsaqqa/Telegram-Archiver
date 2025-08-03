
# Tele-Archiver: Comprehensive Technical Documentation & Architecture Guide

## 1. High-Level Overview

Tele-Archiver is a web-based, single-page application designed to provide a user-friendly interface for connecting to a Telegram account and archiving media from public Telegram channels. It is built using a modern, server-centric approach with Next.js, allowing for secure and efficient handling of sensitive operations (like API calls and file downloads) on the server while maintaining a responsive and interactive user interface on the client.

### Core Features

-   **Secure, Interactive Telegram Connection**: A multi-step login flow that securely authenticates a user with the Telegram API. It handles phone numbers, verification codes, and 2FA passwords. Session strings are persisted in the browser's local storage for easy reconnection.
-   **Granular Job Configuration**: A detailed UI for specifying the exact parameters of the archiving job, including the target channel's ID, the local destination path for downloads, a date range for filtering messages, and specific media types to archive (videos, photos, documents, audio).
-   **Performance & Advanced Settings**: A collapsible section for advanced users to fine-tune the archiving process. This includes setting the number of concurrent downloads, a global download speed limit, the maximum number of messages to scan, and whether to overwrite existing files.
-   **Execution & Real-Time Monitoring**: A dedicated panel to start the archiving process. It provides real-time status updates, a visual progress bar, and a detailed, auto-scrolling activity log that shows the full history of the server-side process.

---

## 2. Technical Architecture Deep-Dive

The application is architected around the Next.js App Router, which cleanly separates client-side rendering from server-side logic.

### 2.1. Frontend (Client-Side)

-   **Framework**: The UI is built entirely with **React** and managed by the **Next.js App Router**.
-   **Client-Centric Components**: All components are explicitly client components (`"use client"`). This is necessary because they use React hooks (`useState`, `useEffect`) to manage the application's interactive state.
-   **Single-Page Application (SPA) Model**: The entire user experience is contained within a single route (`/`). The main page component, `src/app/page.tsx`, acts as the root of the UI, managing all shared state and composing the various UI cards.
-   **State Management**:
    -   **Strategy**: All state is managed locally within the `src/app/page.tsx` component using React's `useState` hook. There is no external state management library (like Redux or Zustand), which simplifies the architecture.
    -   **Data Flow**: State is passed down from `page.tsx` to its child components via props. Child components use callback functions (e.g., `setConfig`, `setStatus`) passed in props to update the state in the parent component. This is a classic "lifting state up" pattern.
    -   **Key State Variables**:
        -   `connectionStatus`: A string literal type (`'disconnected'`, `'connecting'`, `'connected'`, `'error'`) that tracks the global Telegram connection state.
        -   `session`, `apiId`, `apiHash`: Credentials for the Telegram client. The session string is the most important piece of state for maintaining an authenticated connection.
        -   `jobConfig`: A single, comprehensive object that holds all user-configurable settings for the archiving job. This makes passing configuration to the backend straightforward.
        -   `archivingStatus`: A string literal type (`'idle'`, `'running'`, `'success'`, `'error'`) that tracks the state of the media download process.
        -   `logs`: An array of strings that serves as the "tape" for the activity log, providing a detailed history of both client and server operations.

### 2.2. Backend (Server-Side)

-   **Technology**: The backend logic is implemented exclusively using **Next.js Server Actions**.
-   **Location**: Server Actions are defined in files within the `src/app/actions/` directory. Each function is marked with the `'use server';` directive at the top.
-   **Security**: This is the most critical architectural choice. By using Server Actions, no sensitive code (e.g., use of the `telegram` library, filesystem access with `fs`, API credentials) is ever exposed to the client's browser. The code is guaranteed to run only on the server.
-   **Communication**: Client components can import and call Server Action functions directly as if they were regular async JavaScript functions. Next.js handles the RPC (Remote Procedure Call) mechanism automatically, creating a secure API endpoint behind the scenes.
-   **Key Server Actions**:
    -   `connect` (`telegram-actions.ts`): Orchestrates the entire multi-step login flow. It is designed to be called repeatedly by the client. It uses a `try...catch` block to handle specific errors thrown by the `telegram` library, translating them into a clear `step` (`'phone'`, `'code'`, `'password'`) that the client can understand and react to.
    -   `startArchiving` (`archiver-actions.ts`): Executes the core archiving logic. It receives the authenticated session and the complete job configuration from the client. It iterates through channel messages, filters them based on user criteria, and downloads the media to the server's filesystem. It maintains a `logs` array throughout its execution, which it returns to the client upon completion.

### 2.3. Styling & Theming

-   **Framework**: **Tailwind CSS** is used for all styling, employing a utility-first approach.
-   **Theming**: The application's color palette is defined using HSL CSS variables in `src/app/globals.css`. This makes it easy to adjust the entire theme (e.g., primary, background, accent colors) from a single location.
-   **Dark Mode**: Dark mode is supported out-of-the-box via the `ThemeProvider` and the `.dark` class in `globals.css`.
-   **UI Library**: **ShadCN/UI** provides the foundational, unstyled components (Card, Button, Input, etc.). These are not part of a traditional component library; instead, their code is directly added to the project under `src/components/ui/`, allowing for full customization.
-   **Fonts**: `Inter` (body) and `Space Grotesk` (headlines) are loaded from Google Fonts in the root layout (`src/app/layout.tsx`).

---

## 3. File Structure & Component Breakdown

This section provides a detailed breakdown of every key file and component.

```
/
├── src/
│   ├── app/
│   │   ├── actions/
│   │   │   ├── archiver-actions.ts   # (Backend) Server Action for the archiving engine.
│   │   │   └── telegram-actions.ts   # (Backend) Server Action for the interactive connection flow.
│   │   ├── globals.css             # (Styling) Global styles and HSL color theme variables.
│   │   ├── layout.tsx              # (Frontend) Root layout, loads fonts and theme provider.
│   │   └── page.tsx                # (Frontend) The main page component. Holds all application state.
│   └── components/
│       ├── connection-card.tsx       # (UI) Manages API credentials, login steps, and connection status.
│       ├── execute-card.tsx          # (UI) Starts/stops the job and displays progress and logs.
│       ├── job-config-card.tsx       # (UI) Configures channel, path, dates, and media types.
│       ├── performance-card.tsx      # (UI) Configures concurrency, speed, and other advanced settings.
│       ├── header.tsx                # (UI) Application header with title and theme toggle.
│       ├── footer.tsx                # (UI) Application footer.
│       └── ui/                       # (UI Library) ShadCN UI library primitive components.
├── package.json                    # Project dependencies and scripts.
└── next.config.ts                  # Next.js configuration.
```

### 3.1. Core Application Logic

-   **`src/app/page.tsx`**
    -   **Purpose**: The central nervous system of the application.
    -   **State**: Manages all shared state: `connectionStatus`, `phoneNumber`, `session`, `apiId`, `apiHash`, `jobConfig`, `archivingStatus`, `progress`, and `logs`.
    -   **Composition**: Renders the main layout (`Header`, `Footer`) and arranges the four primary card components in a responsive grid.
    -   **Props Drilling**: Passes down the relevant state and state-setter functions to each card component.

### 3.2. Server Actions (`src/app/actions/`)

-   **`telegram-actions.ts`**
    -   **`connect(input)`**: The engine for the interactive login.
        -   Accepts an `input` object containing credentials and any data for the current step (phone number, code, etc.).
        -   Initializes the `TelegramClient`.
        -   Calls `client.start()`, which uses callbacks to request needed information.
        -   **Crucial Logic**: Throws custom errors (`TELEGRAM_ACTION_PHONE_NUMBER_NEEDED`, etc.) inside the callbacks. The `catch` block intercepts these errors and returns a structured response `{ step: 'phone', session: '...' }` to the client, telling it which UI to show next.
        -   On success, it saves the session and returns `{ step: 'connected' }`.

-   **`archiver-actions.ts`**
    -   **`startArchiving(input)`**: The engine for downloading media.
        -   Validates the entire input object using `Zod`.
        -   Connects a new `TelegramClient` using the provided session string.
        -   Iterates through channel messages using `client.getMessages()`.
        -   **Filtering**: Checks each message against the `jobConfig` (date range, media type).
        -   **File System Interaction**:
            -   Uses Node.js's `fs` and `path` modules to create directories and save files.
            -   **Directory Structure**: Creates a structured path for each download: `<destinationPath>/<sanitized_channel_id>/<YYYY>/<MM>/<DD>/`. For example: `/tmp/downloads/my_channel/2023/10/27/`. This organizes archived media chronologically.
            -   **File Naming**:
                -   For Documents and Audio, it attempts to use the original filename from Telegram's metadata.
                -   For Photos and Videos (which often don't have a filename), it defaults to using the unique Telegram message ID (e.g., `12345.jpg`, `12346.mp4`).
                -   If no specific filename can be found, it uses the message ID with a generic extension based on the MIME type.
            -   **Metadata**: For every media file downloaded, it creates an accompanying `.txt` file with the same base name (e.g., `12345.txt`). This file contains the message ID, timestamp, sender ID, and the text content of the original message, providing valuable context.
        -   **Logging**: Appends detailed logs to an array at every step (e.g., `[Download]`, `[Skip]`, `[Error]`).
        -   **Return Value**: Returns the entire `logs` array to the client upon completion or failure.

### 3.3. UI Components (`src/components/`)

-   **`connection-card.tsx`**
    -   **Purpose**: Manages the entire connection UI and logic.
    -   **Internal State**: `loginStep` (`'credentials'`, `'phone'`, etc.), `phoneCode`, `password`.
    -   **Workflow**:
        1.  On mount, it loads credentials from `localStorage`.
        2.  When the user clicks "Connect", it calls the `runConnect` function.
        3.  `runConnect` calls the `connect` server action.
        4.  It inspects the `step` property of the response from the server action.
        5.  It updates its own `loginStep` state, which causes the UI to conditionally render the correct input field (API keys, phone number, code, or password).
        6.  This loop continues until the server action returns `step: 'connected'`.
        7.  It then saves the final session to `localStorage` and updates the parent component's state.

-   **`job-config-card.tsx`**
    -   **Purpose**: A controlled component for setting the basic job parameters.
    -   **Functionality**: Contains inputs for Channel ID, destination path, date range pickers (using `react-day-picker`), and media type checkboxes.
    -   **State**: Does not have its own state. It reads values from the `config` prop and calls the `setConfig` function prop to update the state in the parent `page.tsx`.

-   **`performance-card.tsx`**
    -   **Purpose**: A controlled component for advanced settings.
    -   **Functionality**: Contains sliders, inputs, and switches for concurrency, message limits, speed limits, and file overwriting. It is wrapped in a `Collapsible` component to save UI space.
    -   **State**: Like `JobConfigCard`, it is a fully controlled component, reading from and writing to the parent's `jobConfig` state.

-   **`execute-card.tsx`**
    -   **Purpose**: Manages the execution and monitoring of the archiving job.
    -   **Functionality**:
        1.  The "Start Archiving" button calls the `startArchiving` server action, passing the entire `jobConfig` and connection details.
        2.  It sets its status to `'running'` and displays an indeterminate progress bar.
        3.  **Crucial Logic**: It `await`s the completion of the `startArchiving` server action. Because the server action runs synchronously on the server, the client waits for it to finish.
        4.  When the server action returns the complete array of logs, the `ExecuteCard` updates its `logs` state, which re-renders the activity log panel.
        5.  It inspects the returned logs for error messages to determine the final status (`'success'` or `'error'`).

---

## 4. Re-creation Prompt for Firebase Studio

This section contains a detailed prompt that can be provided to a sufficiently advanced AI coding assistant (like Firebase Studio) to recreate this project from scratch.

```
Hello, Firebase Studio. I need you to create a new Next.js application called "Tele-Archiver". This application will be an interactive, web-based tool for downloading media from public Telegram channels.

**1. Core Technical Stack & Setup:**
- **Framework**: Next.js with the App Router.
- **Language**: TypeScript.
- **Styling**: Tailwind CSS.
- **UI Components**: ShadCN/UI. Initialize the project with ShadCN and add the following components: `card`, `button`, `input`, `label`, `switch`, `collapsible`, `slider`, `checkbox`, `popover`, `calendar`, `progress`, `scroll-area`, `toast`.
- **Dependencies**: Add the `telegram` library (version 2.22.1 or higher) and `lucide-react` for icons.

**2. Application Architecture:**
- The application will be a single-page interface located at `src/app/page.tsx`.
- All interactive UI must be in client components (`"use client"`).
- All backend logic, especially interaction with the `telegram` library and the server's filesystem, MUST be encapsulated in Next.js Server Actions located in the `src/app/actions/` directory. No part of the `telegram` library should be importable by a client component.
- State will be managed in the root `page.tsx` component using `useState` hooks and passed down to child components via props.

**3. Core Components & State:**
- **`src/app/page.tsx`**: This is the main component. It must manage the following state variables:
    - `connectionStatus`: `'disconnected' | 'connecting' | 'connected' | 'error'`
    - `session`, `apiId`, `apiHash`: `string`
    - `jobConfig`: An object containing all job settings (channelId, destinationPath, dates, mediaTypes, etc.).
    - `archivingStatus`: `'idle' | 'running' | 'success' | 'error'`
    - `logs`: `string[]`
- **`components/connection-card.tsx`**: A card for handling the Telegram connection. It will manage the multi-step login flow by calling a server action and conditionally rendering input fields for API keys, phone number, verification code, and 2FA password based on the server's response. It should persist the session and API keys in `localStorage`.
- **`components/job-config-card.tsx`**: A card with controlled inputs for setting the target channel, download path, date range (using `calendar` and `popover`), and media type checkboxes.
- **`components/performance-card.tsx`**: A collapsible card with controlled inputs for concurrency (slider), max messages, speed limit, and an overwrite switch.
- **`components/execute-card.tsx`**: A card to start the process. It will have a "Start Archiving" button that calls a server action. It must display the `archivingStatus`, a `progress` bar, and the `logs` in a scrollable area.

**4. Server Actions (`src/app/actions/`):**
- **`telegram-actions.ts`**:
    - Must export an async function `connect(input)`.
    - This function will manage the interactive login flow with the `telegram` library. It must handle the library's requests for phone number, code, and password by throwing specific, catchable errors, and return a structured object to the client indicating the `step` of the process (`'phone'`, `'code'`, `'password'`, `'connected'`).
- **`archiver-actions.ts`**:
    - Must export an async function `startArchiving(input)`.
    - This function will take the session and job config, connect to Telegram, iterate through messages, filter them, and use the `fs` module to download media to the specified destination path.
    - **Crucially, it must organize downloaded files into a hierarchical directory structure based on date: `<destinationPath>/<sanitized_channel_id>/<YYYY>/<MM>/<DD>/`.**
    - It should attempt to use original filenames for documents and audio, and fall back to `message.id` for photos and videos.
    - For every downloaded file, it must also generate a companion `.txt` metadata file containing details like message ID, date, and sender.
    - It must generate a detailed log of its operations and return the complete log array as its result.

**5. Styling and Layout:**
- Create a `header.tsx` and `footer.tsx`.
- Use the `Space Grotesk` font for headlines and `Inter` for body text. Load them from Google Fonts in `src/app/layout.tsx`.
- Configure a theme in `src/app/globals.css` using HSL variables. The primary color should be a vibrant blue (e.g., HSL 210, 60%, 60%), the accent should be a contrasting cyan, and the background should be a light, desaturated blue. Dark mode must be supported.
- Arrange the cards on the main page in a responsive grid: `ConnectionCard` on the left (1/3 width on desktop) and the other cards stacked on the right (2/3 width on desktop).

Please generate the complete file structure and code based on this detailed prompt.
```

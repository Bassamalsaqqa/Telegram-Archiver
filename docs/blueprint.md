# **App Name**: Tele আর্কাইভ

## Core Features:

- Connection Manager: User interface for Telegram API configuration, session management, and channel connection testing.
- Job Configuration Interface: UI for job configuration, enabling users to specify channel ID, destination path, date ranges, and media types.
- Performance Tuner: UI for managing download concurrency, speed limits and overwrite settings, optimizing performance.
- Connection Tester: Functionality to test Telegram API connection with provided credentials and channel ID using temporary client initialization.
- Media Archiving Engine: Core logic to archive media from Telegram channels using Gram.js, with date-range and media type filtering.
- Session Manager: Management of interactive Telegram login flow, session string creation and deletion, and session validation.
- Live Monitor: Real-time monitoring of archiving progress with live updates on status, queue size, and activity logs, displayed via socket.io.

## Style Guidelines:

- Primary color: HSL 210, 60%, 60% (approximately #4DA6FF). A vibrant blue to convey reliability and modernity.
- Background color: HSL 210, 20%, 95% (approximately #F0F5FA). A light, desaturated blue to ensure comfortable readability.
- Accent color: HSL 180, 70%, 50% (approximately #26BFBF). A contrasting cyan to draw attention to interactive elements.
- Font pairing: 'Space Grotesk' (sans-serif) for headlines and 'Inter' (sans-serif) for body text. 'Space Grotesk' provides a techy feel, while 'Inter' ensures readability.
- Use clean, modern icons from a library like 'Feather' or 'Lucide' to represent different media types and actions. Ensure icons are consistent and easily recognizable.
- Card-based layout with a responsive design. Cards should be well-spaced and visually distinct. Utilize Tailwind CSS grid and flexbox for optimal arrangement across devices.
- Subtle animations on button hover and progress updates to enhance interactivity. Use smooth transitions for a polished feel.
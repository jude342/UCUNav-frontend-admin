# UCUNav Admin Dashboard

Responsive web dashboard for administrators to manage UCUNav campus information and review system activity.

## Features

- Admin-only login and session handling
- Dashboard statistics and seven-day activity chart
- Create, edit, and delete buildings, facilities, waypoints, pathways, announcements, and FAQs
- Building map-pin editor and GPS coordinate fields
- Three-point map calibration management
- System settings management
- Paginated activity logs with filters
- Cloudinary image upload with URL-entry fallback

## Technology

- React 19
- TypeScript
- Vite
- React Router
- Lucide React icons
- Inter variable font
- Plain CSS

## Project structure

    src/
    ├── App.tsx       Application routing and layout
    ├── api.ts        Backend requests and data types
    ├── main.tsx      Application entry point
    ├── pages.tsx     Dashboard and administration pages
    ├── ui.tsx        Shared UI components
    ├── index.css     Dashboard styling
    └── assets/       Dashboard images and icons

## Prerequisites

- Node.js and npm
- UCUNav backend reachable from the browser
- Administrator account provisioned by the backend

## Install and run

From the ucunav-admin directory:

    npm install

Create a local .env.local file containing the backend base URL:

    VITE_API_URL=http://localhost:8080

Start the development server:

    npm run dev

Vite serves the dashboard at http://localhost:5173 by default. The backend must allow this exact origin through APP_CORS_ALLOWED_ORIGINS. For a remote backend, set VITE_API_URL to its reachable HTTPS base URL.

## Build and validation

Type-check:

    npm run typecheck

Create a production build:

    npm run build

Preview the build locally:

    npm run preview

The production files are generated in dist/ and can be deployed to a static web host. Configure VITE_API_URL at build time and allow the deployed dashboard origin in backend CORS settings.

## Authentication and uploads

Only an account with the administrator role can access admin pages. The JWT is held in sessionStorage and the dashboard clears the session after an unauthorized response.

Image upload accepts JPG, PNG, or WebP files up to 5 MB when the backend has Cloudinary configured. If upload is unavailable, enter an image URL manually.

## Security

Do not commit .env.local, passwords, tokens, database credentials, or API keys. Admin privileges are controlled by the backend and cannot be granted through public registration.

[Visit Repository Backend](https://github.com/jude342/UCUNav-backend) <br>
[Visit Repository Mobile](https://github.com/jude342/UCUNav-frontend-mobile)

# Disclosure

## AI assistance
- **Claude Code (Anthropic), model "Claude Sonnet 5.5"** wrote the application code, tests, README and this file under my direction, in phases, with an explanation and test steps after each phase. I reviewed and ran the results. It also performed a live check of the OpenAI integration with a single comparison of the sample documents.
- **OpenAI API** is used at runtime (server side only) to compare document versions. The model is set by `OPENAI_MODEL`. Its output is validated, fact-checked against the documents, and never acts without a human reviewer's approval.

## Third-party code
Installed from npm and used as libraries (each under its own licence; see the package metadata):
- **Server:** express, mongoose, zod, bcrypt, jsonwebtoken, cookie-parser, helmet, express-rate-limit, multer, pdf-parse (bundles Mozilla pdf.js), openai, dotenv.
- **Server tests:** jest, supertest, mongodb-memory-server.
- **Client:** react, react-dom, vite, @vitejs/plugin-react.
- No UI component library, icon pack or CSS framework is used. The icons are small inline SVG paths written for this project in the style of common stroke icon sets.
- Test PDFs (`server/tests/fixtures`) were generated locally from plain text with the operating system's print tools. They contain no third-party content.

## Data
All data is fictional (Cedar Heights, Maple Court, `*.example.test` emails). No real client data and no live credentials are in the repository; only `server/.env.example` is committed.

## Actual hours spent
_(to be filled in by me)_ ______ hours

# The Moriah Project

The Moriah Project is a community platform for people grieving the loss of someone to suicide, providing a dedicated space to express what they wish they could say through writing, reflection, and remembrance.

**Live application:** https://moriahproject.org

## Mission

The Moriah Project aims to create a compassionate, accessible, and secure environment where individuals can share their experiences of grief and honor the memories of those they have lost.

## Key Features

- User registration and authentication
- Secure password recovery
- Creation and publication of memorial posts
- Browsing community memorial posts
- Personal post management
- User profile management
- Account deletion
- Role-based administration

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | Next.js, React, TypeScript |
| Styling | Tailwind CSS, shadcn/ui |
| Backend | Node.js, Express, TypeScript |
| Database | PostgreSQL, Supabase |
| Authentication | JWT |
| Email | Resend |
| Frontend Hosting | Vercel |
| Backend Hosting | Fly.io |
| CI/CD | GitHub Actions |
| Testing | Jest, Supertest |
| Validation | Zod |
| Security Analysis | CodeQL |

## Architecture Overview

The application uses a decoupled frontend and backend architecture. The frontend communicates with an Express REST API, which manages application logic, authentication, authorization, and database operations.

See [Architecture Documentation](docs/ARCHITECTURE.md) for additional details.

## Engineering Practices

- Type-safe application development
- RESTful API design
- Input validation
- Parameterized database queries
- Version-controlled database migrations
- Automated testing
- Continuous integration
- Environment-based configuration
- Security-focused development

## Development Setup

Use Node.js 24 LTS. With nvm, run `nvm install` and `nvm use` from the repository root. Use `npm ci` in the root, frontend, and backend to install from the checked-in lockfiles.

Refer to the frontend and backend configuration files for dependencies, environment variables, and development commands.

Never commit credentials or populated environment files.

## Project Status

The Moriah Project is actively maintained and under continuous development.

Current priorities include:

- Production security and reliability
- Automated test coverage
- Community safety and moderation
- Accessibility
- Infrastructure automation
- User experience improvements

See the [Project Roadmap](docs/ROADMAP.md) for planned development milestones.

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Roadmap](docs/ROADMAP.md)
- [Security](SECURITY.md)
- [AI Agent Instructions](AGENTS.md)

## Motivation

The Moriah Project was created to provide a dedicated space for people to process grief through writing, reflection, and remembrance after losing someone to suicide.

## Ownership and Licensing

The Moriah Project and its original source code are owned by **gojoego LLC**.

Copyright © 2025–2026 gojoego LLC. All rights reserved.

This repository is publicly viewable for portfolio and demonstration purposes.

No license is granted for reuse, modification, or distribution of the original project code. Third-party dependencies remain subject to their respective licenses.

See [LICENSE](LICENSE) for additional information.

# The Moriah Project — Roadmap

## Vision

Create a compassionate, accessible, secure, and sustainable online community for individuals grieving the loss of someone to suicide.

## Milestone 1 — Core Platform

Status: Completed

- [x] Establish frontend architecture
- [x] Establish backend REST API
- [x] Configure PostgreSQL database
- [x] Implement user registration
- [x] Implement user authentication
- [x] Implement protected routes
- [x] Implement memorial post CRUD operations
- [x] Implement public post browsing
- [x] Implement password recovery
- [x] Integrate transactional email
- [x] Deploy frontend and backend
- [x] Establish continuous integration

## Milestone 2 — Account and Community Management

Status: In progress

- [x] Implement display name editing
- [x] Implement account deletion
- [x] Establish administrative portal foundation
- [x] Establish community guidelines
- [ ] Review administrative permissions
- [ ] Improve content moderation workflows
- [ ] Implement content reporting
- [ ] Improve user profile functionality
- [ ] Establish moderation procedures

## Milestone 3 — Privacy and Community Safety

- [ ] Establish privacy policy
- [ ] Establish terms of service
- [ ] Implement policy acceptance workflow
- [ ] Review data collection and retention practices
- [ ] Verify hosted account deletion, backup retention and anonymous-preservation behavior
- [ ] Create a suicide-loss resource guide
- [ ] Review crisis support resources
- [ ] Conduct accessibility review
- [ ] Establish community safety procedures

## Milestone 4 — Production Reliability and Security

- [ ] Integrate application error monitoring
- [ ] Establish production alerting
- [ ] Expand backend test coverage
- [ ] Establish isolated test database
- [ ] Implement end-to-end browser testing
- [ ] Complete the [hosted beta security checks](context/beta-security-readiness.md)
- [ ] Plan same-site HttpOnly session cookies and CSRF protection
- [ ] Evaluate shared abuse budgets and account-lockout mitigation for multi-machine deployments
- [ ] Review dependency security
- [ ] Document backup and recovery procedures
- [ ] Establish incident response procedures

## Milestone 5 — Developer Experience and Infrastructure

- [ ] Maintain architecture documentation
- [ ] Maintain AI agent instructions
- [ ] Establish architecture decision records
- [ ] Improve local development setup
- [ ] Complete the hosted Node.js 24 LTS rollout. Verify the GitHub Actions checks, Vercel build and functions, and Fly.io health after release.
- [ ] Standardize pull request documentation
- [ ] Implement infrastructure as code using Terraform
- [ ] Add manual production deployment approval and confirm the protected GitHub environment and ruleset support it.
- [ ] Establish a staging environment with isolated data and secrets for deployment and rollback rehearsal.
- [ ] Review infrastructure costs

## Milestone 6 — User Experience and Accessibility

- [ ] Improve authentication state management
- [ ] Improve responsive layouts
- [ ] Improve loading and error states
- [ ] Review keyboard navigation
- [ ] Review screen reader compatibility
- [ ] Evaluate Progressive Web App functionality
- [ ] Improve mobile experience

## Milestone 7 — Community Growth and Sustainability

- [ ] Establish community outreach strategy
- [ ] Explore partnerships with suicide-loss support organizations
- [ ] Establish sustainable moderation processes
- [ ] Evaluate nonprofit formation
- [ ] Explore grants and funding opportunities
- [ ] Establish long-term governance and maintenance practices

## Development Principles

- Prioritize user safety and privacy.
- Prioritize reliability over feature quantity.
- Avoid unnecessary recurring costs.
- Introduce features incrementally.
- Validate changes through automated testing.
- Maintain accessibility and compassionate design.
- Avoid engagement mechanisms that exploit grief or emotional vulnerability.

## Roadmap Management

This roadmap describes high-level development objectives.

Individual implementation tasks, bugs, and feature requests should be tracked through GitHub Issues.

Priorities may change based on community needs, security concerns, available resources, and technical dependencies.

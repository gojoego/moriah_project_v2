# Security Policy

## Overview

The Moriah Project is committed to protecting the privacy, security, and dignity of its users.

Because the platform serves individuals experiencing grief following suicide loss, user-generated content and personal information must be handled with particular care.

## Supported Versions

Security updates are prioritized for the current production version of The Moriah Project.

Historical versions and development branches are not guaranteed to receive security updates.

## Reporting a Vulnerability

If you discover a potential security vulnerability, please report it privately through the project's designated security reporting channel.

Do not create a public GitHub issue containing vulnerability details, credentials, personal information, or exploit instructions.

Please include:

- A description of the vulnerability
- The affected component or endpoint
- Steps to reproduce the issue
- Potential security impact
- Relevant technical details

Do not include real user data in vulnerability reports.

## Responsible Disclosure

Security researchers are requested to:

- Avoid accessing, modifying, or deleting user data.
- Avoid disrupting application availability.
- Avoid testing with real user accounts without authorization.
- Avoid social engineering or denial-of-service testing.
- Report vulnerabilities privately.
- Allow a reasonable opportunity for investigation and remediation before public disclosure.

## Security Principles

The project follows these security principles:

- Least privilege
- Defense in depth
- Secure handling of credentials
- Backend-enforced authorization
- Input validation
- Data minimization
- Secure-by-default configuration
- Separation of production and development environments

## Application Security

Security controls include:

- Password hashing
- JWT authentication
- Role-based access control
- Resource ownership verification
- Parameterized database queries
- Input validation
- Expiring password reset tokens
- Security headers
- Rate limiting
- Restricted CORS configuration

## Secrets Management

Credentials and secrets must not be committed to version control.

Sensitive configuration includes:

- Database connection credentials
- JWT signing secrets
- Email service API keys
- Deployment credentials
- Infrastructure access tokens

Environment variables and platform-managed secrets should be used for sensitive configuration.

Compromised credentials must be revoked or rotated promptly.

## User Data Protection

- Collect only information necessary for application functionality.
- Restrict access to personal information.
- Do not use production user data for development or testing.
- Do not log credentials, authentication tokens, or sensitive memorial content.
- Review third-party integrations for privacy and security implications.
- Enforce authorization for user data access and modification.

## Dependency Security

Dependencies should be reviewed and updated regularly.

Security analysis and automated validation are incorporated into the development workflow.

New dependencies should be evaluated for maintenance status, security risks, licensing, and necessity.

## Security Incident Response

When a potential security incident is identified:

1. Assess the scope and severity.
2. Contain the affected systems.
3. Protect relevant evidence without unnecessarily exposing user information.
4. Revoke or rotate compromised credentials.
5. Investigate the root cause.
6. Implement and validate remediation.
7. Assess applicable notification obligations.
8. Document lessons learned and preventive measures.

## Ownership

The Moriah Project is owned and maintained by gojoego LLC.
# Contact form setup

The contact form sends enquiries to info@brandinnovationdesign.co.za via SMTP. It uses server.py, a Python standard-library server, and does not require the visitor to use an email app.

Before it can send, configure an authenticated SMTP account with TLS and a verified sender address. Set environment variables securely on the host (do not put credentials in the website files):

- SMTP_HOST: the provider's SMTP host
- SMTP_PORT: 587 for STARTTLS or 465 for SSL
- SMTP_SECURITY: starttls or ssl
- SMTP_USER: SMTP username
- SMTP_PASSWORD: SMTP password or app password
- SMTP_FROM: verified sender email address (defaults to SMTP_USER)
- PORT: optional HTTP port (default 8000)

Then run `python3 server.py`. The recipient is configured in server.py; visitor addresses are used in Reply-To. The server must run on the same origin as the site, with `/api/contact` routed to it. A static-only host cannot run this Python server without adapting the endpoint. There is an in-memory basic rate limit and a honeypot; production deployments should use durable rate limiting and a spam protection service. Never store SMTP passwords in the repository. Set up the host's environment variables via its secret management interface.

Without SMTP credentials, submissions show an error and no email is sent. A successful SMTP response means the mail server accepted the message; it does not guarantee inbox delivery.

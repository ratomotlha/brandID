# Brand ID website demo

## Run locally

Requires Python 3.9 or newer. Run from this directory:

    python3 server.py

Open http://localhost:8000. The website is a multi-page demo with a Python server for the contact and events endpoints. A static-only host will serve the pages but cannot run these endpoints without a compatible backend.

## Events connection

The events manager spreadsheet already exists; see EVENTS_SETUP.md. Set `EVENTS_SCRIPT_URL` on the server to the deployed Google Apps Script web app URL, then restart the server. Use the URL that was shared in the project conversation. Do not publish the private spreadsheet: it stores attendee details and Zoom links. Free bookings and confirmation emails must be tested end-to-end before real use. Paid bookings are disabled until a payment provider is integrated. Public booking requires production-grade anti-abuse controls, a privacy notice and a security review.

## Contact form

The enquiry form requires a configured SMTP service. See CONTACT_SETUP.md. Without this configuration, the form will display an error; it does not send a message. Never put email credentials into the website files.

## Deploying

Choose a host that can run a long-lived Python web server and provide environment variables. Set PORT if required by the host. This demo uses the Python standard library; no third-party packages are needed. A platform designed for static sites or serverless functions requires an adapted server/backend. The Arena sandbox preview is not a permanent production deployment.

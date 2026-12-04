"""Brand ID site and contact form. Configure SMTP via environment variables."""
import json
import os
import re
import smtplib
import ssl
import time
import urllib.request
import urllib.error
from collections import defaultdict, deque
from email.message import EmailMessage
from email.utils import parseaddr
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent
RECIPIENT = 'info@brandinnovationdesign.co.za'
MAX_BODY = 16000
attempts = defaultdict(deque)
TOPICS = {'Business growth and strategy', 'Networking and partnerships', 'Coffee Culture', 'Growth Currency', 'Something else'}

class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def do_GET(self):
        if self.path == '/api/events':
            return self.events_proxy(None)
        return super().do_GET()

    def events_proxy(self, data):
        endpoint = os.environ.get('EVENTS_SCRIPT_URL', '')
        if not re.fullmatch(r'https://script\.google\.com/macros/s/[A-Za-z0-9_-]+/exec', endpoint):
            return self.respond(503, {'ok': False, 'error': 'The events service has not been connected yet.'})
        try:
            req = urllib.request.Request(endpoint, data=data, headers={'Content-Type': 'application/json'} if data else {}, method='POST' if data else 'GET')
            with urllib.request.urlopen(req, timeout=25) as response:
                result = json.loads(response.read(100000))
            return self.respond(200, result)
        except (OSError, ValueError, urllib.error.URLError):
            return self.respond(503, {'ok': False, 'error': 'Events are temporarily unavailable. Please try again later.'})

    def do_POST(self):
        if self.path == '/api/bookings':
            origin = self.headers.get('Origin')
            if origin and urlparse(origin).netloc != self.headers.get('Host'):
                return self.respond(403, {'error': 'Request origin not permitted.'})
            try:
                size = int(self.headers.get('Content-Length', '0'))
                if not 0 < size <= 5000 or self.headers.get_content_type() != 'application/json':
                    return self.respond(400, {'error': 'Invalid request.'})
                data = self.rfile.read(size)
                json.loads(data)
            except (ValueError, TypeError):
                return self.respond(400, {'error': 'Invalid request.'})
            return self.events_proxy(data)
        if self.path != '/api/contact':
            return self.respond(404, {'error': 'Not found.'})
        origin = self.headers.get('Origin')
        if origin and urlparse(origin).netloc != self.headers.get('Host'):
            return self.respond(403, {'error': 'Request origin not permitted.'})
        key = self.client_address[0]
        now = time.monotonic()
        bucket = attempts[key]
        while bucket and bucket[0] < now - 3600:
            bucket.popleft()
        if len(bucket) >= 10:
            return self.respond(429, {'error': 'Too many attempts. Please try again later.'})
        bucket.append(now)
        try:
            size = int(self.headers.get('Content-Length', '0'))
            if not 0 < size <= MAX_BODY:
                return self.respond(413, {'error': 'Message is too large.'})
            if self.headers.get_content_type() != 'application/json':
                return self.respond(415, {'error': 'Invalid request format.'})
            data = json.loads(self.rfile.read(size))
            if not isinstance(data, dict):
                raise ValueError('Invalid data')
            if str(data.get('website', '')).strip():
                return self.respond(200, {'ok': True})
            name = get_field(data, 'name', 100, required=True)
            email = get_field(data, 'email', 254, required=True)
            business = get_field(data, 'business', 150)
            topic = get_field(data, 'topic', 100, required=True)
            message = get_field(data, 'message', 3000, required=True)
            if any('\n' in v or '\r' in v for v in (name, email, business, topic)):
                raise ValueError('Please check the fields and try again.')
            if topic not in TOPICS or not re.fullmatch(r'[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+', email) or parseaddr(email)[1] != email:
                raise ValueError('Please provide a valid email and topic.')
            send_message(name, email, business, topic, message)
        except (ValueError, TypeError, json.JSONDecodeError) as e:
            return self.respond(400, {'error': str(e) or 'Please check your details.'})
        except (OSError, smtplib.SMTPException, RuntimeError):
            return self.respond(503, {'error': 'We could not send your message right now. Please try again or email us directly.'})
        return self.respond(200, {'ok': True})

    def respond(self, status, payload):
        body = json.dumps(payload).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(body)

def get_field(data, key, limit, required=False):
    value = data.get(key, '')
    if not isinstance(value, str):
        raise ValueError('Please check your details.')
    value = value.strip()
    if len(value) > limit or (required and not value):
        raise ValueError('Please complete all required fields within the length limits.')
    return value

def send_message(name, email, business, topic, message):
    host = os.environ.get('SMTP_HOST', '')
    username = os.environ.get('SMTP_USER', '')
    password = os.environ.get('SMTP_PASSWORD', '')
    sender = os.environ.get('SMTP_FROM', username)
    if not all((host, username, password, sender)):
        raise RuntimeError('SMTP is not configured')
    port = int(os.environ.get('SMTP_PORT', '587'))
    mode = os.environ.get('SMTP_SECURITY', 'starttls').lower()
    if mode not in ('starttls', 'ssl'):
        raise RuntimeError('Unsupported SMTP security')
    mail = EmailMessage()
    mail['From'] = sender
    mail['To'] = RECIPIENT
    mail['Reply-To'] = email
    mail['Subject'] = 'Brand ID enquiry: ' + topic
    mail.set_content(f'Name: {name}\nEmail: {email}\nBusiness: {business or "Not provided"}\nTopic: {topic}\n\nMessage:\n{message}\n')
    ctx = ssl.create_default_context()
    if mode == 'ssl':
        client = smtplib.SMTP_SSL(host, port, timeout=15, context=ctx)
    else:
        client = smtplib.SMTP(host, port, timeout=15)
    with client:
        if mode == 'starttls':
            client.ehlo()
            client.starttls(context=ctx)
            client.ehlo()
        client.login(username, password)
        client.send_message(mail)

if __name__ == '__main__':
    port = int(os.environ.get('PORT', '8000'))
    print(f'Brand ID running on port {port}', flush=True)
    ThreadingHTTPServer(('0.0.0.0', port), Handler).serve_forever()

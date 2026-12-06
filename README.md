# Brandbase website

Single-page static site for brandbase.co.nz. There is no build step: `index.html` is the whole site (HTML, CSS, JS and images are all inside it).

## Edit
Change `index.html`, commit, and push to `main`. The host redeploys automatically.

## Preview locally
Open `index.html` in a browser, or run `python3 -m http.server 8000` and visit http://localhost:8000.

## Contact form (Resend)
The contact form posts to `api/contact.js`. For each message it emails you the visitor's details and emails the visitor a confirmation, both with Brandbase branding. In Vercel (Project, Settings, Environment Variables) add:
- `RESEND_API_KEY`: a Resend API key with "Sending access"
- `TICKET_TO_EMAIL`: james@brandbase.co.nz (where messages are delivered)
- `TICKET_FROM_EMAIL`: an address on a domain you verified in Resend, e.g. hello@updates.brandbase.co.nz
Then redeploy. Never put the API key in `index.html`.

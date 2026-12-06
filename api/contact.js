// Vercel serverless function for the website contact form (uses Resend).
// On submit it sends two emails:
//   1. a Brandbase-branded notification to you with all of the visitor's details
//   2. a Brandbase-branded confirmation to the visitor
// Secrets live in Vercel environment variables, never in the website code:
//   RESEND_API_KEY      your Resend API key (Sending access)
//   TICKET_TO_EMAIL     where enquiries are delivered, e.g. james@brandbase.co.nz
//   TICKET_FROM_EMAIL   a sender address on a domain verified in Resend, e.g. hello@updates.brandbase.co.nz
const SITE = 'https://brandbase.co.nz';
const PHONE = '021 0840 3424';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clean = (v, n) => String(v || '').replace(/[\r\n]+/g, ' ').trim().slice(0, n);

const wrap = (heading, inner) =>
  '<div style="background:#faf9f6;padding:24px 12px;font-family:Arial,Helvetica,sans-serif;">' +
  '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e7e5df;">' +
  '<tr><td style="height:6px;background:#f26a12;font-size:0;line-height:0;">&nbsp;</td></tr>' +
  '<tr><td style="padding:24px 28px 0;"><a href="' + SITE + '"><img src="' + SITE + '/signature-logo.png" height="34" alt="Brandbase" style="border:0;display:block;"></a></td></tr>' +
  '<tr><td style="padding:8px 28px 28px;color:#111111;font-size:15px;line-height:1.6;"><h2 style="margin:14px 0 14px;font-size:20px;color:#111111;">' + heading + '</h2>' + inner + '</td></tr>' +
  '<tr><td style="padding:16px 28px;background:#111111;color:#cfcfca;font-size:12px;">Brandbase &middot; In-store sampling for Auckland supermarkets &middot; <a href="' + SITE + '" style="color:#f26a12;text-decoration:none;">brandbase.co.nz</a></td></tr>' +
  '</table></div>';
const row = (label, value) => '<tr><td style="padding:6px 14px 6px 0;color:#5b5b57;vertical-align:top;white-space:nowrap;">' + label + '</td><td style="padding:6px 0;">' + value + '</td></tr>';

async function send(key, payload) {
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!r.ok) console.error('Resend error', r.status, await r.text());
  return r.ok;
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false });
  }
  const key = process.env.RESEND_API_KEY;
  const to = process.env.TICKET_TO_EMAIL;
  const from = process.env.TICKET_FROM_EMAIL;
  if (!key || !to || !from) return res.status(500).json({ ok: false, error: 'not_configured' });

  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = {}; } }
  b = b || {};
  if (b.website) return res.status(200).json({ ok: true }); // hidden spam-trap field was filled in

  const name = clean(b.name, 80);
  const email = clean(b.email, 150).toLowerCase();
  const phone = clean(b.phone, 40);
  const company = clean(b.company, 150);
  const message = String(b.message || '').trim().slice(0, 3000);
  if (!name || !message || !EMAIL_RE.test(email)) return res.status(400).json({ ok: false, error: 'invalid' });

  try {
    // 1. Notification to Brandbase with every detail
    const details =
      '<table role="presentation" cellpadding="0" cellspacing="0" style="font-size:15px;">' +
      row('Name', esc(name)) +
      row('Email', '<a href="mailto:' + esc(email) + '" style="color:#f26a12;">' + esc(email) + '</a>') +
      (phone ? row('Phone', '<a href="tel:' + esc(phone.replace(/[^+\d]/g, '')) + '" style="color:#f26a12;">' + esc(phone) + '</a>') : '') +
      (company ? row('Company or product', esc(company)) : '') +
      '</table>' +
      '<p style="margin:18px 0 6px;color:#5b5b57;">Message</p>' +
      '<div style="background:#faf9f6;border-left:4px solid #f26a12;padding:12px 16px;border-radius:6px;">' + esc(message).replace(/\n/g, '<br>') + '</div>' +
      '<p style="margin:18px 0 0;color:#5b5b57;font-size:13px;">Hit reply to respond to ' + esc(name) + ' directly.</p>';
    const ownerText = ['New enquiry from brandbase.co.nz', '', 'Name: ' + name, 'Email: ' + email, phone ? 'Phone: ' + phone : null, company ? 'Company or product: ' + company : null, '', 'Message:', message].filter((l) => l !== null).join('\n');
    const ownerOk = await send(key, {
      from: 'Brandbase Website <' + from + '>',
      to: [to],
      reply_to: email,
      subject: 'New enquiry from ' + name,
      text: ownerText,
      html: wrap('New enquiry from ' + esc(name), details),
    });
    if (!ownerOk) return res.status(502).json({ ok: false, error: 'send_failed' });

    // 2. Confirmation to the visitor (a failure here should not fail the form)
    const first = esc(name.split(' ')[0]);
    const confirmHtml = wrap('Thanks for getting in touch',
      '<p style="margin:0 0 12px;">Hi ' + first + ',</p>' +
      '<p style="margin:0 0 12px;">We have received your message and will get back to you as soon as we can.</p>' +
      '<p style="margin:0 0 12px;">If it is urgent, you can call us on <a href="tel:+642108403424" style="color:#f26a12;">' + PHONE + '</a>.</p>' +
      '<p style="margin:18px 0 0;">Talk soon,<br><b>The Brandbase team</b></p>');
    const confirmText = 'Hi ' + name.split(' ')[0] + ',\n\nWe have received your message and will get back to you as soon as we can.\n\nIf it is urgent, you can call us on ' + PHONE + '.\n\nTalk soon,\nThe Brandbase team\nbrandbase.co.nz';
    try {
      await send(key, { from: 'Brandbase <' + from + '>', to: [email], reply_to: to, subject: 'We have received your message | Brandbase', text: confirmText, html: confirmHtml });
    } catch (e) { console.error('Confirmation email failed', e); }

    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error('Contact form failed', e);
    return res.status(502).json({ ok: false, error: 'send_failed' });
  }
};

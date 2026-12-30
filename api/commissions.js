export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  const { name, email, message, website } = req.body ?? {};
  if (website || ![name, email, message].every(v => typeof v === 'string' && v.trim())
      || name.length > 100 || message.length > 5000 || email.length > 254
      || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return res.status(400).json({ ok: false });
  }
  const key = process.env.RESEND_API_KEY;
  if (!key) return res.status(503).json({ ok: false });
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: process.env.RESEND_FROM || 'onboarding@resend.dev',
        to: 'denisssendagire22@gmail.com',
        reply_to: email,
        subject: 'New enquiry from SND Commissions',
        text: `${name} <${email}>\n\n${message}`,
      }),
    });
    return res.status(response.ok ? 200 : 502).json({ ok: response.ok });
  } catch {
    return res.status(502).json({ ok: false });
  }
}

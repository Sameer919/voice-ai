const RESEND_API_URL = 'https://api.resend.com/emails';
const SENDGRID_API_URL = 'https://api.sendgrid.com/v3/mail/send';
const MAILGUN_API_URL = 'https://api.mailgun.net/v3';

export async function sendEmail({ to, subject, body, provider = 'resend', apiKey, from = 'Sophia AI <onboarding@resend.dev>' }) {
  if (!apiKey) {
    throw new Error(`${provider} API key not configured.`);
  }

  if (provider === 'resend') {
    return sendViaResend({ to, subject, body, apiKey, from });
  } else if (provider === 'sendgrid') {
    return sendViaSendGrid({ to, subject, body, apiKey, from });
  } else if (provider === 'mailgun') {
    return sendViaMailgun({ to, subject, body, apiKey, from });
  } else {
    throw new Error(`Unknown email provider: ${provider}`);
  }
}

async function sendViaResend({ to, subject, body, apiKey, from }) {
  const response = await fetch(RESEND_API_URL, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject,
      html: body.replace(/\n/g, '<br>'),
      text: body,
    }),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.message || `Resend API error: ${response.status}`);
  }

  return response.json();
}

async function sendViaSendGrid({ to, subject, body, apiKey, from }) {
  const response = await fetch(SENDGRID_API_URL, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      personalizations: [{ to: [{ email: to }], subject }],
      from: { email: from.split('<')[1]?.replace('>', '') || from, name: from.split('<')[0]?.trim() || 'Sophia AI' },
      content: [
        { type: 'text/plain', value: body },
        { type: 'text/html', value: body.replace(/\n/g, '<br>') },
      ],
    }),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.errors?.[0]?.message || `SendGrid API error: ${response.status}`);
  }

  return { success: true };
}

async function sendViaMailgun({ to, subject, body, apiKey, from }) {
  const domain = apiKey.split('-')[0];
  const url = `${MAILGUN_API_URL}/${domain}/messages`;

  const formData = new FormData();
  formData.append('from', from);
  formData.append('to', to);
  formData.append('subject', subject);
  formData.append('text', body);
  formData.append('html', body.replace(/\n/g, '<br>'));

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Authorization': `Basic ${btoa(`api:${apiKey}`)}`,
    },
    body: formData,
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.message || `Mailgun API error: ${response.status}`);
  }

  return response.json();
}
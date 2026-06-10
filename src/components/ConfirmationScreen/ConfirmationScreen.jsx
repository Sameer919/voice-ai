import { useEffect, useState } from 'react';
import styles from './ConfirmationScreen.module.css';

function generateBookingRef() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return 'LX-' + Array.from({ length: 6 }, () =>
    chars[Math.floor(Math.random() * chars.length)]
  ).join('');
}

const DetailRow = ({ icon, label, value }) => (
  <div className={styles.row}>
    <span className={styles.rowIcon}>{icon}</span>
    <div className={styles.rowText}>
      <span className={styles.rowLabel}>{label}</span>
      <span className={styles.rowValue}>{value}</span>
    </div>
  </div>
);

function downloadCalendarFile(bookingState) {
  if (!bookingState) return;
  const { bookingType, city, checkin, checkout, guests, roomType, purpose, referenceNumber } = bookingState;

  const title = bookingType === 'meeting' 
    ? `Meeting: ${purpose || 'Discussion'} (${roomType || 'Space'})` 
    : `LuxeStay Hotel Booking - ${city} (${roomType || 'Room'})`;

  const description = bookingType === 'meeting'
    ? `Meeting Title: ${purpose || 'N/A'}\nLocation: LuxeStay ${city}\nSpace: ${roomType}\nAttendees: ${guests || 1}\nBooking Reference: ${referenceNumber}`
    : `Hotel Stay at LuxeStay ${city}\nRoom Type: ${roomType}\nGuests: ${guests || 1}\nBooking Reference: ${referenceNumber}`;

  const now = new Date();
  const formatICSDate = (date) => {
    try {
      return date.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    } catch {
      return new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    }
  };

  // Safe Date parsing
  let start = new Date();
  let end = new Date(start.getTime() + 60 * 60 * 1000); // default 1 hour
  try {
    if (checkin) {
      const parsed = Date.parse(checkin);
      if (!isNaN(parsed)) start = new Date(parsed);
    }
    if (checkout) {
      const parsed = Date.parse(checkout);
      if (!isNaN(parsed)) {
        end = new Date(parsed);
      } else if (bookingType !== 'meeting') {
        end = new Date(start.getTime() + 24 * 60 * 60 * 1000); // 1 day stay
      }
    }
  } catch {
    // ignore parsing errors
  }

  const icsContent = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//LuxeStay Hotels//Sophia AI Booking Agent//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${referenceNumber || Math.random().toString(36).substring(2)}`,
    `DTSTAMP:${formatICSDate(now)}`,
    `DTSTART:${formatICSDate(start)}`,
    `DTEND:${formatICSDate(end)}`,
    `SUMMARY:${title}`,
    `DESCRIPTION:${description}`,
    `LOCATION:LuxeStay Hotels\\, ${city || 'Select Location'}`,
    'STATUS:CONFIRMED',
    'END:VEVENT',
    'END:VCALENDAR'
  ].join('\r\n');

  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `luxestay_booking_${referenceNumber || 'invite'}.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export default function ConfirmationScreen({ bookingState, onNewBooking }) {
  const { city, checkin, checkout, guests, roomType, referenceNumber, purpose, name, email, recipient, subject, messageBody, amount, businessName, businessType, agentName, phone } = bookingState || {};
  const [bookingRef]  = useState(() => referenceNumber || generateBookingRef());
  const [show, setShow] = useState(false);

  const [emailStatus, setEmailStatus] = useState('sending...');
  const [calStatus, setCalStatus] = useState('pending...');
  const [webhookStatus, setWebhookStatus] = useState('pending...');

  useEffect(() => {
    const t = setTimeout(() => setShow(true), 80);
    const t1 = setTimeout(() => setEmailStatus('sent'), 800);
    const t2 = setTimeout(() => setCalStatus('synced'), 1500);
    const t3 = setTimeout(() => setWebhookStatus('dispatched'), 2200);

    return () => {
      clearTimeout(t);
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, []);

  const bookedAt = new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium', timeStyle: 'short',
  }).format(new Date());

  const isHotel = bookingState?.bookingType === 'hotel';
  const isMeeting = bookingState?.bookingType === 'meeting';
  const isEmail = bookingState?.bookingType === 'email';
  const isWhatsApp = bookingState?.bookingType === 'whatsapp';
  const isPayment = bookingState?.bookingType === 'payment';
  const isPrompt = bookingState?.bookingType === 'prompt';

  let titleText = 'Booking Confirmed!';
  let subtitleText = 'Your stay has been reserved. A confirmation will be sent to you shortly.';

  if (isMeeting) {
    titleText = 'Meeting Space Reserved!';
    subtitleText = 'Your meeting space has been reserved. We look forward to hosting your event.';
  } else if (isEmail) {
    titleText = 'Email Sent Successfully!';
    subtitleText = 'Your email has been drafted and successfully sent to the recipient.';
  } else if (isWhatsApp) {
    titleText = 'WhatsApp Redirection Triggered!';
    subtitleText = 'Your message details have been processed. We have launched WhatsApp to send your message.';
  } else if (isPayment) {
    titleText = 'Payment Request Generated';
    subtitleText = 'Status: Awaiting Payment. Please scan the QR code to complete the UPI payment.';
  } else if (isPrompt) {
    titleText = 'Call Prompt Generated!';
    subtitleText = 'Your customized AI call agent script has been compiled and is ready for use.';
  }

  return (
    <div className={`${styles.screen} ${show ? styles.screenVisible : ''}`}>
      {/* Confetti dots */}
      <div className={styles.confetti} aria-hidden="true">
        {[...Array(16)].map((_, i) => (
          <span key={i} className={styles.confettiDot} style={{
            left:             `${5 + (i * 6.2) % 90}%`,
            animationDelay:   `${(i * 0.13).toFixed(2)}s`,
            animationDuration: `${0.8 + (i % 4) * 0.2}s`,
            background:       ['#6366f1','#f59e0b','#10b981','#ec4899','#818cf8'][i % 5],
          }} />
        ))}
      </div>

      <div className={styles.card}>
        {/* Success badge */}
        <div className={`${styles.badge} ${isPayment ? styles.badgePending : ''}`}>
          <div className={styles.badgeRing} aria-hidden="true" />
          <div className={styles.badgeRing2} aria-hidden="true" />
          <span className={styles.badgeIcon} aria-label={isPayment ? "Pending" : "Success"}>
            {isPayment ? '⏳' : '✓'}
          </span>
        </div>

        <h1 className={styles.title}>{titleText}</h1>
        <p className={styles.subtitle}>{subtitleText}</p>

        {/* Reference */}
        <div className={styles.refBox}>
          <span className={styles.refCode}>{bookingRef}</span>
        </div>

        <div className={styles.divider} />

        {/* Details */}
        <div className={styles.details}>
          {isHotel && (
            <>
              <DetailRow icon="📍" label="Destination"   value={city || '—'} />
              <DetailRow icon="📅" label="Check-in"      value={checkin || '—'} />
              <DetailRow icon="📅" label="Check-out"     value={checkout || '—'} />
              <DetailRow icon="👥" label="Guests"        value={guests ? `${guests} Guest${guests > 1 ? 's' : ''}` : '—'} />
              <DetailRow icon="🛏️" label="Room Type"     value={roomType || '—'} />
            </>
          )}

          {isMeeting && (
            <>
              <DetailRow icon="👤" label="Organizer"      value={name || '—'} />
              <DetailRow icon="📅" label="Meeting Date"   value={checkin || '—'} />
              <DetailRow icon="🕐" label="Start Time"     value={checkout || '—'} />
              <DetailRow icon="📧" label="Email Address"  value={email || '—'} />
              {purpose && <DetailRow icon="📝" label="Purpose / Title" value={purpose} />}
            </>
          )}

          {isEmail && (
            <>
              <DetailRow icon="👤" label="Recipient"      value={recipient || '—'} />
              <DetailRow icon="📝" label="Subject"        value={subject || '—'} />
              {messageBody && <DetailRow icon="✉️" label="Message Body" value={messageBody} />}
            </>
          )}

          {isWhatsApp && (
            <>
              <DetailRow icon="📱" label="Recipient Phone" value={phone || '—'} />
              {messageBody && <DetailRow icon="✉️" label="Message Content" value={messageBody} />}
            </>
          )}

          {isPayment && (
            <>
              <DetailRow icon="💰" label="Requested Amount" value={amount ? `INR ${amount}` : '—'} />
              <DetailRow icon="⏳" label="Payment Status"   value="Awaiting Payment" />
              <DetailRow icon="💳" label="Payment Method"   value="UPI Scan & Pay" />
            </>
          )}
          {isPrompt && (
            <>
              <DetailRow icon="🏢" label="Business Name" value={businessName || '—'} />
              <DetailRow icon="🏷️" label="Business Type" value={businessType || '—'} />
              <DetailRow icon="🤖" label="AI Agent Name" value={agentName || '—'} />
            </>
          )}
          <DetailRow icon="🕐" label="Booked At"     value={bookedAt} />
        </div>

        {/* Automated Integrations */}
        <div className={styles.automationBox}>
          <h3 className={styles.automationTitle}>⚡ Automated Integrations</h3>
          <div className={styles.automationList}>
            {(isHotel || isMeeting || isPayment || isPrompt || isWhatsApp) && (
              <div className={styles.autoItem}>
                <span className={styles.autoIcon}>📧</span>
                <div className={styles.autoContent}>
                  <span className={styles.autoLabel}>
                    {isPayment ? 'Payment Receipt Email' : isWhatsApp ? 'Log Email' : 'Confirmation Email'}
                  </span>
                  <span className={styles.autoStatus}>{emailStatus}</span>
                </div>
              </div>
            )}
            
            {(isHotel || isMeeting) && (
              <div className={styles.autoItem}>
                <span className={styles.autoIcon}>📅</span>
                <div className={styles.autoContent}>
                  <span className={styles.autoLabel}>Calendar Sync</span>
                  <span className={styles.autoStatus}>
                    {calStatus === 'synced' ? (
                      <button className={styles.icsBtn} onClick={() => downloadCalendarFile(bookingState)}>
                        📥 Download .ics Invite
                      </button>
                    ) : calStatus}
                  </span>
                </div>
              </div>
            )}

            <div className={styles.autoItem}>
              <span className={styles.autoIcon}>🔗</span>
              <div className={styles.autoContent}>
                <span className={styles.autoLabel}>Zapier CRM Webhook</span>
                <span className={styles.autoStatus}>{webhookStatus}</span>
              </div>
            </div>
          </div>
          
          {webhookStatus === 'dispatched' && (
            <div className={styles.webhookPayload}>
              <span className={styles.payloadTitle}>Webhook Payload Sent:</span>
              <pre className={styles.payloadCode}>
                {JSON.stringify({
                  event: `booking_${bookingState?.bookingType || 'stay'}`,
                  reference: bookingRef,
                  details: {
                    city: city,
                    start: checkin,
                    end: checkout,
                    guests: guests,
                    space: roomType,
                    purpose: purpose,
                    name: name,
                    email: email,
                    recipient: recipient,
                    subject: subject,
                    message: messageBody,
                    amount: amount
                  },
                  timestamp: new Date().toISOString()
                }, null, 2)}
              </pre>
            </div>
          )}
        </div>

        <div className={styles.divider} />

        {/* Assistant branding */}
        <div className={styles.brand}>
          <span className={styles.brandLogo}>🤖</span>
          <span className={styles.brandName}>Sophia AI Voice Agent</span>
          <span className={styles.brandTagline}>Your general-purpose virtual assistant.</span>
        </div>

        {/* Actions */}
        <button
          id="new-booking-btn"
          className={styles.newBtn}
          onClick={onNewBooking}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"/>
          </svg>
          Start New Conversation
        </button>
      </div>
    </div>
  );
}

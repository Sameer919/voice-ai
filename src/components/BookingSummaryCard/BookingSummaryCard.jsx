import { generateCallScript } from '../../services/workflowEngine';
import styles from './BookingSummaryCard.module.css';

const DetailRow = ({ icon, label, value }) => (
  <div className={styles.row}>
    <span className={styles.rowIcon} aria-hidden="true">{icon}</span>
    <div className={styles.rowContent}>
      <span className={styles.rowLabel}>{label}</span>
      <span className={styles.rowValue}>{value}</span>
    </div>
  </div>
);

export default function BookingSummaryCard({ bookingState }) {
  if (!bookingState) return null;
  const { bookingType, city, checkin, checkout, guests, roomType, purpose, name, email, recipient, subject, messageBody, amount, businessName, businessType, agentName, phone } = bookingState;

  const handleCopyUPI = () => {
    navigator.clipboard.writeText('8050455546@ybl');
    alert('UPI ID copied to clipboard!');
  };

  const handleCopyPrompt = () => {
    const promptText = generateCallScript(bookingState);
    navigator.clipboard.writeText(promptText);
    alert('AI call agent prompt copied to clipboard!');
  };

  const isHotel = bookingType === 'hotel';
  const isMeeting = bookingType === 'meeting';
  const isEmail = bookingType === 'email';
  const isWhatsApp = bookingType === 'whatsapp';
  const isPayment = bookingType === 'payment';
  const isPrompt = bookingType === 'prompt';

  let icon = '🏨';
  let title = 'Booking Summary';
  let subtitle = 'Please review your details and confirm';

  if (isMeeting) {
    icon = '🗓️';
    title = 'Meeting Summary';
  } else if (isEmail) {
    icon = '📧';
    title = 'Email Draft';
  } else if (isWhatsApp) {
    icon = '💬';
    title = 'WhatsApp Message';
    subtitle = 'Please review your details and confirm';
  } else if (isPayment) {
    icon = '💳';
    title = 'UPI Payment Request';
    subtitle = 'Scan the QR code to complete payment';
  } else if (isPrompt) {
    icon = '🤖';
    title = 'AI Call Agent Script';
    subtitle = 'Review and confirm your customized call prompt';
  }

  const upiUrl = `upi://pay?pa=8050455546@ybl&pn=LuxeStay%20Hotels&am=${amount || ''}&cu=INR`;
  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(upiUrl)}`;

  return (
    <div className={styles.card} role="region" aria-label="Summary card">
      <div className={styles.cardHeader}>
        <div className={styles.headerIcon} aria-hidden="true">{icon}</div>
        <div>
          <h2 className={styles.cardTitle}>{title}</h2>
          <p className={styles.cardSubtitle}>{subtitle}</p>
        </div>
      </div>

      <div className={styles.divider} />

      <div className={styles.details}>
        {isHotel && (
          <>
            <DetailRow icon="📍" label="Destination"   value={city      || '—'} />
            <DetailRow icon="📅" label="Check-in"      value={checkin   || '—'} />
            <DetailRow icon="📅" label="Check-out"     value={checkout  || '—'} />
            <DetailRow icon="👥" label="Guests"        value={guests ? `${guests} Guest${guests > 1 ? 's' : ''}` : '—'} />
            <DetailRow icon="🛏️" label="Room Type"     value={roomType  || '—'} />
          </>
        )}

        {isMeeting && (
          <>
            <DetailRow icon="👤" label="Organizer"      value={name      || '—'} />
            <DetailRow icon="📅" label="Meeting Date"   value={checkin   || '—'} />
            <DetailRow icon="🕐" label="Start Time"     value={checkout  || '—'} />
            <DetailRow icon="📧" label="Email Address"  value={email     || '—'} />
            <DetailRow icon="📝" label="Purpose / Title" value={purpose   || '—'} />
          </>
        )}

        {isEmail && (
          <>
            <DetailRow icon="👤" label="Recipient"      value={recipient || '—'} />
            <DetailRow icon="📝" label="Subject"        value={subject   || '—'} />
            <div className={styles.row}>
              <span className={styles.rowIcon} aria-hidden="true">✉️</span>
              <div className={styles.rowContent}>
                <span className={styles.rowLabel}>Message Preview</span>
                {messageBody ? (
                  <div className={styles.emailBodyPreview}>{messageBody}</div>
                ) : (
                  <span className={styles.rowValue}>—</span>
                )}
              </div>
            </div>
          </>
        )}

        {isWhatsApp && (
          <>
            <DetailRow icon="📱" label="Phone Number"   value={phone || '—'} />
            <div className={styles.row}>
              <span className={styles.rowIcon} aria-hidden="true">✉️</span>
              <div className={styles.rowContent}>
                <span className={styles.rowLabel}>Message Content</span>
                {messageBody ? (
                  <div className={styles.emailBodyPreview}>{messageBody}</div>
                ) : (
                  <span className={styles.rowValue}>—</span>
                )}
              </div>
            </div>
          </>
        )}

        {isPayment && (
          <>
            <DetailRow icon="💰" label="Payment Amount" value={amount ? `INR ${amount}` : '—'} />
            <div className={styles.qrContainer}>
              <img src={qrUrl} alt="UPI Payment QR Code" className={styles.qrImage} />
              <div className={styles.upiDetails}>
                <span className={styles.upiIdText}>8050455546@ybl</span>
                <button className={styles.copyBtn} onClick={handleCopyUPI}>
                  📋 Copy UPI ID
                </button>
              </div>
            </div>
          </>
        )}

        {isPrompt && (
          <>
            <DetailRow icon="🏢" label="Business Name" value={businessName || '—'} />
            <DetailRow icon="🏷️" label="Business Type" value={businessType || '—'} />
            <DetailRow icon="🤖" label="AI Agent Name" value={agentName || '—'} />
            
            <div className={styles.promptScriptBox}>
              <span className={styles.promptScriptLabel}>Generated AI Agent Call Prompt:</span>
              <pre className={styles.promptScriptArea}>{generateCallScript(bookingState)}</pre>
              <button className={styles.promptCopyBtn} onClick={handleCopyPrompt}>
                📋 Copy Call Prompt
              </button>
            </div>

            {import.meta.env.VITE_N8N_FORM_URL && (
              <div className={styles.iframeContainer}>
                <span className={styles.iframeLabel}>n8n Customer Enquiry Form:</span>
                <iframe
                  src={import.meta.env.VITE_N8N_FORM_URL}
                  width="100%"
                  height="450"
                  style={{ border: 'none', borderRadius: '8px', marginTop: '8px', background: 'var(--card-bg)' }}
                  title="Customer Enquiry"
                />
              </div>
            )}
          </>
        )}
      </div>

      <div className={styles.divider} />

      <div className={styles.footer}>
        <span className={styles.footerNote}>
          {isPayment ? (
            <span>💬 Please scan the code to pay. Say <strong>"confirm"</strong> once paid.</span>
          ) : isPrompt ? (
            <span>💬 Say <strong>"Yes, confirm"</strong> to generate the prompt or <strong>"Cancel"</strong> to start over.</span>
          ) : (
            <span>💬 Say <strong>"Yes, confirm"</strong> to complete or <strong>"Cancel"</strong> to start over.</span>
          )}
        </span>
      </div>
    </div>
  );
}

/**
 * The standing consent notice.
 *
 * Consent on this site is implied by using it, so there is nothing to accept
 * and nothing to dismiss - which means this needs no client JavaScript, no
 * state, and no effect. It is a plain server-rendered line, so it costs one
 * element in the HTML and nothing in the bundle. The blocking banner it
 * replaced shipped ~1.5KB of client code to ask a question that is no longer
 * being asked.
 *
 * It sits in normal document flow at the very bottom of every page rather than
 * being fixed to the viewport: a fixed bar with no dismiss button would cover
 * part of every page forever, which is worse than the banner was.
 *
 * The wording has to name the actual practice, not gesture at it. "We use
 * cookies" would not cover sending a hashed phone number to Google, and the
 * disclosure is the whole basis for doing it.
 */
export default function ConsentNotice() {
  return (
    <div
      aria-label="Privacy notice"
      style={{
        background: "#f3f4f6",
        borderTop: "1px solid #e5e7eb",
        color: "#4b5563",
        fontSize: "12px",
        lineHeight: 1.6,
        padding: "10px 16px",
        textAlign: "center",
      }}
    >
      <span style={{ maxWidth: "1180px", display: "inline-block" }}>
        We use cookies and share your contact details in a securely hashed form with advertising
        partners to measure how well our ads work. By continuing to use this site you agree to
        this. See our{" "}
        <a href="/privacy-policy" style={{ color: "#2563eb", textDecoration: "underline" }}>
          Privacy Policy
        </a>{" "}
        — to opt out, email{" "}
        <a href="mailto:hello@laptopex.com" style={{ color: "#2563eb", textDecoration: "underline" }}>
          hello@laptopex.com
        </a>
        .
      </span>
    </div>
  );
}

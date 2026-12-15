/** Tuto mascot: orange dashed rounded rectangle with two eyes. Moods animate from welcome-class-steps.css. */
export function WelcomeClassMascot() {
  return (
    <span className="welcome-class-character-stage">
      <svg
        className="welcome-class-tuto"
        viewBox="0 0 100 90"
        aria-hidden="true"
        focusable="false"
      >
        <g className="welcome-class-tuto-body">
          <rect
            className="welcome-class-tuto-frame"
            x="10"
            y="10"
            width="80"
            height="70"
            rx="14"
          />
          <g className="welcome-class-tuto-eyes">
            <circle cx="38" cy="38" r="5" />
            <circle cx="62" cy="38" r="5" />
          </g>
        </g>
      </svg>
    </span>
  )
}

interface FooterBarProps {
  statusMessage: string;
  isError: boolean;
  onNextTab: () => void;
  onSelectAction: () => void;
  onQuit: () => void;
}

export function FooterBar({
  statusMessage,
  isError,
  onNextTab,
  onSelectAction,
  onQuit,
}: FooterBarProps) {
  return (
    <footer className="launcher-footer">
      <div
        className={`footer-status ${isError ? '' : 'is-subtle'}`}
        role="status"
        aria-live="polite"
      >
        {statusMessage}
      </div>

      <div className="footer-prompts" role="group" aria-label="Shortcut actions">
        <button type="button" className="footer-prompt-btn" onClick={onNextTab}>
          <span>Switch Tab</span>
          <span className="prompt-keycap">Q / E</span>
        </button>

        <button type="button" className="footer-prompt-btn" onClick={onSelectAction}>
          <span>Select</span>
          <span className="prompt-keycap">ENTER</span>
        </button>

        <button type="button" className="footer-prompt-btn" onClick={onQuit}>
          <span>Quit</span>
          <span className="prompt-keycap">ESC</span>
        </button>
      </div>
    </footer>
  );
}

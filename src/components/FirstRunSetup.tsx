import { useState } from 'react';
import type { ConsoleProfile, LarpSnapshot, ReleaseChannel } from '../../electron/larpTypes';

interface FirstRunSetupProps {
  snapshot: LarpSnapshot;
  isBusy: boolean;
  onPickGameDir: () => void;
  onSelectConsoleProfile: (profile: ConsoleProfile) => void;
  onSelectReleaseChannel: (channel: ReleaseChannel) => void;
  onComplete: () => void;
}

export function FirstRunSetup({
  snapshot,
  isBusy,
  onPickGameDir,
  onSelectConsoleProfile,
  onSelectReleaseChannel,
  onComplete,
}: FirstRunSetupProps) {
  const [step, setStep] = useState<1 | 2>(1);
  const { config, install } = snapshot;

  const hasGameDir = install.gameDir.length > 0;
  const isGameDirValid = hasGameDir && install.gameExeFound;

  return (
    <main className="setup-workspace" aria-label="First-time setup">
      <div className="setup-card">
        <div className="setup-header">
          <div className="setup-step-row">
            <span className="setup-kicker">Welcome to Nightsecond</span>
            <span className="setup-step-pill">Step {step} of 2</span>
          </div>
          <h1 className="setup-title">
            {step === 1 ? 'Pick Your Game Folder' : 'Choose Your Hardware'}
          </h1>
          <div className="detail-pink-rule" aria-hidden="true" />
        </div>

        {step === 1 ? (
          <div className="setup-body">
            <p className="setup-lead">
              Select the folder where your game files are stored on this PC. Nightsecond remembers
              it automatically so you only have to pick it once.
            </p>

            <div className="setup-folder-box">
              <div className="setup-folder-meta">
                <span className="launch-meta-label">Game Folder</span>
                <span className="setup-folder-path">
                  {hasGameDir ? install.gameDir : 'No folder selected yet'}
                </span>
              </div>
              <button
                type="button"
                className="btn-vice-secondary"
                disabled={isBusy}
                onClick={onPickGameDir}
              >
                {hasGameDir ? 'Change Folder' : 'Choose Folder'}
              </button>
            </div>

            {isGameDirValid && (
              <p className="setup-feedback is-ok">
                Game folder looks good. You are ready for the next step.
              </p>
            )}

            {hasGameDir && !install.gameExeFound && (
              <p className="detail-note-pink">
                Game files were not found in this folder. Please select the folder containing your
                game, or skip and set it later.
              </p>
            )}

            {!hasGameDir && (
              <p className="detail-note-plain">
                Nightsecond does not include game files. You can also skip this step and choose your
                folder later on the Play tab.
              </p>
            )}
          </div>
        ) : (
          <div className="setup-body">
            <p className="setup-lead">
              Pick the options that match your graphics card so Nightsecond downloads the right
              version for your PC. You can change these anytime.
            </p>

            <div className="setup-choice-grid">
              <section className="setup-choice-group" aria-label="Graphics Card">
                <h2 className="setup-group-title">Graphics Card</h2>
                <div className="setup-option-stack">
                  <button
                    type="button"
                    className={`setup-option-card ${config.releaseChannel === 'stable' ? 'is-active' : ''}`}
                    aria-pressed={config.releaseChannel === 'stable'}
                    disabled={isBusy}
                    onClick={() => onSelectReleaseChannel('stable')}
                  >
                    <span className="setup-option-title">NVIDIA / Standard</span>
                    <span className="setup-option-desc">
                      Recommended for NVIDIA graphics cards
                    </span>
                  </button>

                  <button
                    type="button"
                    className={`setup-option-card ${config.releaseChannel === 'amd' ? 'is-active' : ''}`}
                    aria-pressed={config.releaseChannel === 'amd'}
                    disabled={isBusy}
                    onClick={() => onSelectReleaseChannel('amd')}
                  >
                    <span className="setup-option-title">AMD Radeon</span>
                    <span className="setup-option-desc">
                      Includes AMD graphics optimizations
                    </span>
                  </button>
                </div>
              </section>

              <section className="setup-choice-group" aria-label="Console Mode">
                <h2 className="setup-group-title">Console Mode</h2>
                <div className="setup-option-stack">
                  <button
                    type="button"
                    className={`setup-option-card ${config.consoleProfile === 'series-x' ? 'is-active' : ''}`}
                    aria-pressed={config.consoleProfile === 'series-x'}
                    disabled={isBusy}
                    onClick={() => onSelectConsoleProfile('series-x')}
                  >
                    <span className="setup-option-title">Xbox Series X</span>
                    <span className="setup-option-desc">
                      Best for 16 GB or more of graphics memory
                    </span>
                  </button>

                  <button
                    type="button"
                    className={`setup-option-card ${config.consoleProfile === 'series-s' ? 'is-active' : ''}`}
                    aria-pressed={config.consoleProfile === 'series-s'}
                    disabled={isBusy}
                    onClick={() => onSelectConsoleProfile('series-s')}
                  >
                    <span className="setup-option-title">Xbox Series S</span>
                    <span className="setup-option-desc">
                      Best for 8 to 12 GB of graphics memory
                    </span>
                  </button>
                </div>
              </section>
            </div>
          </div>
        )}

        <div className="setup-actions">
          {step === 1 ? (
            <>
              <button type="button" className="btn-vice-secondary" onClick={onComplete}>
                Skip for Now
              </button>
              <button
                type="button"
                className="btn-vice-primary"
                onClick={() => setStep(2)}
              >
                {isGameDirValid ? 'Continue' : 'Next Step'}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="btn-vice-secondary"
                onClick={() => setStep(1)}
              >
                Back
              </button>
              <button
                type="button"
                className="btn-vice-primary"
                disabled={isBusy}
                onClick={onComplete}
              >
                Finish Setup
              </button>
            </>
          )}
        </div>
      </div>
    </main>
  );
}

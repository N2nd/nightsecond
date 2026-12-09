import type { Ref } from 'react';
import type { LauncherItem } from '../data/launcherData';

export interface ActionRowPresentation {
  valueText: string;
  badgeText?: string;
  badgeVariant?: 'default' | 'accent' | 'warn';
  disabled?: boolean;
}

interface OptionRowProps {
  item: LauncherItem;
  value?: number | boolean;
  actionPresentation?: ActionRowPresentation;
  isSelected: boolean;
  disabled?: boolean;
  rowRef?: Ref<HTMLLIElement>;
  onSelect: () => void;
  onStepChoice: (delta: -1 | 1) => void;
  onToggleSwitch: () => void;
  onTriggerAction: () => void;
}

export function OptionRow({
  item,
  value,
  actionPresentation,
  isSelected,
  disabled,
  rowRef,
  onSelect,
  onStepChoice,
  onToggleSwitch,
  onTriggerAction,
}: OptionRowProps) {
  const isDisabled = Boolean(disabled || actionPresentation?.disabled);
  const rowClasses = [
    'option-row',
    isSelected ? 'is-selected' : '',
    isDisabled ? 'is-disabled' : '',
  ]
    .filter(Boolean)
    .join(' ');

  if (item.kind === 'choice') {
    const index = typeof value === 'number' ? value : item.defaultIndex;
    const choiceLabel = item.choices[index] ?? item.choices[0];

    return (
      <li ref={rowRef} className={rowClasses}>
        <button
          type="button"
          className="option-row-main"
          aria-pressed={isSelected}
          aria-disabled={isDisabled}
          onFocus={onSelect}
          onMouseEnter={onSelect}
          onClick={() => {
            onSelect();
            if (!isDisabled) onStepChoice(1);
          }}
        >
          <span className="option-label-wrap">
            <span className="option-label">{item.label}</span>
          </span>

          <span className="option-control">
            <span className="option-value">{choiceLabel}</span>
            <span className="option-count">
              {index + 1} / {item.choices.length}
            </span>
          </span>
        </button>

        <div className="stepper-arrows">
          <button
            type="button"
            className="stepper-btn"
            tabIndex={-1}
            disabled={isDisabled}
            aria-label={`Previous ${item.label}`}
            onClick={() => {
              onSelect();
              if (!isDisabled) onStepChoice(-1);
            }}
          >
            <svg width="10" height="14" viewBox="0 0 10 14" aria-hidden="true">
              <path
                d="M7.5 2L2.5 7L7.5 12"
                stroke="currentColor"
                strokeWidth="1.7"
                fill="none"
                strokeLinecap="square"
              />
            </svg>
          </button>

          <button
            type="button"
            className="stepper-btn"
            tabIndex={-1}
            disabled={isDisabled}
            aria-label={`Next ${item.label}`}
            onClick={() => {
              onSelect();
              if (!isDisabled) onStepChoice(1);
            }}
          >
            <svg width="10" height="14" viewBox="0 0 10 14" aria-hidden="true">
              <path
                d="M2.5 2L7.5 7L2.5 12"
                stroke="currentColor"
                strokeWidth="1.7"
                fill="none"
                strokeLinecap="square"
              />
            </svg>
          </button>
        </div>
      </li>
    );
  }

  if (item.kind === 'switch') {
    const checked = typeof value === 'boolean' ? value : item.defaultValue;

    return (
      <li ref={rowRef} className={rowClasses}>
        <button
          type="button"
          role="switch"
          aria-checked={checked}
          aria-disabled={isDisabled}
          className="option-row-main"
          onFocus={onSelect}
          onMouseEnter={onSelect}
          onClick={() => {
            onSelect();
            if (!isDisabled) onToggleSwitch();
          }}
        >
          <span className="option-label-wrap">
            <span className="option-label">{item.label}</span>
          </span>

          <span className="vice-switch">
            <span className="option-value">{checked ? 'On' : 'Off'}</span>
            <span
              className={`vice-switch-track ${checked ? 'is-on' : ''}`}
              aria-hidden="true"
            >
              <span className="vice-switch-thumb" />
            </span>
          </span>
        </button>
      </li>
    );
  }

  const badgeVariant = actionPresentation?.badgeVariant ?? 'default';
  const badgeClass = [
    'action-pill',
    badgeVariant === 'accent' ? 'is-accent' : '',
    badgeVariant === 'warn' ? 'is-warn' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <li ref={rowRef} className={rowClasses}>
      <button
        type="button"
        className="option-row-main"
        aria-disabled={isDisabled}
        onFocus={onSelect}
        onMouseEnter={onSelect}
        onClick={() => {
          onSelect();
          if (!isDisabled) onTriggerAction();
        }}
      >
        <span className="option-label-wrap">
          <span className="option-label">{item.label}</span>
        </span>

        <span className="option-control">
          <span className="option-value">{actionPresentation?.valueText ?? ''}</span>
          {actionPresentation?.badgeText && (
            <span className={badgeClass}>{actionPresentation.badgeText}</span>
          )}
        </span>
      </button>
    </li>
  );
}

import { useEffect, useRef } from 'react';
import type { KeyboardEvent } from 'react';
import type { LauncherTab, PromptStyle } from '../data/launcherData';

interface TabBarProps {
  tabs: LauncherTab[];
  activeTabIndex: number;
  promptStyle: PromptStyle;
  onSelectTab: (index: number) => void;
  onStepTab: (delta: -1 | 1) => void;
}

const BUMPER_LABELS: Record<PromptStyle, [string, string]> = {
  kbm: ['Q', 'E'],
  xbox: ['LB', 'RB'],
  playstation: ['L1', 'R1'],
};

export function TabBar({
  tabs,
  activeTabIndex,
  promptStyle,
  onSelectTab,
  onStepTab,
}: TabBarProps) {
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [leftKey, rightKey] = BUMPER_LABELS[promptStyle];

  useEffect(() => {
    const activeEl = tabRefs.current[activeTabIndex];
    activeEl?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  }, [activeTabIndex]);

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight') {
      nextIndex = (index + 1) % tabs.length;
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (index - 1 + tabs.length) % tabs.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = tabs.length - 1;
    }

    if (nextIndex !== null) {
      event.preventDefault();
      onSelectTab(nextIndex);
      tabRefs.current[nextIndex]?.focus();
    }
  };

  return (
    <nav className="tabbar-wrapper" aria-label="Launcher categories">
      <button
        type="button"
        className="tab-bumper"
        aria-label="Previous tab"
        onClick={() => onStepTab(-1)}
      >
        {leftKey}
      </button>

      <div className="tablist-scroller" role="tablist" aria-label="Launcher sections">
        {tabs.map((tab, index) => {
          const isSelected = index === activeTabIndex;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[index] = el;
              }}
              type="button"
              role="tab"
              id={`tab-${tab.id}`}
              className="vice-tab"
              aria-selected={isSelected}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => onSelectTab(index)}
              onKeyDown={(event) => handleTabKeyDown(event, index)}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <button
        type="button"
        className="tab-bumper"
        aria-label="Next tab"
        onClick={() => onStepTab(1)}
      >
        {rightKey}
      </button>
    </nav>
  );
}

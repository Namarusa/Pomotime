(() => {
  const modes = {
    pomodoro: {
      label: 'Focus session',
      durationKey: 'focusDuration',
      startLabel: 'Start focus',
      caption: 'Ready when you are',
    },
    shortBreak: {
      label: 'Short break',
      durationKey: 'shortBreakDuration',
      startLabel: 'Start break',
      caption: 'Step away for a moment',
    },
    longBreak: {
      label: 'Long break',
      durationKey: 'longBreakDuration',
      startLabel: 'Start long break',
      caption: 'Take a proper breather',
    },
  };

  const defaults = {
    focusDuration: 25,
    shortBreakDuration: 5,
    longBreakDuration: 15,
  };
  const storageKey = 'pomotime-settings';
  const sessionGoal = 4;
  const ringRadius = 108;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const timeDisplay = document.getElementById('time-display');
  const timerLabel = document.getElementById('timer-label');
  const timerCaption = document.getElementById('timer-caption');
  const ringProgress = document.getElementById('ring-progress');
  const startButton = document.getElementById('start-button');
  const startLabel = document.getElementById('start-label');
  const playIcon = document.getElementById('play-icon');
  const pauseIcon = document.getElementById('pause-icon');
  const resetButton = document.getElementById('reset-button');
  const modeTabs = [...document.querySelectorAll('.mode-tab')];
  const sessionStatus = document.getElementById('session-status');
  const sessionDots = [...document.querySelectorAll('#session-dots span')];
  const sessionDotsContainer = document.getElementById('session-dots');
  const settingsDialog = document.getElementById('settings-dialog');
  const settingsToggle = document.getElementById('settings-toggle');
  const settingsClose = document.getElementById('settings-close');
  const settingsForm = document.getElementById('settings-form');
  const toast = document.getElementById('toast');
  let settings = loadSettings();
  let currentMode = 'pomodoro';
  let totalSeconds = getDuration('pomodoro');
  let remainingSeconds = totalSeconds;
  let isRunning = false;
  let intervalId = null;
  let lastTick = null;
  let completedSessions = 0;
  let toastTimeout = null;

  ringProgress.style.strokeDasharray = String(ringCircumference);
  settingsForm.elements.focusDuration.value = settings.focusDuration;
  settingsForm.elements.shortBreakDuration.value = settings.shortBreakDuration;
  settingsForm.elements.longBreakDuration.value = settings.longBreakDuration;
  renderTimer();
  renderSessionProgress();

  function loadSettings() {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      return {
        focusDuration: validDuration(saved?.focusDuration, defaults.focusDuration, 120),
        shortBreakDuration: validDuration(saved?.shortBreakDuration, defaults.shortBreakDuration, 60),
        longBreakDuration: validDuration(saved?.longBreakDuration, defaults.longBreakDuration, 60),
      };
    } catch {
      return { ...defaults };
    }
  }

  function validDuration(value, fallback, maximum) {
    const number = Number(value);
    if (!Number.isFinite(number) || number < 1 || number > maximum) {
      return fallback;
    }
    return Math.round(number);
  }

  function getDuration(mode) {
    return settings[modes[mode].durationKey] * 60;
  }

  function formatTime(seconds) {
    const minutes = Math.floor(seconds / 60);
    const remainder = seconds % 60;
    return `${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`;
  }

  function renderTimer() {
    const formatted = formatTime(remainingSeconds);
    const progress = totalSeconds === 0 ? 0 : remainingSeconds / totalSeconds;
    timeDisplay.textContent = formatted;
    timeDisplay.dateTime = `PT${remainingSeconds}S`;
    timerLabel.textContent = modes[currentMode].label;
    ringProgress.style.strokeDashoffset = String(ringCircumference * (1 - progress));
    ringProgress.style.stroke = currentMode === 'pomodoro' ? 'var(--accent)' : 'var(--green)';
    document.title = isRunning
      ? `${formatted} · ${modes[currentMode].label} — Pomotime`
      : 'Pomotime — Make space for focus';
  }

  function renderControls() {
    startLabel.textContent = isRunning ? 'Pause' : modes[currentMode].startLabel;
    playIcon.hidden = isRunning;
    pauseIcon.hidden = !isRunning;
    startButton.setAttribute('aria-label', isRunning ? 'Pause timer' : modes[currentMode].startLabel);
  }

  function renderSessionProgress() {
    const cyclePosition = completedSessions % sessionGoal;
    const isCycleComplete = completedSessions > 0 && cyclePosition === 0;
    sessionStatus.textContent = isCycleComplete
      ? 'Cycle complete'
      : `Session ${cyclePosition + 1} of ${sessionGoal}`;
    sessionDots.forEach((dot, index) => {
      dot.classList.toggle('completed', index < cyclePosition || isCycleComplete);
    });
    sessionDotsContainer.setAttribute(
      'aria-label',
      `${cyclePosition} of ${sessionGoal} focus sessions complete`,
    );
  }

  function setMode(nextMode) {
    pauseTimer();
    currentMode = nextMode;
    totalSeconds = getDuration(nextMode);
    remainingSeconds = totalSeconds;
    timerCaption.textContent = modes[nextMode].caption;
    modeTabs.forEach((tab) => {
      const isActive = tab.dataset.mode === nextMode;
      tab.classList.toggle('active', isActive);
      tab.setAttribute('aria-pressed', String(isActive));
    });
    renderTimer();
    renderControls();
  }

  function startTimer() {
    if (isRunning) {
      return;
    }
    if (remainingSeconds === 0) {
      remainingSeconds = totalSeconds;
    }
    isRunning = true;
    lastTick = Date.now();
    timerCaption.textContent = currentMode === 'pomodoro' ? 'Stay with the moment' : 'Take it easy';
    intervalId = window.setInterval(tick, 250);
    renderTimer();
    renderControls();
  }

  function pauseTimer() {
    if (intervalId !== null) {
      window.clearInterval(intervalId);
      intervalId = null;
    }
    isRunning = false;
    lastTick = null;
    renderControls();
    renderTimer();
  }

  function tick() {
    const now = Date.now();
    const elapsedSeconds = Math.floor((now - lastTick) / 1000);
    if (elapsedSeconds < 1) {
      return;
    }
    lastTick += elapsedSeconds * 1000;
    remainingSeconds = Math.max(0, remainingSeconds - elapsedSeconds);
    renderTimer();
    if (remainingSeconds === 0) {
      pauseTimer();
      completeSession();
    }
  }

  function completeSession() {
    if (currentMode === 'pomodoro') {
      completedSessions += 1;
      renderSessionProgress();
      const nextMode = completedSessions % sessionGoal === 0 ? 'longBreak' : 'shortBreak';
      setMode(nextMode);
      showToast('Focus complete. Time for a well-earned break.');
      return;
    }
    setMode('pomodoro');
    showToast('Break complete. Ready when you are.');
  }

  function resetTimer() {
    pauseTimer();
    remainingSeconds = totalSeconds;
    timerCaption.textContent = modes[currentMode].caption;
    renderTimer();
  }

  function showToast(message) {
    window.clearTimeout(toastTimeout);
    toast.textContent = message;
    toast.classList.add('visible');
    toastTimeout = window.setTimeout(() => {
      toast.classList.remove('visible');
    }, 3500);
  }

  function openSettings() {
    settingsForm.elements.focusDuration.value = settings.focusDuration;
    settingsForm.elements.shortBreakDuration.value = settings.shortBreakDuration;
    settingsForm.elements.longBreakDuration.value = settings.longBreakDuration;
    settingsDialog.showModal();
  }

  startButton.addEventListener('click', () => {
    if (isRunning) {
      pauseTimer();
      timerCaption.textContent = 'Paused — take your time';
    } else {
      startTimer();
    }
  });

  resetButton.addEventListener('click', resetTimer);

  modeTabs.forEach((tab) => {
    tab.addEventListener('click', () => setMode(tab.dataset.mode));
  });

  settingsToggle.addEventListener('click', openSettings);
  settingsClose.addEventListener('click', () => settingsDialog.close());
  settingsDialog.addEventListener('click', (event) => {
    if (event.target === settingsDialog) {
      settingsDialog.close();
    }
  });

  settingsForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const data = new FormData(settingsForm);
    settings = {
      focusDuration: validDuration(data.get('focusDuration'), settings.focusDuration, 120),
      shortBreakDuration: validDuration(data.get('shortBreakDuration'), settings.shortBreakDuration, 60),
      longBreakDuration: validDuration(data.get('longBreakDuration'), settings.longBreakDuration, 60),
    };
    try {
      localStorage.setItem(storageKey, JSON.stringify(settings));
    } catch {
      showToast('Settings saved for this session only.');
    }
    settingsDialog.close();
    setMode(currentMode);
    showToast('Timer settings saved.');
  });

  document.addEventListener('keydown', (event) => {
    const tagName = document.activeElement?.tagName;
    const isTyping = tagName === 'INPUT' || tagName === 'TEXTAREA';
    if (event.code === 'Space' && !isTyping && !settingsDialog.open && tagName !== 'BUTTON') {
      event.preventDefault();
      if (isRunning) {
        pauseTimer();
        timerCaption.textContent = 'Paused — take your time';
      } else {
        startTimer();
      }
    }
  });
})();

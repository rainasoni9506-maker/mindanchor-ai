/**
 * MINDANCHOR AI — LIVING TROPICAL JUNGLE WELLNESS SANCTUARY
 * Complete Vanilla JavaScript Implementation:
 * - 5 Required Navigation Sections (#home, #my-feelings, #explore, #lets-talk, #my-space)
 * - Multi-Track Sound Studio (8 independent Web Audio procedural sound generators with volume mixer)
 * - Living Jungle World: Interactive Waterfall, Flying Birds, Clickable Discoveries
 * - Preserved characters (Bramble, Barnaby, Pip) with dedicated non-overlapping dialogue panels
 * - 3 My Feelings Glades: Mood Garden (weekly patterns), Mind Journal (voice & private storage), Thought Explorer (4-step reframing)
 * - Explore Activities: Barnaby's Acorn Quest, Penguin's Pause, Rabbit's Hideaway, Hidden Discoveries Log, Calm Corner, Focus Forest
 * - Gemini AI Companion chat with history & speech recognition
 * - My Space Sanctuary Dashboard with non-diagnostic Wellness Insights & Barnaby's Acorn Cache
 */

document.addEventListener('DOMContentLoaded', () => {
  /* ==========================================================================
     1. LOCAL STORAGE STATE MANAGEMENT
     ========================================================================== */
  const STORAGE_KEYS = {
    MOODS: 'mindanchor_moods_data',
    JOURNALS: 'mindanchor_journal_entries',
    BREATHING_SESSIONS: 'mindanchor_breathing_count',
    TOTAL_BREATH_SECONDS: 'mindanchor_breath_seconds',
    ACORNS: 'mindanchor_acorns_count',
    FOCUS_MINUTES: 'mindanchor_focus_minutes',
    DISCOVERIES: 'mindanchor_unlocked_discoveries',
    THOUGHTS: 'mindanchor_thought_explorations',
    LAST_VISIT_DATE: 'mindanchor_last_visit_date',
    STREAK: 'mindanchor_streak_days'
  };

  const getStoredData = (key, fallback) => {
    try {
      const data = localStorage.getItem(key);
      return data ? JSON.parse(data) : fallback;
    } catch {
      return fallback;
    }
  };

  const setStoredData = (key, value) => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      console.warn('LocalStorage save failed:', e);
    }
  };

  // State data
  let moods = getStoredData(STORAGE_KEYS.MOODS, [
    {
      id: 'seed-1',
      mood: 'Calm',
      tags: ['Nature', 'Rest'],
      notes: 'Paused under the warm palm fronds. The air was soft and tranquil.',
      timestamp: new Date(Date.now() - 3600000 * 2).toLocaleString('en-US', { 
        month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' 
      }),
      flower: '🪷'
    }
  ]);

  let journals = getStoredData(STORAGE_KEYS.JOURNALS, [
    {
      id: 'journal-1',
      title: 'Morning in the Glade',
      category: 'Reflection',
      body: 'Woke up with racing thoughts, but listening to the water stream helped ground my nervous system.',
      date: new Date(Date.now() - 86400000).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
    }
  ]);

  let breathingSessions = getStoredData(STORAGE_KEYS.BREATHING_SESSIONS, 1);
  let totalBreathSeconds = getStoredData(STORAGE_KEYS.TOTAL_BREATH_SECONDS, 60);
  let acorns = getStoredData(STORAGE_KEYS.ACORNS, 4);
  let focusMinutes = getStoredData(STORAGE_KEYS.FOCUS_MINUTES, 25);
  let unlockedDiscoveries = getStoredData(STORAGE_KEYS.DISCOVERIES, ['discoveryButterfly1']);
  let streak = getStoredData(STORAGE_KEYS.STREAK, 1);

  // Check calm streak without pressure
  const checkStreak = () => {
    const today = new Date().toDateString();
    const lastDate = getStoredData(STORAGE_KEYS.LAST_VISIT_DATE, null);

    if (!lastDate) {
      setStoredData(STORAGE_KEYS.LAST_VISIT_DATE, today);
      setStoredData(STORAGE_KEYS.STREAK, 1);
    } else if (lastDate !== today) {
      const yesterday = new Date(Date.now() - 86400000).toDateString();
      if (lastDate === yesterday) {
        streak += 1;
      } else {
        streak = 1;
      }
      setStoredData(STORAGE_KEYS.STREAK, streak);
      setStoredData(STORAGE_KEYS.LAST_VISIT_DATE, today);
    }
  };
  checkStreak();

  /* ==========================================================================
     2. NAVIGATION & ACTIVE HIGHLIGHTING (5 Required Sections)
     ========================================================================== */
  const mobileMenuBtn = document.getElementById('mobileMenuBtn');
  const mainNav = document.getElementById('mainNav');
  const navLinks = document.querySelectorAll('.nav-link');

  if (mobileMenuBtn && mainNav) {
    mobileMenuBtn.addEventListener('click', () => {
      const isOpen = mainNav.classList.toggle('open');
      mobileMenuBtn.setAttribute('aria-expanded', String(isOpen));
    });

    navLinks.forEach(link => {
      link.addEventListener('click', () => {
        mainNav.classList.remove('open');
        mobileMenuBtn.setAttribute('aria-expanded', 'false');
      });
    });
  }

  // Active section scrolling highlighter
  const sections = ['hero', 'about', 'features', 'mood-garden', 'anchor-moment', 'ai-companion', 'sanctuary', 'home', 'my-feelings', 'explore', 'lets-talk', 'my-space'];
  window.addEventListener('scroll', () => {
    const scrollPos = window.scrollY + 200;
    sections.forEach(id => {
      const el = document.getElementById(id);
      if (el) {
        const top = el.offsetTop;
        const height = el.offsetHeight;
        if (scrollPos >= top && scrollPos < top + height) {
          navLinks.forEach(link => {
            if (link.getAttribute('href') === `#${id}`) {
              link.classList.add('active');
            } else {
              link.classList.remove('active');
            }
          });
        }
      }
    });
  }, { passive: true });

  /* ==========================================================================
     3. MULTI-TRACK SOUND STUDIO (8 Web Audio API Procedural Sound Generators)
     Allows combining sounds and adjusting individual volumes simultaneously!
     ========================================================================== */
  let audioCtx = null;
  let masterGainNode = null;
  let isMasterPlaying = false;

  // Track state definitions
  const tracks = {
    rain: { active: true, volume: 0.5, gain: null, node: null, filter: null },
    birds: { active: true, volume: 0.4, gain: null, interval: null },
    river: { active: false, volume: 0.45, gain: null, node: null, filter: null },
    waterfall: { active: false, volume: 0.5, gain: null, node: null, filter: null },
    wind: { active: true, volume: 0.35, gain: null, node: null, filter: null },
    night: { active: false, volume: 0.3, gain: null, interval: null },
    drone: { active: false, volume: 0.3, gain: null, oscs: [] },
    ambience: { active: true, volume: 0.4, gain: null, node: null, filter: null }
  };

  const initWebAudio = () => {
    if (!audioCtx) {
      const AudioClass = window.AudioContext || window.webkitAudioContext;
      if (AudioClass) {
        audioCtx = new AudioClass();
        masterGainNode = audioCtx.createGain();
        masterGainNode.gain.setValueAtTime(0.6, audioCtx.currentTime);
        masterGainNode.connect(audioCtx.destination);
      }
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
  };

  const createNoiseBuffer = () => {
    if (!audioCtx) return null;
    const bufferSize = audioCtx.sampleRate * 2;
    const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const output = buffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;

    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      output[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
      b6 = white * 0.115926;
    }
    return buffer;
  };

  // Start individual sound tracks
  const startTrack = (name) => {
    if (!audioCtx || !masterGainNode) return;
    const t = tracks[name];
    if (!t) return;

    if (!t.gain) {
      t.gain = audioCtx.createGain();
      t.gain.connect(masterGainNode);
    }
    t.gain.gain.setValueAtTime(t.active ? t.volume : 0, audioCtx.currentTime);

    if (name === 'rain' && !t.node) {
      const src = audioCtx.createBufferSource();
      src.buffer = createNoiseBuffer();
      src.loop = true;
      const f = audioCtx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(550, audioCtx.currentTime);
      src.connect(f);
      f.connect(t.gain);
      src.start();
      t.node = src;
      t.filter = f;
    } else if (name === 'river' && !t.node) {
      const src = audioCtx.createBufferSource();
      src.buffer = createNoiseBuffer();
      src.loop = true;
      const f = audioCtx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.setValueAtTime(420, audioCtx.currentTime);
      f.Q.setValueAtTime(1.6, audioCtx.currentTime);
      src.connect(f);
      f.connect(t.gain);
      src.start();
      t.node = src;
      t.filter = f;
    } else if (name === 'waterfall' && !t.node) {
      const src = audioCtx.createBufferSource();
      src.buffer = createNoiseBuffer();
      src.loop = true;
      const f = audioCtx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(260, audioCtx.currentTime);
      src.connect(f);
      f.connect(t.gain);
      src.start();
      t.node = src;
      t.filter = f;
    } else if (name === 'wind' && !t.node) {
      const src = audioCtx.createBufferSource();
      src.buffer = createNoiseBuffer();
      src.loop = true;
      const f = audioCtx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(300, audioCtx.currentTime);
      src.connect(f);
      f.connect(t.gain);
      src.start();
      t.node = src;
      t.filter = f;
    } else if (name === 'ambience' && !t.node) {
      const src = audioCtx.createBufferSource();
      src.buffer = createNoiseBuffer();
      src.loop = true;
      const f = audioCtx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(220, audioCtx.currentTime);
      src.connect(f);
      f.connect(t.gain);
      src.start();
      t.node = src;
      t.filter = f;
    } else if (name === 'birds' && !t.interval) {
      t.interval = setInterval(() => {
        if (!isMasterPlaying || !t.active || !audioCtx) return;
        try {
          const osc = audioCtx.createOscillator();
          const g = audioCtx.createGain();
          const now = audioCtx.currentTime;
          const base = 2100 + Math.random() * 1100;
          osc.type = 'sine';
          osc.frequency.setValueAtTime(base, now);
          osc.frequency.exponentialRampToValueAtTime(base + 500, now + 0.05);
          osc.frequency.exponentialRampToValueAtTime(base - 150, now + 0.12);

          g.gain.setValueAtTime(0, now);
          g.gain.linearRampToValueAtTime(t.volume * 0.15, now + 0.02);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

          osc.connect(g);
          g.connect(t.gain);
          osc.start(now);
          osc.stop(now + 0.18);
        } catch { /* ignore */ }
      }, 3200);
    } else if (name === 'night' && !t.interval) {
      t.interval = setInterval(() => {
        if (!isMasterPlaying || !t.active || !audioCtx) return;
        try {
          const osc = audioCtx.createOscillator();
          const g = audioCtx.createGain();
          const now = audioCtx.currentTime;
          osc.type = 'sine';
          osc.frequency.setValueAtTime(4500 + Math.random() * 300, now);

          g.gain.setValueAtTime(0, now);
          g.gain.linearRampToValueAtTime(t.volume * 0.06, now + 0.02);
          g.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);

          osc.connect(g);
          g.connect(t.gain);
          osc.start(now);
          osc.stop(now + 0.12);
        } catch { /* ignore */ }
      }, 1600);
    } else if (name === 'drone' && (!t.oscs || t.oscs.length === 0)) {
      t.oscs = [];
      const pitches = [174.61, 261.63, 329.63, 392.00];
      pitches.forEach(pitch => {
        const osc = audioCtx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(pitch, audioCtx.currentTime);
        osc.connect(t.gain);
        osc.start();
        t.oscs.push(osc);
      });
    }
  };

  const stopAllTracks = () => {
    Object.keys(tracks).forEach(key => {
      const t = tracks[key];
      if (t.interval) {
        clearInterval(t.interval);
        t.interval = null;
      }
      if (t.node) {
        try { t.node.stop(); t.node.disconnect(); } catch { /* ignore */ }
        t.node = null;
      }
      if (t.oscs) {
        t.oscs.forEach(o => { try { o.stop(); o.disconnect(); } catch { /* ignore */ } });
        t.oscs = [];
      }
      if (t.gain && audioCtx) {
        t.gain.gain.setValueAtTime(0, audioCtx.currentTime);
      }
    });
  };

  const startSoundMixer = () => {
    initWebAudio();
    if (!audioCtx) return;
    isMasterPlaying = true;
    Object.keys(tracks).forEach(key => {
      if (tracks[key].active) {
        startTrack(key);
      }
    });
    updateSoundUI();
  };

  const stopSoundMixer = () => {
    isMasterPlaying = false;
    stopAllTracks();
    updateSoundUI();
  };

  const updateSoundUI = () => {
    const soundDot = document.getElementById('soundActiveDot');
    const playIcon = document.getElementById('soundPlayToggleIcon');
    const playText = document.getElementById('soundPlayToggleText');
    const currentSoundLabel = document.getElementById('currentSoundLabel');

    if (soundDot) soundDot.classList.toggle('active', isMasterPlaying);

    if (playIcon && playText) {
      if (isMasterPlaying) {
        playIcon.textContent = '⏸';
        playText.textContent = 'Pause Ambient Sounds';
      } else {
        playIcon.textContent = '▶';
        playText.textContent = 'Play Ambient Sounds';
      }
    }

    if (currentSoundLabel) {
      const activeCount = Object.keys(tracks).filter(k => tracks[k].active).length;
      currentSoundLabel.textContent = isMasterPlaying ? `${activeCount} Tracks Playing` : 'Multi-Track Mixer';
    }

    // Update track cards in drawer
    const trackCards = document.querySelectorAll('.mixer-track-card');
    trackCards.forEach(card => {
      const trackName = card.getAttribute('data-track');
      const toggleBtn = card.querySelector('.track-toggle-btn');
      if (tracks[trackName] && toggleBtn) {
        toggleBtn.classList.toggle('active', tracks[trackName].active);
        toggleBtn.textContent = tracks[trackName].active ? 'ON' : 'OFF';
      }
    });
  };

  // Sound Studio Drawer Controls
  const soundStudioDrawer = document.getElementById('soundStudioDrawer');
  const openSoundStudioBtn = document.getElementById('sound-studio-toggle-btn');
  const quickSoundStudioBtn = document.getElementById('quickSoundStudioBtn');
  const closeSoundStudioBtn = document.getElementById('closeSoundStudioBtn');
  const closeSoundDrawerBackdrop = document.getElementById('closeSoundDrawerBackdrop');
  const masterSoundToggleBtn = document.getElementById('masterSoundToggleBtn');
  const soundMasterVolume = document.getElementById('soundMasterVolume');

  const openSoundDrawer = () => {
    if (soundStudioDrawer) soundStudioDrawer.classList.remove('hidden');
  };

  const closeSoundDrawer = () => {
    if (soundStudioDrawer) soundStudioDrawer.classList.add('hidden');
  };

  if (openSoundStudioBtn) openSoundStudioBtn.addEventListener('click', openSoundDrawer);
  if (quickSoundStudioBtn) quickSoundStudioBtn.addEventListener('click', openSoundDrawer);
  if (closeSoundStudioBtn) closeSoundStudioBtn.addEventListener('click', closeSoundDrawer);
  if (closeSoundDrawerBackdrop) closeSoundDrawerBackdrop.addEventListener('click', closeSoundDrawer);

  if (masterSoundToggleBtn) {
    masterSoundToggleBtn.addEventListener('click', () => {
      if (isMasterPlaying) {
        stopSoundMixer();
      } else {
        startSoundMixer();
      }
    });
  }

  if (soundMasterVolume) {
    soundMasterVolume.addEventListener('input', (e) => {
      const val = parseFloat(e.target.value);
      if (masterGainNode && audioCtx) {
        masterGainNode.gain.setValueAtTime(val, audioCtx.currentTime);
      }
    });
  }

  // Multi-track sliders & toggles
  const trackCards = document.querySelectorAll('.mixer-track-card');
  trackCards.forEach(card => {
    const trackName = card.getAttribute('data-track');
    const toggleBtn = card.querySelector('.track-toggle-btn');
    const slider = card.querySelector('.track-volume-slider');

    if (toggleBtn && tracks[trackName]) {
      toggleBtn.addEventListener('click', () => {
        tracks[trackName].active = !tracks[trackName].active;
        toggleBtn.classList.toggle('active', tracks[trackName].active);
        toggleBtn.textContent = tracks[trackName].active ? 'ON' : 'OFF';

        if (isMasterPlaying) {
          if (tracks[trackName].active) {
            startTrack(trackName);
          } else if (tracks[trackName].gain && audioCtx) {
            tracks[trackName].gain.gain.setValueAtTime(0, audioCtx.currentTime);
          }
        }
        updateSoundUI();
      });
    }

    if (slider && tracks[trackName]) {
      slider.addEventListener('input', (e) => {
        const val = parseFloat(e.target.value);
        tracks[trackName].volume = val;
        if (tracks[trackName].gain && audioCtx && tracks[trackName].active && isMasterPlaying) {
          tracks[trackName].gain.gain.setValueAtTime(val, audioCtx.currentTime);
        }
      });
    }
  });

  /* ==========================================================================
     4. ANIMAL CHARACTERS & SEPARATE DIALOGUE PANELS
     (CRITICAL: Text never overlaps character faces)
     ========================================================================== */
  const activeSpeakerAvatar = document.getElementById('activeSpeakerAvatar');
  const activeSpeakerName = document.getElementById('activeSpeakerName');
  const activeDialogueText = document.getElementById('activeDialogueText');
  const nextDialogueBtn = document.getElementById('nextDialogueBtn');
  const sayHelloBtn = document.getElementById('sayHelloBtn');

  const heroRabbitSpot = document.getElementById('heroRabbitSpot');
  const heroSquirrelSpot = document.getElementById('heroSquirrelSpot');
  const heroPenguinSpot = document.getElementById('heroPenguinSpot');
  const heroRabbit = document.getElementById('heroRabbit');

  const companionDialogues = [
    {
      id: 'lumi',
      avatar: '🐰',
      name: 'Lumi the Rabbit',
      quote: "Welcome to our sunlit forest glade! Take a slow, peaceful breath with me. You don't have to carry the whole world right now."
    },
    {
      id: 'barnaby',
      avatar: '🐿️',
      name: 'Barnaby the Squirrel',
      quote: "Every gentle pause you take is a golden acorn for your spirit! Stash away a moment of peace and celebrate small steps today."
    },
    {
      id: 'pippin',
      avatar: '🐧',
      name: 'Pippin the Penguin',
      quote: "Follow the ripples in our crystal pond. Inhale gently for four seconds, exhale all tension. You are safe here."
    }
  ];
  let currentCompanionIdx = 0;

  const setCompanionDialogue = (idx) => {
    currentCompanionIdx = idx % companionDialogues.length;
    const comp = companionDialogues[currentCompanionIdx];
    if (activeSpeakerAvatar) activeSpeakerAvatar.textContent = comp.avatar;
    if (activeSpeakerName) activeSpeakerName.textContent = comp.name;
    if (activeDialogueText) activeDialogueText.textContent = `"${comp.quote}"`;
  };

  /* ==========================================================================
     CHARACTER 3D ANIMATION & KINEMATICS ENGINE
     - Procedural natural blinking (irregular 3.2-6s, 25% double-blink chance)
     - Multi-joint skeletal secondary motion
     - Gemini AI Conversational state integration (listening, thinking, happy, comforting)
     - Performance: IntersectionObserver pauses offscreen characters;
       visibilitychange pauses inactive browser tabs.
     ========================================================================== */
  class CharacterAnimationManager {
    constructor() {
      this.chars = {
        lumi: {
          container: document.getElementById('heroRabbit'),
          eyesOpen: document.getElementById('lumiEyes'),
          eyesClosed: document.getElementById('lumiEyesClosed'),
          snout: document.getElementById('lumiSnout'),
          state: 'idle',
          visible: true,
          blinkTimer: null
        },
        barnaby: {
          container: document.getElementById('heroSquirrelSpot'),
          hollowContainer: document.getElementById('barnabyDisplayWrapper'),
          eyesOpen: document.getElementById('barnabyHeroEyes'),
          eyesClosed: document.getElementById('barnabyHeroEyesClosed'),
          state: 'idle',
          visible: true,
          blinkTimer: null
        },
        pippin: {
          container: document.getElementById('pipThePenguin'),
          eyesOpen: document.getElementById('penguinEyes'),
          eyesClosed: document.getElementById('penguinEyesClosed'),
          state: 'idle',
          visible: true,
          blinkTimer: null
        }
      };

      this.isPageVisible = !document.hidden;
      this.initBlinking();
      this.initObserver();
      this.initVisibilityListener();
      this.initProximityInteractions();
    }

    triggerBlink(charKey) {
      const char = this.chars[charKey];
      if (!char || !char.visible || !this.isPageVisible) return;
      if (!char.eyesOpen || !char.eyesClosed) return;
      
      // If Pippin is currently in an Inhale or Hold phase in guided breathing, eyes stay closed
      if (charKey === 'pippin' && typeof isBreathingActive !== 'undefined' && isBreathingActive) {
        return;
      }

      char.eyesOpen.classList.add('hidden');
      char.eyesClosed.classList.remove('hidden');

      setTimeout(() => {
        if (char.state !== 'comforting') {
          char.eyesClosed.classList.add('hidden');
          char.eyesOpen.classList.remove('hidden');
        }

        // 25% chance of rapid natural double blink
        if (Math.random() < 0.25) {
          setTimeout(() => {
            if (!char.visible || !this.isPageVisible) return;
            char.eyesOpen.classList.add('hidden');
            char.eyesClosed.classList.remove('hidden');
            setTimeout(() => {
              if (char.state !== 'comforting') {
                char.eyesClosed.classList.add('hidden');
                char.eyesOpen.classList.remove('hidden');
              }
            }, 80);
          }, 110);
        }
      }, 95);
    }

    scheduleNextBlink(charKey) {
      const delay = Math.random() * 2800 + 3200; // 3.2s to 6.0s
      this.chars[charKey].blinkTimer = setTimeout(() => {
        this.triggerBlink(charKey);
        this.scheduleNextBlink(charKey);
      }, delay);
    }

    initBlinking() {
      Object.keys(this.chars).forEach(charKey => {
        this.scheduleNextBlink(charKey);
      });
    }

    setCompanionState(charKey, newState) {
      const char = this.chars[charKey];
      if (!char) return;

      const stateClasses = ['char-state-listening', 'char-state-thinking', 'char-state-happy', 'char-state-comforting'];
      const targets = [char.container, char.hollowContainer].filter(Boolean);

      targets.forEach(el => {
        stateClasses.forEach(cls => el.classList.remove(cls));
        if (newState !== 'idle') {
          el.classList.add(`char-state-${newState}`);
        }
      });

      char.state = newState;

      if (newState === 'comforting') {
        if (char.eyesOpen && char.eyesClosed) {
          char.eyesOpen.classList.add('hidden');
          char.eyesClosed.classList.remove('hidden');
        }
      } else if (newState === 'idle') {
        if (char.eyesOpen && char.eyesClosed) {
          char.eyesClosed.classList.add('hidden');
          char.eyesOpen.classList.remove('hidden');
        }
      }
    }

    triggerCelebration(charKey) {
      this.setCompanionState(charKey, 'happy');
      setTimeout(() => {
        if (this.chars[charKey].state === 'happy') {
          this.setCompanionState(charKey, 'idle');
        }
      }, 3200);
    }

    triggerComfort(charKey) {
      this.setCompanionState(charKey, 'comforting');
      setTimeout(() => {
        if (this.chars[charKey].state === 'comforting') {
          this.setCompanionState(charKey, 'idle');
        }
      }, 4200);
    }

    initObserver() {
      if (!('IntersectionObserver' in window)) return;
      const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
          const target = entry.target;
          const isVisible = entry.isIntersecting;
          target.classList.toggle('paused-anim', !isVisible);

          Object.keys(this.chars).forEach(key => {
            const c = this.chars[key];
            if (c.container === target || c.hollowContainer === target) {
              c.visible = isVisible;
            }
          });
        });
      }, { threshold: 0.1 });

      Object.values(this.chars).forEach(c => {
        if (c.container) observer.observe(c.container);
        if (c.hollowContainer) observer.observe(c.hollowContainer);
      });
    }

    initVisibilityListener() {
      document.addEventListener('visibilitychange', () => {
        this.isPageVisible = !document.hidden;
        const allTargets = [];
        Object.values(this.chars).forEach(c => {
          if (c.container) allTargets.push(c.container);
          if (c.hollowContainer) allTargets.push(c.hollowContainer);
        });

        if (document.hidden) {
          allTargets.forEach(t => t.classList.add('paused-anim'));
        } else {
          allTargets.forEach(t => t.classList.remove('paused-anim'));
        }
      });
    }

    initProximityInteractions() {
      const rabbit = this.chars.lumi.container;
      if (rabbit) {
        rabbit.addEventListener('mouseenter', () => {
          rabbit.style.transform = 'translateY(-6px) scale(1.03) rotateY(-2deg)';
        });
        rabbit.addEventListener('mouseleave', () => {
          rabbit.style.transform = '';
        });
      }

      const squirrel = this.chars.barnaby.container;
      if (squirrel) {
        squirrel.addEventListener('mouseenter', () => {
          squirrel.style.transform = 'translateY(-5px) scale(1.06) rotateZ(1deg)';
        });
        squirrel.addEventListener('mouseleave', () => {
          squirrel.style.transform = '';
        });
      }

      const penguin = this.chars.pippin.container;
      if (penguin) {
        penguin.addEventListener('click', () => {
          const ripples = document.querySelectorAll('.water-ripple');
          ripples.forEach(r => {
            r.style.animation = 'none';
            void r.offsetWidth;
            r.style.animation = 'rippleSpread 2.5s ease-out';
          });
        });
      }
    }
  }

  // Instantiate Character Animation Manager
  const charAnimationManager = new CharacterAnimationManager();

  const cheerRabbit = () => {
    charAnimationManager.triggerCelebration('lumi');
    if (heroRabbit) {
      heroRabbit.classList.remove('rabbit-excited');
      void heroRabbit.offsetWidth;
      heroRabbit.classList.add('rabbit-excited');
      setTimeout(() => heroRabbit.classList.remove('rabbit-excited'), 1800);
    }
  };

  if (nextDialogueBtn) {
    nextDialogueBtn.addEventListener('click', () => {
      setCompanionDialogue(currentCompanionIdx + 1);
    });
  }

  if (sayHelloBtn) {
    sayHelloBtn.addEventListener('click', () => {
      cheerRabbit();
      if (activeDialogueText) {
        activeDialogueText.textContent = '"Yay! We are so glad you are here in our sanctuary today! 🌿"';
      }
    });
  }

  if (heroRabbit) {
    heroRabbit.addEventListener('click', () => {
      cheerRabbit();
      const bubble = document.getElementById('rabbitGreetingBubble');
      if (bubble) {
        const lumiQuotes = [
          "Take a slow, soft breath with me. 🌿 You are doing your best.",
          "It's okay to slow down and just be here for a moment. 🌸",
          "Like quiet moss in the glade, peace grows gently within you. 🐰"
        ];
        const quote = lumiQuotes[Math.floor(Math.random() * lumiQuotes.length)];
        const span = bubble.querySelector('span');
        if (span) span.textContent = quote;
      }
      setCompanionDialogue(0);
    });
  }

  if (heroRabbitSpot) {
    heroRabbitSpot.addEventListener('click', () => {
      cheerRabbit();
      setCompanionDialogue(0);
    });
  }

  if (heroSquirrelSpot) {
    heroSquirrelSpot.addEventListener('click', () => {
      charAnimationManager.triggerCelebration('barnaby');
      const bubble = document.getElementById('squirrelGreetingBubble');
      if (bubble) {
        const barnabyHeroQuotes = [
          "Chirp! 🌰 Every small step counts!",
          "Great to see you! Stash away a peaceful moment today! ✨",
          "High five on the branch! Celebrate your small wins! 🐿️"
        ];
        const quote = barnabyHeroQuotes[Math.floor(Math.random() * barnabyHeroQuotes.length)];
        const span = bubble.querySelector('span');
        if (span) span.textContent = quote;
      }
      setCompanionDialogue(1);
    });
  }

  const barnabyDisplayWrapper = document.getElementById('barnabyDisplayWrapper');
  if (barnabyDisplayWrapper) {
    barnabyDisplayWrapper.addEventListener('click', () => {
      charAnimationManager.triggerCelebration('barnaby');
      const barnabyNote = document.getElementById('barnabySpeechBubbleText');
      if (barnabyNote) {
        const barnabyQuotes = [
          "Every acorn of self-care counts! 🌰 Proud of you!",
          "No pressure today—just celebrating your little steps! ✨",
          "Small pauses make our sanctuary bloom! Keep going! 🐿️"
        ];
        barnabyNote.textContent = barnabyQuotes[Math.floor(Math.random() * barnabyQuotes.length)];
      }
      setCompanionDialogue(1);
    });
  }

  const pipThePenguin = document.getElementById('pipThePenguin');
  if (pipThePenguin) {
    pipThePenguin.addEventListener('click', () => {
      charAnimationManager.triggerComfort('pippin');
      const promptEl = document.getElementById('penguinPrompt');
      if (promptEl) {
        const pippinQuotes = [
          '"Notice the gentle water ripples. Inhale stillness, exhale tension."',
          '"Even sixty seconds of quiet breathing can anchor your nervous system."',
          '"Relax your shoulders, friend. The quiet pond is here for you."'
        ];
        const quote = pippinQuotes[Math.floor(Math.random() * pippinQuotes.length)];
        promptEl.textContent = quote;
      }
      setCompanionDialogue(2);
    });
  }

  if (heroPenguinSpot) {
    heroPenguinSpot.addEventListener('click', () => {
      setCompanionDialogue(2);
    });
  }

  /* ==========================================================================
     5. HOMEPAGE QUICK MOOD CHECK-IN WIDGET
     ========================================================================== */
  const homeMoodChips = document.querySelectorAll('.home-mood-chip');
  homeMoodChips.forEach(chip => {
    chip.addEventListener('click', () => {
      homeMoodChips.forEach(c => c.classList.remove('active'));
      chip.classList.add('active');

      const mood = chip.getAttribute('data-mood');
      cheerRabbit();

      if (activeSpeakerAvatar) activeSpeakerAvatar.textContent = '🐰';
      if (activeSpeakerName) activeSpeakerName.textContent = 'Lumi the Rabbit';
      if (activeDialogueText) {
        activeDialogueText.textContent = `"I hear you. Feeling ${mood.toLowerCase()} is completely valid. Come explore or journal whenever you are ready!"`;
      }

      const moodInput = document.getElementById('selectedMoodInput');
      if (moodInput) moodInput.value = mood;

      const gardenMoodBtns = document.querySelectorAll('.mood-choice-btn');
      gardenMoodBtns.forEach(btn => {
        if (btn.getAttribute('data-mood') === mood) {
          btn.click();
        }
      });
    });
  });

  /* ==========================================================================
     6. MY FEELINGS: SUB-TABS (Mood Garden, Mind Journal, Thought Explorer)
     ========================================================================== */
  const featureTabBtns = document.querySelectorAll('.feature-tab-btn, .sanctuary-tab-pill');
  const feelingsPanels = document.querySelectorAll('.feelings-panel');

  featureTabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      featureTabBtns.forEach(b => {
        b.classList.remove('active');
        b.setAttribute('aria-selected', 'false');
      });
      btn.classList.add('active');
      btn.setAttribute('aria-selected', 'true');

      const targetId = btn.getAttribute('data-target');
      feelingsPanels.forEach(panel => {
        if (panel.id === targetId) {
          panel.classList.remove('hidden');
          panel.classList.add('active');
        } else {
          panel.classList.remove('active');
          panel.classList.add('hidden');
        }
      });
    });
  });

  /* --------------------------------------------------------------------------
     A. WEEKLY MOOD PATTERN STRIP & MOOD GARDEN
     -------------------------------------------------------------------------- */
  const weeklyPatternDays = document.getElementById('weeklyPatternDays');
  const moodForm = document.getElementById('moodForm');
  const moodChoiceBtns = document.querySelectorAll('.mood-choice-btn');
  const selectedMoodInput = document.getElementById('selectedMoodInput');
  const moodNotes = document.getElementById('moodNotes');
  const tagSelector = document.getElementById('tagSelector');
  const virtualSoil = document.getElementById('virtualSoil');
  const moodHistoryList = document.getElementById('moodHistoryList');
  const groveFilters = document.getElementById('groveFilters');
  const moodCompanionMessage = document.getElementById('moodCompanionMessage');
  const btnSkipMoodCheckin = document.getElementById('btnSkipMoodCheckin');

  const moodFlowers = {
    Happy: '🌻',
    Calm: '🪷',
    Anxious: '🌾',
    Sad: '💧',
    Stressed: '🌲'
  };

  const moodReflections = {
    Happy: "Sunlight feeds the canopy! Cherish this warmth and let it fill your roots.",
    Calm: "Calm is like quiet water under tropical leaves. Rest in this still moment—you created it.",
    Anxious: "Your thoughts are fluttery like wind through reeds. Let us plant our feet firmly on the jungle floor.",
    Sad: "Dewdrops fall so the blossoms may grow. Your feelings are tender, and you are held here in peace.",
    Stressed: "When the branches tangle, take one soft breath. You don't have to solve everything today."
  };

  // Render 7-day pattern
  const renderWeeklyPattern = () => {
    if (!weeklyPatternDays) return;
    weeklyPatternDays.innerHTML = '';

    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const now = new Date();
    const todayDayIndex = now.getDay();

    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000);
      const isToday = i === 0;
      const dayName = dayNames[d.getDay()];

      // Find if mood exists for that date
      const matched = moods.find(m => {
        const mDate = new Date(m.timestamp);
        return mDate.toDateString() === d.toDateString();
      });

      const pill = document.createElement('div');
      pill.className = `weekly-day-pill ${isToday ? 'today' : ''}`;
      pill.innerHTML = `
        <span class="day-label">${isToday ? 'Today' : dayName}</span>
        <span class="day-flower">${matched ? (matched.flower || moodFlowers[matched.mood] || '🌱') : (isToday ? '🌱' : '🌿')}</span>
        <span class="day-mood-text">${matched ? matched.mood : (isToday ? 'Check in' : 'Peaceful')}</span>
      `;
      weeklyPatternDays.appendChild(pill);
    }
  };

  // Skip check-in button without penalty
  if (btnSkipMoodCheckin) {
    btnSkipMoodCheckin.addEventListener('click', () => {
      if (moodCompanionMessage) {
        moodCompanionMessage.textContent = `"Taking a pass is completely okay! Presence has no requirements. We are right here whenever you need a pause."`;
      }
    });
  }

  // Mood selector click
  moodChoiceBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      moodChoiceBtns.forEach(b => {
        b.classList.remove('active');
        b.setAttribute('aria-checked', 'false');
      });
      btn.classList.add('active');
      btn.setAttribute('aria-checked', 'true');

      const mood = btn.getAttribute('data-mood');
      if (selectedMoodInput) selectedMoodInput.value = mood;

      if (moodCompanionMessage && moodReflections[mood]) {
        moodCompanionMessage.textContent = `"${moodReflections[mood]}"`;
      }
    });
  });

  // Tag toggles
  if (tagSelector) {
    tagSelector.querySelectorAll('.mood-tag').forEach(tag => {
      tag.addEventListener('click', () => tag.classList.toggle('selected'));
    });
  }

  // Render Virtual Soil
  const renderVirtualSoil = (filter = 'all') => {
    if (!virtualSoil) return;
    virtualSoil.innerHTML = '';

    const filtered = filter === 'all'
      ? moods
      : moods.filter(m => m.mood.toLowerCase() === filter.toLowerCase());

    if (filtered.length === 0) {
      virtualSoil.innerHTML = `<p style="font-size:0.86rem; color:#8A7A64; width:100%; text-align:center; padding:1.5rem 0;">No ${filter === 'all' ? '' : filter} seeds planted yet.</p>`;
      return;
    }

    filtered.forEach(entry => {
      const item = document.createElement('div');
      item.className = 'soil-flower-item';
      item.title = `${entry.mood} — ${entry.timestamp}`;
      item.innerHTML = `
        <span class="flower-glyph">${entry.flower || moodFlowers[entry.mood] || '🌱'}</span>
        <span class="flower-tag-date">${entry.mood}</span>
      `;
      virtualSoil.appendChild(item);
    });
  };

  // Render Mood History
  const renderMoodHistory = (filter = 'all') => {
    if (!moodHistoryList) return;
    moodHistoryList.innerHTML = '';

    const filtered = filter === 'all'
      ? moods
      : moods.filter(m => m.mood.toLowerCase() === filter.toLowerCase());

    if (filtered.length === 0) {
      moodHistoryList.innerHTML = `<p style="font-size:0.88rem; color:#8A7A64; text-align:center; padding:1.5rem 0;">No journal reflections found in this category.</p>`;
      return;
    }

    filtered.forEach(entry => {
      const card = document.createElement('div');
      card.className = 'mood-entry-card';
      const tagsHtml = (entry.tags || []).map(t => `<span class="entry-tag-chip">${t}</span>`).join('');

      card.innerHTML = `
        <div class="entry-left">
          <span class="entry-flower-badge">${entry.flower || moodFlowers[entry.mood] || '🌱'}</span>
          <div>
            <div class="entry-meta">
              <span class="entry-mood-name">${entry.mood}</span>
              <span class="entry-timestamp">${entry.timestamp}</span>
            </div>
            ${entry.notes ? `<p class="entry-notes">"${entry.notes}"</p>` : ''}
            ${tagsHtml ? `<div class="entry-tags">${tagsHtml}</div>` : ''}
          </div>
        </div>
        <button type="button" class="entry-delete-btn" data-id="${entry.id}" title="Remove entry" aria-label="Delete entry">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="3 6 5 6 21 6"></polyline>
            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
          </svg>
        </button>
      `;

      const deleteBtn = card.querySelector('.entry-delete-btn');
      if (deleteBtn) {
        deleteBtn.addEventListener('click', () => {
          moods = moods.filter(m => m.id !== entry.id);
          setStoredData(STORAGE_KEYS.MOODS, moods);
          renderVirtualSoil(currentSoilFilter);
          renderMoodHistory(currentSoilFilter);
          renderWeeklyPattern();
          updateDashboard();
        });
      }

      moodHistoryList.appendChild(card);
    });
  };

  let currentSoilFilter = 'all';
  if (groveFilters) {
    groveFilters.querySelectorAll('.filter-chip').forEach(btn => {
      btn.addEventListener('click', () => {
        groveFilters.querySelectorAll('.filter-chip').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        currentSoilFilter = btn.getAttribute('data-filter') || 'all';
        renderVirtualSoil(currentSoilFilter);
        renderMoodHistory(currentSoilFilter);
      });
    });
  }

  if (moodForm) {
    moodForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const mood = selectedMoodInput ? selectedMoodInput.value : 'Calm';
      const notes = moodNotes ? moodNotes.value.trim() : '';

      const selectedTags = [];
      if (tagSelector) {
        tagSelector.querySelectorAll('.mood-tag.selected').forEach(t => {
          selectedTags.push(t.getAttribute('data-tag'));
        });
      }

      const newEntry = {
        id: `mood-${Date.now()}`,
        mood: mood,
        tags: selectedTags,
        notes: notes,
        timestamp: new Date().toLocaleString('en-US', { 
          month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' 
        }),
        flower: moodFlowers[mood] || '🌸'
      };

      moods.unshift(newEntry);
      setStoredData(STORAGE_KEYS.MOODS, moods);

      if (moodNotes) moodNotes.value = '';
      if (tagSelector) {
        tagSelector.querySelectorAll('.mood-tag').forEach(t => t.classList.remove('selected'));
      }

      renderVirtualSoil(currentSoilFilter);
      renderMoodHistory(currentSoilFilter);
      renderWeeklyPattern();
      updateDashboard();
      cheerRabbit();

      if (moodCompanionMessage) {
        moodCompanionMessage.textContent = `"Your ${mood} seed is gently planted. Thank you for honoring your internal climate today."`;
      }
    });
  }

  renderWeeklyPattern();
  renderVirtualSoil();
  renderMoodHistory();

  /* --------------------------------------------------------------------------
     B. MIND JOURNAL (Private Diary, Voice Dictation, Prompts & Gratitude)
     -------------------------------------------------------------------------- */
  const journalPromptText = document.getElementById('journalPromptText');
  const btnRollNewPrompt = document.getElementById('btnRollNewPrompt');
  const mindJournalForm = document.getElementById('mindJournalForm');
  const editJournalId = document.getElementById('editJournalId');
  const journalTitle = document.getElementById('journalTitle');
  const journalCategory = document.getElementById('journalCategory');
  const journalBody = document.getElementById('journalBody');
  const btnJournalVoice = document.getElementById('btnJournalVoice');
  const btnCancelEditJournal = document.getElementById('btnCancelEditJournal');
  const btnSaveJournal = document.getElementById('btnSaveJournal');
  const journalEntriesCount = document.getElementById('journalEntriesCount');
  const journalEntriesList = document.getElementById('journalEntriesList');

  const writingPrompts = [
    "What is something kind you can tell yourself right now that you needed to hear today?",
    "Describe one small comfort or sensory pleasure from the past 24 hours.",
    "What is something that felt difficult recently, and how did you show resilience?",
    "What does your mind feel like right now if it were a landscape in nature?",
    "Name 3 things you are unconditionally grateful for in this exact moment."
  ];

  if (btnRollNewPrompt && journalPromptText) {
    btnRollNewPrompt.addEventListener('click', () => {
      const p = writingPrompts[Math.floor(Math.random() * writingPrompts.length)];
      journalPromptText.textContent = p;
    });
  }

  // Render Saved Journal Entries
  let currentJournalFilter = 'all';
  const renderJournalEntries = () => {
    if (!journalEntriesList) return;
    journalEntriesList.innerHTML = '';

    const filtered = currentJournalFilter === 'all'
      ? journals
      : journals.filter(j => j.category === currentJournalFilter);

    if (journalEntriesCount) journalEntriesCount.textContent = String(journals.length);

    if (filtered.length === 0) {
      journalEntriesList.innerHTML = `<p style="font-size:0.86rem; color:#8A7A64; text-align:center; padding:1.5rem 0;">No private entries in this category yet.</p>`;
      return;
    }

    filtered.forEach(entry => {
      const card = document.createElement('div');
      card.className = 'saved-journal-card';
      card.innerHTML = `
        <div class="saved-journal-title-row">
          <span class="saved-journal-title">${entry.title}</span>
          <span class="saved-journal-date">${entry.date}</span>
        </div>
        <p class="saved-journal-body">${entry.body}</p>
        <div class="saved-journal-footer">
          <span class="saved-journal-cat">${entry.category}</span>
          <div class="saved-journal-actions">
            <button type="button" class="btn-journal-action btn-edit-journal" data-id="${entry.id}">Edit</button>
            <button type="button" class="btn-journal-action btn-delete-journal" data-id="${entry.id}" style="color:#C92A2A;">Delete</button>
          </div>
        </div>
      `;

      // Edit click
      const editBtn = card.querySelector('.btn-edit-journal');
      if (editBtn) {
        editBtn.addEventListener('click', () => {
          if (editJournalId) editJournalId.value = entry.id;
          if (journalTitle) journalTitle.value = entry.title;
          if (journalCategory) journalCategory.value = entry.category;
          if (journalBody) journalBody.value = entry.body;
          if (btnCancelEditJournal) btnCancelEditJournal.style.display = 'inline-block';
          if (btnSaveJournal) btnSaveJournal.innerHTML = `<span>Update Entry</span><span>💾</span>`;
          journalBody.focus();
        });
      }

      // Delete click
      const deleteBtn = card.querySelector('.btn-delete-journal');
      if (deleteBtn) {
        deleteBtn.addEventListener('click', () => {
          if (confirm("Delete this journal entry permanently?")) {
            journals = journals.filter(j => j.id !== entry.id);
            setStoredData(STORAGE_KEYS.JOURNALS, journals);
            renderJournalEntries();
            updateDashboard();
          }
        });
      }

      journalEntriesList.appendChild(card);
    });
  };

  // Filter chips in Journal
  const journalFilterChips = document.querySelectorAll('.journal-filter-chip');
  journalFilterChips.forEach(chip => {
    chip.addEventListener('click', () => {
      journalFilterChips.forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      currentJournalFilter = chip.getAttribute('data-filter') || 'all';
      renderJournalEntries();
    });
  });

  if (btnCancelEditJournal) {
    btnCancelEditJournal.addEventListener('click', () => {
      if (editJournalId) editJournalId.value = '';
      if (journalTitle) journalTitle.value = '';
      if (journalBody) journalBody.value = '';
      btnCancelEditJournal.style.display = 'none';
      if (btnSaveJournal) btnSaveJournal.innerHTML = `<span>Save to Private Diary</span><span>💾</span>`;
    });
  }

  if (mindJournalForm) {
    mindJournalForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const title = journalTitle ? journalTitle.value.trim() : '';
      const body = journalBody ? journalBody.value.trim() : '';
      const cat = journalCategory ? journalCategory.value : 'Reflection';
      const existingId = editJournalId ? editJournalId.value : '';

      if (!title || !body) return;

      if (existingId) {
        const idx = journals.findIndex(j => j.id === existingId);
        if (idx !== -1) {
          journals[idx].title = title;
          journals[idx].category = cat;
          journals[idx].body = body;
        }
        if (editJournalId) editJournalId.value = '';
        if (btnCancelEditJournal) btnCancelEditJournal.style.display = 'none';
        if (btnSaveJournal) btnSaveJournal.innerHTML = `<span>Save to Private Diary</span><span>💾</span>`;
      } else {
        const newEntry = {
          id: `journal-${Date.now()}`,
          title: title,
          category: cat,
          body: body,
          date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
        };
        journals.unshift(newEntry);
      }

      setStoredData(STORAGE_KEYS.JOURNALS, journals);
      if (journalTitle) journalTitle.value = '';
      if (journalBody) journalBody.value = '';
      renderJournalEntries();
      updateDashboard();
    });
  }

  // Voice Diary Speech Recognition
  let journalRecognizer = null;
  let isJournalRecording = false;
  const SpeechClass = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (SpeechClass) {
    journalRecognizer = new SpeechClass();
    journalRecognizer.continuous = true;
    journalRecognizer.interimResults = false;
    journalRecognizer.lang = 'en-US';

    journalRecognizer.onresult = (e) => {
      const txt = e.results[e.results.length - 1][0].transcript;
      if (journalBody) {
        journalBody.value += (journalBody.value ? ' ' : '') + txt;
      }
    };
    journalRecognizer.onend = () => {
      isJournalRecording = false;
      if (btnJournalVoice) {
        btnJournalVoice.classList.remove('recording');
        btnJournalVoice.innerHTML = `<span>🎙️ Voice Diary</span>`;
      }
    };
  }

  if (btnJournalVoice) {
    btnJournalVoice.addEventListener('click', () => {
      if (!journalRecognizer) {
        alert("Voice input is not supported in this browser. You can type freely!");
        return;
      }
      if (isJournalRecording) {
        journalRecognizer.stop();
        isJournalRecording = false;
        btnJournalVoice.classList.remove('recording');
        btnJournalVoice.innerHTML = `<span>🎙️ Voice Diary</span>`;
      } else {
        journalRecognizer.start();
        isJournalRecording = true;
        btnJournalVoice.classList.add('recording');
        btnJournalVoice.innerHTML = `<span>⏹️ Recording... Tap to stop</span>`;
      }
    });
  }

  renderJournalEntries();

  /* --------------------------------------------------------------------------
     C. THOUGHT EXPLORER (4-Step Reframing & Release to Wind)
     -------------------------------------------------------------------------- */
  const thoughtInput1 = document.getElementById('thoughtInput1');
  const thoughtInput2 = document.getElementById('thoughtInput2');
  const thoughtInput3 = document.getElementById('thoughtInput3');
  const thoughtInput4 = document.getElementById('thoughtInput4');
  const btnReleaseThoughtWind = document.getElementById('btnReleaseThoughtWind');
  const btnSaveExploration = document.getElementById('btnSaveExploration');
  const thoughtReleaseFeedback = document.getElementById('thoughtReleaseFeedback');

  if (btnReleaseThoughtWind) {
    btnReleaseThoughtWind.addEventListener('click', () => {
      if (thoughtInput1) thoughtInput1.value = '';
      if (thoughtInput2) thoughtInput2.value = '';
      if (thoughtInput3) thoughtInput3.value = '';
      if (thoughtInput4) thoughtInput4.value = '';

      if (thoughtReleaseFeedback) {
        thoughtReleaseFeedback.classList.remove('hidden');
        setTimeout(() => thoughtReleaseFeedback.classList.add('hidden'), 5000);
      }
    });
  }

  if (btnSaveExploration) {
    btnSaveExploration.addEventListener('click', () => {
      const t1 = thoughtInput1 ? thoughtInput1.value.trim() : '';
      if (!t1) {
        alert("Please write your thought in Step 1 first.");
        return;
      }
      const explorations = getStoredData(STORAGE_KEYS.THOUGHTS, []);
      explorations.unshift({
        thought: t1,
        factsVsAssumptions: thoughtInput2 ? thoughtInput2.value.trim() : '',
        alternativeView: thoughtInput3 ? thoughtInput3.value.trim() : '',
        kindAction: thoughtInput4 ? thoughtInput4.value.trim() : '',
        date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
      });
      setStoredData(STORAGE_KEYS.THOUGHTS, explorations);

      alert("✨ Thought exploration saved to your mindful reflections!");
      if (thoughtInput1) thoughtInput1.value = '';
      if (thoughtInput2) thoughtInput2.value = '';
      if (thoughtInput3) thoughtInput3.value = '';
      if (thoughtInput4) thoughtInput4.value = '';
    });
  }

  /* ==========================================================================
     7. EXPLORE GLADE: 4 CHARACTER EXPERIENCES & CALM CORNER
     ========================================================================== */

  /* --------------------------------------------------------------------------
     A. BARNABY'S ACORN QUEST & GENTLE HABITS
     -------------------------------------------------------------------------- */
  const btnOpenAcornHarvest = document.getElementById('btnOpenAcornHarvest');
  const acornHarvestModal = document.getElementById('acornHarvestModal');
  const closeAcornHarvestBtn = document.getElementById('closeAcornHarvestBtn');
  const acornHarvestForm = document.getElementById('acornHarvestForm');
  const acornGratitudeInput = document.getElementById('acornGratitudeInput');
  const habitPills = document.querySelectorAll('.habit-pill-btn');

  if (btnOpenAcornHarvest && acornHarvestModal) {
    btnOpenAcornHarvest.addEventListener('click', () => {
      acornHarvestModal.classList.remove('hidden');
      if (acornGratitudeInput) acornGratitudeInput.focus();
    });
  }

  if (closeAcornHarvestBtn && acornHarvestModal) {
    closeAcornHarvestBtn.addEventListener('click', () => {
      acornHarvestModal.classList.add('hidden');
    });
  }

  habitPills.forEach(pill => {
    pill.addEventListener('click', () => {
      const habit = pill.getAttribute('data-habit');
      if (acornGratitudeInput) acornGratitudeInput.value = `Completed: ${habit}`;
    });
  });

  if (acornHarvestForm) {
    acornHarvestForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const val = acornGratitudeInput ? acornGratitudeInput.value.trim() : '';
      if (!val) return;

      acorns += 1;
      setStoredData(STORAGE_KEYS.ACORNS, acorns);
      updateDashboard();

      if (acornHarvestModal) acornHarvestModal.classList.add('hidden');
      if (acornGratitudeInput) acornGratitudeInput.value = '';

      const barnabyNote = document.getElementById('barnabySpeechBubbleText');
      if (barnabyNote) {
        barnabyNote.textContent = `"I tucked away your acorn: '${val}'! Small steps make our sanctuary flourish."`;
      }
    });
  }

  /* --------------------------------------------------------------------------
     B. PENGUIN'S PAUSE (60s Box Breathing & Mindful Lagoon Observation)
     -------------------------------------------------------------------------- */
  const startBreathingBtn = document.getElementById('startBreathingBtn');
  const pauseBreathingBtn = document.getElementById('pauseBreathingBtn');
  const resetBreathingBtn = document.getElementById('resetBreathingBtn');
  const breathingStage = document.getElementById('anchor-moment-stage');
  const breathingPhaseText = document.getElementById('breathingPhase');
  const phaseCountdown = document.getElementById('phaseCountdown');
  const sessionTimeRemaining = document.getElementById('sessionTimeRemaining');
  const cycleCounter = document.getElementById('cycleCounter');
  const sessionProgressBar = document.getElementById('sessionProgressBar');
  const penguinEyes = document.getElementById('penguinEyes');
  const penguinEyesClosed = document.getElementById('penguinEyesClosed');
  const penguinPrompt = document.getElementById('penguinPrompt');
  const celebrationModal = document.getElementById('celebrationModal');
  const closeModalBtn = document.getElementById('closeModalBtn');
  const btnObserveLagoon = document.getElementById('btnObserveLagoon');

  const chipInhale = document.getElementById('chipInhale');
  const chipHold1 = document.getElementById('chipHold1');
  const chipExhale = document.getElementById('chipExhale');
  const chipHold2 = document.getElementById('chipHold2');

  let breathingInterval = null;
  let isBreathingActive = false;
  let isBreathingPaused = false;
  let remainingSessionSeconds = 60;
  let currentCycle = 1;
  const TOTAL_CYCLES = 4;

  const phases = [
    { name: 'Inhale', duration: 4, chip: chipInhale, eyesClosed: false, prompt: "Inhale tropical morning air... fill your belly gently." },
    { name: 'Hold', duration: 4, chip: chipHold1, eyesClosed: true, prompt: "Hold the stillness... let your shoulders relax completely." },
    { name: 'Exhale', duration: 4, chip: chipExhale, eyesClosed: false, prompt: "Slowly exhale all tension out into the jungle breeze..." },
    { name: 'Rest', duration: 4, chip: chipHold2, eyesClosed: true, prompt: "Rest in quiet awareness before the next breath." }
  ];

  let currentPhaseIdx = 0;
  let phaseSecondsRemaining = 4;

  const setActivePhaseChip = (activeChip) => {
    [chipInhale, chipHold1, chipExhale, chipHold2].forEach(c => {
      if (c) c.classList.remove('active');
    });
    if (activeChip) activeChip.classList.add('active');
  };

  const updateBreathingUI = () => {
    const curPhase = phases[currentPhaseIdx];
    if (breathingPhaseText) breathingPhaseText.textContent = curPhase.name;
    if (phaseCountdown) phaseCountdown.textContent = `${phaseSecondsRemaining}s`;
    if (sessionTimeRemaining) sessionTimeRemaining.textContent = `${remainingSessionSeconds}s`;
    if (cycleCounter) cycleCounter.textContent = `Cycle ${currentCycle} of ${TOTAL_CYCLES}`;

    if (sessionProgressBar) {
      sessionProgressBar.style.width = `${(remainingSessionSeconds / 60) * 100}%`;
    }

    setActivePhaseChip(curPhase.chip);

    if (penguinPrompt) penguinPrompt.textContent = `"${curPhase.prompt}"`;

    if (penguinEyes && penguinEyesClosed) {
      if (curPhase.eyesClosed) {
        penguinEyes.classList.add('hidden');
        penguinEyesClosed.classList.remove('hidden');
      } else {
        penguinEyes.classList.remove('hidden');
        penguinEyesClosed.classList.add('hidden');
      }
    }

    if (breathingStage) {
      breathingStage.classList.remove('breathing-inhale', 'breathing-exhale');
      if (curPhase.name === 'Inhale') breathingStage.classList.add('breathing-inhale');
      else if (curPhase.name === 'Exhale') breathingStage.classList.add('breathing-exhale');
    }
  };

  const tickBreathing = () => {
    if (isBreathingPaused) return;
    remainingSessionSeconds -= 1;
    phaseSecondsRemaining -= 1;

    if (phaseSecondsRemaining <= 0) {
      currentPhaseIdx = (currentPhaseIdx + 1) % phases.length;
      if (currentPhaseIdx === 0) {
        currentCycle = Math.min(currentCycle + 1, TOTAL_CYCLES);
      }
      phaseSecondsRemaining = phases[currentPhaseIdx].duration;
    }

    updateBreathingUI();

    if (remainingSessionSeconds <= 0) {
      completeBreathingSession();
    }
  };

  const startBreathing = () => {
    if (!isBreathingActive) {
      isBreathingActive = true;
      isBreathingPaused = false;
      remainingSessionSeconds = 60;
      currentCycle = 1;
      currentPhaseIdx = 0;
      phaseSecondsRemaining = phases[0].duration;

      updateBreathingUI();
      breathingInterval = setInterval(tickBreathing, 1000);

      if (startBreathingBtn) {
        startBreathingBtn.disabled = true;
        startBreathingBtn.style.opacity = '0.6';
      }
      if (pauseBreathingBtn) pauseBreathingBtn.disabled = false;
    } else if (isBreathingPaused) {
      isBreathingPaused = false;
      if (pauseBreathingBtn) {
        pauseBreathingBtn.innerHTML = `
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect></svg>
          <span>Pause</span>
        `;
      }
    }
  };

  const pauseBreathing = () => {
    if (!isBreathingActive) return;
    isBreathingPaused = !isBreathingPaused;
    if (pauseBreathingBtn) {
      pauseBreathingBtn.innerHTML = isBreathingPaused
        ? `<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg><span>Resume</span>`
        : `<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect></svg><span>Pause</span>`;
    }
  };

  const resetBreathing = () => {
    if (breathingInterval) clearInterval(breathingInterval);
    breathingInterval = null;
    isBreathingActive = false;
    isBreathingPaused = false;
    remainingSessionSeconds = 60;
    currentCycle = 1;
    currentPhaseIdx = 0;
    phaseSecondsRemaining = 4;

    if (breathingPhaseText) breathingPhaseText.textContent = 'Ready';
    if (phaseCountdown) phaseCountdown.textContent = '4s';
    if (sessionTimeRemaining) sessionTimeRemaining.textContent = '60s';
    if (cycleCounter) cycleCounter.textContent = 'Cycle 1 of 4';
    if (sessionProgressBar) sessionProgressBar.style.width = '100%';

    setActivePhaseChip(null);

    if (startBreathingBtn) {
      startBreathingBtn.disabled = false;
      startBreathingBtn.style.opacity = '1';
    }
    if (pauseBreathingBtn) {
      pauseBreathingBtn.disabled = true;
      pauseBreathingBtn.innerHTML = `
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect></svg>
        <span>Pause</span>
      `;
    }

    if (penguinEyes && penguinEyesClosed) {
      penguinEyes.classList.remove('hidden');
      penguinEyesClosed.classList.add('hidden');
    }

    if (penguinPrompt) {
      penguinPrompt.textContent = '"Take a slow, deep breath with me... you are safe here in the quiet forest."';
    }

    if (breathingStage) breathingStage.classList.remove('breathing-inhale', 'breathing-exhale');
  };

  const completeBreathingSession = () => {
    resetBreathing();
    breathingSessions += 1;
    totalBreathSeconds += 60;
    acorns += 1;

    setStoredData(STORAGE_KEYS.BREATHING_SESSIONS, breathingSessions);
    setStoredData(STORAGE_KEYS.TOTAL_BREATH_SECONDS, totalBreathSeconds);
    setStoredData(STORAGE_KEYS.ACORNS, acorns);

    updateDashboard();
    if (celebrationModal) celebrationModal.classList.remove('hidden');
  };

  if (startBreathingBtn) startBreathingBtn.addEventListener('click', startBreathing);
  if (pauseBreathingBtn) pauseBreathingBtn.addEventListener('click', pauseBreathing);
  if (resetBreathingBtn) resetBreathingBtn.addEventListener('click', resetBreathing);
  if (closeModalBtn && celebrationModal) {
    closeModalBtn.addEventListener('click', () => celebrationModal.classList.add('hidden'));
  }

  // Mindful Lagoon Observation (20 seconds quiet watch)
  if (btnObserveLagoon) {
    btnObserveLagoon.addEventListener('click', () => {
      if (penguinPrompt) {
        penguinPrompt.textContent = '"Look at the water rings spreading outwards. Notice each ripple expanding, softening, and becoming still again. You can do the same with your thoughts."';
      }
    });
  }

  /* --------------------------------------------------------------------------
     C. RABBIT'S HIDEAWAY (5-Sense Grounding Stepper)
     -------------------------------------------------------------------------- */
  const btnOpenGroundingModal = document.getElementById('btnOpenGroundingModal');
  const groundingModal = document.getElementById('groundingModal');
  const closeGroundingBtn = document.getElementById('closeGroundingBtn');

  if (btnOpenGroundingModal && groundingModal) {
    btnOpenGroundingModal.addEventListener('click', () => {
      groundingModal.classList.remove('hidden');
    });
  }

  if (closeGroundingBtn && groundingModal) {
    closeGroundingBtn.addEventListener('click', () => {
      groundingModal.classList.add('hidden');
      cheerRabbit();
    });
  }

  /* --------------------------------------------------------------------------
     D. HIDDEN DISCOVERIES (Interactive Environmental Wonders)
     -------------------------------------------------------------------------- */
  const discoveryItems = [
    { id: 'discoveryButterfly1', name: 'Golden Sun Butterfly', emoji: '🦋', desc: 'A radiant golden butterfly dancing through the sunbeams, whispering that light always returns.' },
    { id: 'discoveryButterfly2', name: 'Morpho Blue Butterfly', emoji: '✨', desc: 'A turquoise jewel flitting past broad palm leaves, reminding you of the vastness of the sky.' },
    { id: 'discoveryFlower', name: 'Wild Tropical Orchid', emoji: '🌺', desc: 'A resilient magenta orchid blooming quietly in the humid shade, without needing anyone’s permission.' },
    { id: 'discoveryMushroom', name: 'Glowing Chanterelle', emoji: '🍄', desc: 'A bioluminescent moss mushroom providing warm, golden guidance in the quiet darkness.' },
    { id: 'discoveryCrystal', name: 'River Lagoon Crystal', emoji: '💎', desc: 'A smoothed quartz stone polished by millions of gentle water currents over centuries.' },
    { id: 'discoveryBird', name: 'Singing Toucan', emoji: '🦜', desc: 'A colorful feathered companion whose cheerful call greets each tropical sunrise.' }
  ];

  const itemDiscoveryPopup = document.getElementById('itemDiscoveryPopup');
  const itemDiscoveryIcon = document.getElementById('itemDiscoveryIcon');
  const itemDiscoveryTitle = document.getElementById('itemDiscoveryTitle');
  const itemDiscoveryDesc = document.getElementById('itemDiscoveryDesc');
  const closeItemDiscoveryBtn = document.getElementById('closeItemDiscoveryBtn');

  const btnOpenDiscoveryLog = document.getElementById('btnOpenDiscoveryLog');
  const discoveryLogModal = document.getElementById('discoveryLogModal');
  const closeDiscoveryLogBtn = document.getElementById('closeDiscoveryLogBtn');
  const modalDiscoveryCount = document.getElementById('modalDiscoveryCount');
  const discoveriesGridDisplay = document.getElementById('discoveriesGridDisplay');
  const unlockedDiscoveriesCount = document.getElementById('unlockedDiscoveriesCount');

  const triggerDiscovery = (item) => {
    if (!unlockedDiscoveries.includes(item.id)) {
      unlockedDiscoveries.push(item.id);
      acorns += 1;
      setStoredData(STORAGE_KEYS.DISCOVERIES, unlockedDiscoveries);
      setStoredData(STORAGE_KEYS.ACORNS, acorns);
      updateDashboard();
    }

    if (itemDiscoveryIcon) itemDiscoveryIcon.textContent = item.emoji;
    if (itemDiscoveryTitle) itemDiscoveryTitle.textContent = item.name;
    if (itemDiscoveryDesc) itemDiscoveryDesc.textContent = item.desc;
    if (itemDiscoveryPopup) itemDiscoveryPopup.classList.remove('hidden');
  };

  discoveryItems.forEach(item => {
    const el = document.getElementById(item.id);
    if (el) {
      el.addEventListener('click', () => triggerDiscovery(item));
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          triggerDiscovery(item);
        }
      });
    }
  });

  if (closeItemDiscoveryBtn && itemDiscoveryPopup) {
    closeItemDiscoveryBtn.addEventListener('click', () => itemDiscoveryPopup.classList.add('hidden'));
  }

  // Render Discoveries in Modal Log
  const renderDiscoveriesModal = () => {
    if (!discoveriesGridDisplay) return;
    discoveriesGridDisplay.innerHTML = '';
    if (modalDiscoveryCount) modalDiscoveryCount.textContent = String(unlockedDiscoveries.length);
    if (unlockedDiscoveriesCount) unlockedDiscoveriesCount.textContent = String(unlockedDiscoveries.length);

    discoveryItems.forEach(item => {
      const isFound = unlockedDiscoveries.includes(item.id);
      const card = document.createElement('div');
      card.className = `discovery-badge-card ${isFound ? 'unlocked' : ''}`;
      card.innerHTML = `
        <span class="discovery-glyph">${isFound ? item.emoji : '🔒'}</span>
        <div class="discovery-info">
          <strong>${isFound ? item.name : 'Hidden Wonder'}</strong>
          <small>${isFound ? item.desc : 'Explore the jungle to discover this.'}</small>
        </div>
      `;
      discoveriesGridDisplay.appendChild(card);
    });
  };

  if (btnOpenDiscoveryLog && discoveryLogModal) {
    btnOpenDiscoveryLog.addEventListener('click', () => {
      renderDiscoveriesModal();
      discoveryLogModal.classList.remove('hidden');
    });
  }

  if (closeDiscoveryLogBtn && discoveryLogModal) {
    closeDiscoveryLogBtn.addEventListener('click', () => discoveryLogModal.classList.add('hidden'));
  }

  renderDiscoveriesModal();

  /* --------------------------------------------------------------------------
     E. CALM CORNER (10s Micro-Pause, Body Scan, 4-7-8 Breath)
     -------------------------------------------------------------------------- */
  const btn10SecPause = document.getElementById('btn10SecPause');
  const btnBodyScan = document.getElementById('btnBodyScan');
  const btn478Breathing = document.getElementById('btn478Breathing');

  if (btn10SecPause) {
    btn10SecPause.addEventListener('click', () => {
      alert("⏳ 10-Second Micro-Pause:\n\nClose your eyes right now. Drop your shoulders away from your ears. Take one deep, unhurried exhale.\n\nYou are here, safe and anchored.");
    });
  }

  if (btnBodyScan) {
    btnBodyScan.addEventListener('click', () => {
      alert("🌿 Tropical Body Scan:\n\n1. Soften your forehead and unclamp your jaw.\n2. Release tightness in your neck and chest.\n3. Feel your belly soften.\n4. Feel the firm support of the floor beneath your feet.");
    });
  }

  if (btn478Breathing) {
    btn478Breathing.addEventListener('click', () => {
      alert("🌙 4-7-8 Deep Sleep & Rest Breath:\n\n1. Inhale quietly through your nose for 4 seconds.\n2. Gently hold your breath for 7 seconds.\n3. Exhale completely through your mouth for 8 seconds.\n\nRepeat 3 times whenever your mind feels overstimulated.");
    });
  }

  /* --------------------------------------------------------------------------
     F. FOCUS FOREST (Gentle Study & Work Space)
     -------------------------------------------------------------------------- */
  const focusTimeDisplay = document.getElementById('focusTimeDisplay');
  const focusStateLabel = document.getElementById('focusStateLabel');
  const focusTreeIcon = document.getElementById('focusTreeIcon');
  const btnStartFocus = document.getElementById('btnStartFocus');
  const btnPauseFocus = document.getElementById('btnPauseFocus');
  const btnResetFocus = document.getElementById('btnResetFocus');
  const focusPresetChips = document.querySelectorAll('.focus-preset-chip');

  let focusTotalSeconds = 25 * 60;
  let focusRemainingSeconds = 25 * 60;
  let focusInterval = null;
  let isFocusRunning = false;

  const updateFocusDisplay = () => {
    const mins = Math.floor(focusRemainingSeconds / 60);
    const secs = focusRemainingSeconds % 60;
    if (focusTimeDisplay) {
      focusTimeDisplay.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    }

    if (focusTreeIcon) {
      const progress = 1 - (focusRemainingSeconds / focusTotalSeconds);
      if (progress < 0.3) focusTreeIcon.textContent = '🌱';
      else if (progress < 0.7) focusTreeIcon.textContent = '🌿';
      else focusTreeIcon.textContent = '🌲';
    }
  };

  const startFocusTimer = () => {
    if (!isFocusRunning) {
      isFocusRunning = true;
      if (focusStateLabel) focusStateLabel.textContent = 'Focusing in the Jungle...';
      if (btnStartFocus) btnStartFocus.disabled = true;
      if (btnPauseFocus) btnPauseFocus.disabled = false;

      focusInterval = setInterval(() => {
        focusRemainingSeconds -= 1;
        updateFocusDisplay();

        if (focusRemainingSeconds <= 0) {
          clearInterval(focusInterval);
          isFocusRunning = false;
          if (focusStateLabel) focusStateLabel.textContent = 'Focus Session Complete!';
          if (btnStartFocus) btnStartFocus.disabled = false;
          if (btnPauseFocus) btnPauseFocus.disabled = true;

          const addedMins = Math.round(focusTotalSeconds / 60);
          focusMinutes += addedMins;
          setStoredData(STORAGE_KEYS.FOCUS_MINUTES, focusMinutes);
          updateDashboard();

          alert(`🎉 Great job! You completed a ${addedMins}-minute focus session in the Jungle!`);
        }
      }, 1000);
    }
  };

  const pauseFocusTimer = () => {
    if (isFocusRunning) {
      clearInterval(focusInterval);
      isFocusRunning = false;
      if (focusStateLabel) focusStateLabel.textContent = 'Focus Paused';
      if (btnStartFocus) btnStartFocus.disabled = false;
      if (btnPauseFocus) btnPauseFocus.disabled = true;
    }
  };

  const resetFocusTimer = () => {
    if (focusInterval) clearInterval(focusInterval);
    isFocusRunning = false;
    focusRemainingSeconds = focusTotalSeconds;
    if (focusStateLabel) focusStateLabel.textContent = 'Ready to Focus';
    if (btnStartFocus) btnStartFocus.disabled = false;
    if (btnPauseFocus) btnPauseFocus.disabled = true;
    updateFocusDisplay();
  };

  if (btnStartFocus) btnStartFocus.addEventListener('click', startFocusTimer);
  if (btnPauseFocus) btnPauseFocus.addEventListener('click', pauseFocusTimer);
  if (btnResetFocus) btnResetFocus.addEventListener('click', resetFocusTimer);

  focusPresetChips.forEach(chip => {
    chip.addEventListener('click', () => {
      focusPresetChips.forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      const mins = parseInt(chip.getAttribute('data-mins'), 10) || 25;
      focusTotalSeconds = mins * 60;
      focusRemainingSeconds = focusTotalSeconds;
      resetFocusTimer();
    });
  });

  updateFocusDisplay();

  /* ==========================================================================
     8. FOREST COMPANION AI (Gemini Chat & Multi-Character Integration)
     ========================================================================== */
  const chatForm = document.getElementById('chatForm');
  const chatInput = document.getElementById('chatInput');
  const chatMessages = document.getElementById('chatMessages');
  const typingIndicator = document.getElementById('typingIndicator');
  const typingText = document.getElementById('typingText');
  const clearChatBtn = document.getElementById('clearChatBtn');
  const voiceInputBtn = document.getElementById('voiceInputBtn');
  const voiceStatusBar = document.getElementById('voiceStatusBar');
  const chatPromptChips = document.querySelectorAll('.chip-btn');
  const companionPillBtns = document.querySelectorAll('.companion-pill-btn');
  const chatCompanionTitle = document.getElementById('chatCompanionTitle');
  const chatCompanionStatus = document.getElementById('chatCompanionStatus');
  const chatOnlineDot = document.getElementById('chatOnlineDot');

  let selectedCompanion = 'lumi';

  const companionConfig = {
    lumi: {
      name: 'Lumi (Rabbit)',
      fullName: 'MindAnchor — Lumi (Rabbit)',
      status: '✨ Soft-spoken, comforting & empathetic • Powered by Gemini AI',
      typing: 'Lumi is listening gently...',
      greeting: "Hello! 🐰 I'm Lumi, your gentle forest companion. You can talk freely with me, or switch to Barnaby 🐿️ or Pippin 🐧 anytime above. Whether you want to vent, sort through a crowded mind, or just chat easily in English or Hinglish, I'm right here. How are you feeling today?",
      switchNote: "Hello, I'm Lumi 🐰. I'm right here beside you on the moss. Take your time—what's on your mind today?"
    },
    barnaby: {
      name: 'Barnaby (Squirrel)',
      fullName: 'MindAnchor — Barnaby (Squirrel)',
      status: '✨ Curious, cheerful & encouraging • Powered by Gemini AI',
      typing: 'Barnaby is listening cheerfully...',
      greeting: "Hey there! 🐿️ Barnaby here on the branches! Ready to celebrate a little win, talk through what's on your plate, or just chat easily about your day. What's on your mind?",
      switchNote: "Barnaby here! 🐿️ Every small step counts. Tell me what's going on, or let's find something kind to celebrate."
    },
    pippin: {
      name: 'Pippin (Penguin)',
      fullName: 'MindAnchor — Pippin (Penguin)',
      status: '✨ Calm, patient & breathing guide • Powered by Gemini AI',
      typing: 'Pippin is pausing peacefully...',
      greeting: "Peaceful greetings from the pond pool 🐧. I'm Pippin. We have all the time we need right here. How does your breath and your mind feel right now?",
      switchNote: "I'm right here beside the quiet water 🐧. Follow the gentle ripples. Take a slow breath with me whenever you're ready."
    }
  };

  // Seed conversation history with the initial active greeting so the model has complete turn context
  let conversationHistory = [
    { role: 'model', text: companionConfig.lumi.greeting }
  ];

  const updateActiveCompanionUI = (compKey, showSwitchNote = true) => {
    selectedCompanion = compKey;
    const cfg = companionConfig[compKey] || companionConfig.lumi;

    companionPillBtns.forEach(btn => {
      const isSelected = btn.getAttribute('data-companion') === compKey;
      btn.classList.toggle('active', isSelected);
      btn.setAttribute('aria-checked', String(isSelected));
    });

    if (chatCompanionTitle) chatCompanionTitle.textContent = cfg.fullName;
    if (chatCompanionStatus) chatCompanionStatus.textContent = cfg.status;
    if (typingText) typingText.textContent = cfg.typing;
    if (chatOnlineDot) chatOnlineDot.setAttribute('title', `${cfg.name} is here listening`);

    if (showSwitchNote && chatMessages) {
      appendChatMessage('model', cfg.switchNote);
    }

    // Trigger welcoming flourish on newly chosen companion
    if (typeof charAnimationManager !== 'undefined') {
      charAnimationManager.triggerCelebration(compKey);
    }
  };

  companionPillBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const comp = btn.getAttribute('data-companion');
      if (comp && comp !== selectedCompanion) {
        updateActiveCompanionUI(comp, true);
      }
    });
  });

  const appendChatMessage = (role, text) => {
    if (!chatMessages) return;
    const msgDiv = document.createElement('div');
    msgDiv.className = `chat-msg ${role === 'user' ? 'msg-user' : 'msg-ai'}`;
    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    msgDiv.innerHTML = `
      <div class="msg-bubble">
        <p>${text}</p>
        <span class="msg-timestamp">${timeStr}</span>
      </div>
    `;

    chatMessages.appendChild(msgDiv);
    chatMessages.scrollTop = chatMessages.scrollHeight;
    conversationHistory.push({ role, text });
  };

  // Visible, graceful error rendering (never show a fake AI answer on real API error)
  const renderChatError = (failedUserMessage) => {
    if (!chatMessages) return;
    const errDiv = document.createElement('div');
    errDiv.className = 'chat-msg msg-ai msg-error-state';
    errDiv.innerHTML = `
      <div class="msg-bubble error-bubble">
        <p>🍃 <em>The connection to the forest companion service was momentarily interrupted. Spikes in model demand are temporary.</em></p>
        <button type="button" class="btn btn-outline btn-sm btn-retry-send">🔄 Tap to Retry</button>
      </div>
    `;

    const retryBtn = errDiv.querySelector('.btn-retry-send');
    if (retryBtn) {
      retryBtn.addEventListener('click', () => {
        errDiv.remove();
        // Remove the failed user entry from history so retrying doesn't duplicate
        if (conversationHistory.length > 0 && conversationHistory[conversationHistory.length - 1].text === failedUserMessage) {
          conversationHistory.pop();
        }
        handleSendMessage(failedUserMessage);
      });
    }

    chatMessages.appendChild(errDiv);
    chatMessages.scrollTop = chatMessages.scrollHeight;
  };

  const handleSendMessage = async (userText) => {
    if (!userText || !userText.trim()) return;
    const cleanText = userText.trim();

    // Logged-in user ke liye chat session ensure karo (pehle message par naya session banega).
    const sessionId = await ensureSessionForMessage(cleanText);

    // Snapshot preceding history before appending this new user message
    const historyPayload = conversationHistory.slice(-12);

    appendChatMessage('user', cleanText);
    if (chatInput) chatInput.value = '';

    // Active companion enters listening state immediately
    if (typeof charAnimationManager !== 'undefined') {
      charAnimationManager.setCompanionState(selectedCompanion, 'listening');
    }

    if (typingIndicator) typingIndicator.classList.remove('hidden');
    if (chatMessages) chatMessages.scrollTop = chatMessages.scrollHeight;

    // Transition to thinking state after a micro-moment
    setTimeout(() => {
      if (typeof charAnimationManager !== 'undefined' && typingIndicator && !typingIndicator.classList.contains('hidden')) {
        charAnimationManager.setCompanionState(selectedCompanion, 'thinking');
      }
    }, 450);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({
          message: cleanText,
          history: historyPayload,
          character: selectedCompanion,
          sessionId: sessionId || undefined
        })
      });

      if (typingIndicator) typingIndicator.classList.add('hidden');

      if (!response.ok) {
        const errJson = await response.json().catch(() => ({}));
        throw new Error(errJson.error || `Server responded with ${response.status}`);
      }

      const data = await response.json();

      if (data && data.reply && typeof data.reply === 'string') {
        const replyText = data.reply.trim();
        appendChatMessage('model', replyText);

        // Saved session ka title/time sidebar me refresh karo (sirf logged-in users).
        if (authUser) loadChatSessions();

        // Emotional sentiment reaction state
        if (typeof charAnimationManager !== 'undefined') {
          const isCelebratory = /yay|congrat|celebrat|acorn|proud|great|wonderful|step|bloom|cheer|smile|win|victory/i.test(replyText);
          const isComforting = /breath|gentle|heavy|soft|listen|safe|hold|pace|anxious|sad|overwhelm|rest|pause|calm|anchor/i.test(replyText);

          if (isCelebratory) {
            charAnimationManager.triggerCelebration(selectedCompanion);
          } else if (isComforting) {
            charAnimationManager.triggerComfort(selectedCompanion);
          } else {
            setTimeout(() => {
              charAnimationManager.setCompanionState(selectedCompanion, 'idle');
            }, 1500);
          }
        }
      } else {
        throw new Error('Invalid or empty response format from companion service');
      }
    } catch (err) {
      console.error('Chat API error:', err);
      if (typingIndicator) typingIndicator.classList.add('hidden');
      if (typeof charAnimationManager !== 'undefined') {
        charAnimationManager.setCompanionState(selectedCompanion, 'idle');
      }

      // Display a visible, honest, gentle error notice with retry capability (no fake responses)
      renderChatError(cleanText);
    }
  };

  if (chatForm) {
    chatForm.addEventListener('submit', (e) => {
      e.preventDefault();
      if (chatInput) handleSendMessage(chatInput.value);
    });
  }

  chatPromptChips.forEach(chip => {
    chip.addEventListener('click', () => {
      const prompt = chip.getAttribute('data-prompt');
      if (prompt) handleSendMessage(prompt);
    });
  });

  if (clearChatBtn) {
    clearChatBtn.addEventListener('click', () => {
      // Clear Chat ab naya chat shuru karta hai (saved history sidebar me safe rehti hai).
      startNewChat();
    });
  }

  // Voice speech recognition for Chat
  let chatSpeechRecognizer = null;
  let isChatListening = false;
  if (SpeechClass) {
    chatSpeechRecognizer = new SpeechClass();
    chatSpeechRecognizer.continuous = false;
    chatSpeechRecognizer.interimResults = false;
    chatSpeechRecognizer.lang = 'en-US';

    chatSpeechRecognizer.onstart = () => {
      isChatListening = true;
      if (voiceInputBtn) voiceInputBtn.classList.add('recording');
      if (voiceStatusBar) voiceStatusBar.classList.remove('hidden');
    };

    chatSpeechRecognizer.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      if (chatInput) {
        chatInput.value = transcript;
        chatInput.focus();
      }
    };

    chatSpeechRecognizer.onerror = () => {
      isChatListening = false;
      if (voiceInputBtn) voiceInputBtn.classList.remove('recording');
      if (voiceStatusBar) voiceStatusBar.classList.add('hidden');
    };

    chatSpeechRecognizer.onend = () => {
      isChatListening = false;
      if (voiceInputBtn) voiceInputBtn.classList.remove('recording');
      if (voiceStatusBar) voiceStatusBar.classList.add('hidden');
    };
  }

  if (voiceInputBtn) {
    voiceInputBtn.addEventListener('click', () => {
      if (!chatSpeechRecognizer) {
        alert("Voice recognition is not supported in this browser. You can type your reflections directly!");
        return;
      }
      if (isChatListening) {
        chatSpeechRecognizer.stop();
      } else {
        chatSpeechRecognizer.start();
      }
    });
  }

  /* ==========================================================================
     8.5 AUTHENTICATION + SAVED CHAT SESSIONS
     --------------------------------------------------------------------------
     - User login/signup kar sakta hai (email + password).
     - Bina login ke bhi chat chalti hai, par kuch save nahi hota.
     - Login ke baad har chat "session" ban jaati hai (ChatGPT jaisa sidebar),
       aur ek user ke multiple sessions ho sakte hain.
     ========================================================================== */
  const AUTH_TOKEN_KEY = 'mindanchor_auth_token';

  let authToken = localStorage.getItem(AUTH_TOKEN_KEY) || '';
  let authUser = null;              // { id, email, name }
  let authMode = 'signin';          // 'signin' | 'signup'
  let chatSessions = [];            // user ki saved chat sessions ki list
  let currentChatSessionId = null;  // abhi open session (null = naya chat)

  // --- DOM references for auth + sessions UI ---
  const authNavBtn = document.getElementById('authNavBtn');
  const authNavText = document.getElementById('authNavText');
  const authMenu = document.getElementById('authMenu');
  const authMenuName = document.getElementById('authMenuName');
  const authMenuEmail = document.getElementById('authMenuEmail');
  const authMenuAvatar = document.getElementById('authMenuAvatar');
  const authMenuLogoutBtn = document.getElementById('authMenuLogoutBtn');
  const authModal = document.getElementById('authModal');
  const authModalCloseBtn = document.getElementById('authModalCloseBtn');
  const authModalTitle = document.getElementById('authModalTitle');
  const authModalSubtitle = document.getElementById('authModalSubtitle');
  const authTabs = document.querySelectorAll('.auth-tab');
  const authForm = document.getElementById('authForm');
  const authNameField = document.getElementById('authNameField');
  const authNameInput = document.getElementById('authNameInput');
  const authEmailInput = document.getElementById('authEmailInput');
  const authPasswordInput = document.getElementById('authPasswordInput');
  const authErrorMsg = document.getElementById('authErrorMsg');
  const authSubmitBtn = document.getElementById('authSubmitBtn');
  const sessionsList = document.getElementById('sessionsList');
  const sessionsGuestCta = document.getElementById('sessionsGuestCta');
  const newChatBtn = document.getElementById('newChatBtn');
  const sessionsSignInBtn = document.getElementById('sessionsSignInBtn');

  // Logged-in hone par Authorization header banao (warna khaali object).
  const authHeaders = () => (authToken ? { Authorization: `Bearer ${authToken}` } : {});

  // Auth token ko localStorage me save karo ya clear karo.
  const saveAuthToken = (token) => {
    authToken = token || '';
    if (authToken) localStorage.setItem(AUTH_TOKEN_KEY, authToken);
    else localStorage.removeItem(AUTH_TOKEN_KEY);
  };

  // Timestamp ko chhota readable label banao ("Just now", "5m ago", "2h ago").
  const formatRelativeTime = (ts) => {
    const diff = Date.now() - Number(ts || 0);
    if (!ts || diff < 60000) return 'Just now';
    const mins = Math.floor(diff / 60000);
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    return `${Math.floor(hrs / 24)}d ago`;
  };

  // conversationHistory se poora chat window dobara draw karo (append nahi karta).
  const renderConversation = () => {
    if (!chatMessages) return;
    chatMessages.innerHTML = '';
    conversationHistory.forEach((m) => {
      const msgDiv = document.createElement('div');
      msgDiv.className = `chat-msg ${m.role === 'user' ? 'msg-user' : 'msg-ai'}`;
      const timeStr = m.ts
        ? new Date(m.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        : 'Just now';
      msgDiv.innerHTML = `
        <div class="msg-bubble">
          <p>${m.text}</p>
          <span class="msg-timestamp">${timeStr}</span>
        </div>`;
      chatMessages.appendChild(msgDiv);
    });
    chatMessages.scrollTop = chatMessages.scrollHeight;
  };

  // Naya chat shuru karo: conversation greeting par reset ho jati hai aur
  // agla message bhejne par (login hone par) naya session banega.
  const startNewChat = () => {
    currentChatSessionId = null;
    const cfg = companionConfig[selectedCompanion] || companionConfig.lumi;
    conversationHistory = [{ role: 'model', text: cfg.greeting }];
    renderConversation();
    renderChatSessions();
  };

  // Sidebar render karo — guest ho toh sign-in CTA, warna saved sessions dikhao.
  const renderChatSessions = () => {
    if (!sessionsList || !sessionsGuestCta) return;

    if (!authUser) {
      sessionsList.classList.add('hidden');
      sessionsList.innerHTML = '';
      sessionsGuestCta.classList.remove('hidden');
      return;
    }

    sessionsGuestCta.classList.add('hidden');
    sessionsList.classList.remove('hidden');

    if (!chatSessions.length) {
      sessionsList.innerHTML = '<p class="sessions-empty">No saved chats yet. Send a message to start one.</p>';
      return;
    }

    sessionsList.innerHTML = '';
    chatSessions.forEach((s) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'session-item' + (s.id === currentChatSessionId ? ' active' : '');
      item.setAttribute('data-session-id', s.id);
      const charEmoji = s.character === 'barnaby' ? '🐿️' : s.character === 'pippin' ? '🐧' : '🐰';
      item.innerHTML = `
        <span class="session-item-title">${charEmoji} ${s.title || 'New chat'}</span>
        <span class="session-item-time">${formatRelativeTime(s.updatedAt)}</span>
        <span class="session-item-delete" role="button" aria-label="Delete chat" title="Delete chat">✕</span>
      `;
      item.addEventListener('click', () => loadChatSession(s.id));
      const delBtn = item.querySelector('.session-item-delete');
      delBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        deleteChatSession(s.id);
      });
      sessionsList.appendChild(item);
    });
  };

  // Header auth area (button label + account menu) ko current state se update karo.
  const renderAuthUI = () => {
    if (authUser) {
      const displayName = authUser.name || authUser.email;
      if (authNavText) authNavText.textContent = displayName;
      if (authNavBtn) {
        authNavBtn.classList.add('logged-in');
        authNavBtn.title = 'Your account';
      }
      if (authMenuName) authMenuName.textContent = authUser.name || 'User';
      if (authMenuEmail) authMenuEmail.textContent = authUser.email;
      if (authMenuAvatar) authMenuAvatar.textContent = displayName.charAt(0).toUpperCase();
    } else {
      if (authNavText) authNavText.textContent = 'Sign In';
      if (authNavBtn) {
        authNavBtn.classList.remove('logged-in');
        authNavBtn.title = 'Sign In';
      }
      if (authMenu) authMenu.classList.add('hidden');
    }
    renderChatSessions();
  };

  // Sign In / Sign Up tab ka mode set karo aur form ke labels switch karo.
  const setAuthMode = (mode) => {
    authMode = mode === 'signup' ? 'signup' : 'signin';
    const isSignup = authMode === 'signup';
    authTabs.forEach((t) => {
      const active = t.getAttribute('data-auth-tab') === authMode;
      t.classList.toggle('active', active);
      t.setAttribute('aria-selected', String(active));
    });
    if (authNameField) authNameField.hidden = !isSignup;
    if (authNameInput) authNameInput.required = isSignup;
    if (authModalTitle) authModalTitle.textContent = isSignup ? 'Create your account' : 'Welcome back';
    if (authModalSubtitle) {
      authModalSubtitle.textContent = isSignup
        ? 'Sign up to save your conversations and continue them anytime.'
        : 'Sign in to keep your conversations safe and revisit them anytime.';
    }
    if (authSubmitBtn) authSubmitBtn.textContent = isSignup ? 'Create Account' : 'Sign In';
    if (authErrorMsg) authErrorMsg.classList.add('hidden');
  };

  // Auth modal kholo (default: sign in) aur email field focus karo.
  const openAuthModal = (mode = 'signin') => {
    setAuthMode(mode);
    if (authModal) authModal.classList.remove('hidden');
    setTimeout(() => authEmailInput && authEmailInput.focus(), 60);
  };

  // Auth modal band karo.
  const closeAuthModal = () => {
    if (authModal) authModal.classList.add('hidden');
  };

  // Modal ke andar error message dikhao.
  const showAuthError = (msg) => {
    if (!authErrorMsg) return;
    authErrorMsg.textContent = msg;
    authErrorMsg.classList.remove('hidden');
  };

  // Sign in / sign up form submit — API call karo, token save karo, sessions load karo.
  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    const email = authEmailInput ? authEmailInput.value.trim() : '';
    const password = authPasswordInput ? authPasswordInput.value : '';
    const name = authNameInput ? authNameInput.value.trim() : '';

    if (!email || !password) {
      showAuthError('Please fill in all required fields.');
      return;
    }
    if (authMode === 'signup' && !name) {
      showAuthError('Please enter your name.');
      return;
    }

    if (authSubmitBtn) {
      authSubmitBtn.disabled = true;
      authSubmitBtn.textContent = authMode === 'signup' ? 'Creating account…' : 'Signing in…';
    }

    try {
      const endpoint = authMode === 'signup' ? '/api/auth/signup' : '/api/auth/signin';
      const payload = authMode === 'signup' ? { email, password, name } : { email, password };
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Something went wrong. Please try again.');

      saveAuthToken(data.token);
      authUser = data.user;
      if (authForm) authForm.reset();
      closeAuthModal();
      renderAuthUI();
      await loadChatSessions();
    } catch (err) {
      showAuthError(err.message || 'Something went wrong. Please try again.');
    } finally {
      if (authSubmitBtn) {
        authSubmitBtn.disabled = false;
        authSubmitBtn.textContent = authMode === 'signup' ? 'Create Account' : 'Sign In';
      }
    }
  };

  // Token invalid/expired ho gaya (401) toh local state saaf karo.
  const handleSessionExpired = () => {
    saveAuthToken('');
    authUser = null;
    chatSessions = [];
    currentChatSessionId = null;
    renderAuthUI();
  };

  // Logout: server par token invalidate karo aur local state clear karo.
  const handleLogout = async () => {
    try {
      await fetch('/api/auth/signout', { method: 'POST', headers: authHeaders() });
    } catch {
      // Network issue ho toh bhi local logout ho jaye.
    }
    saveAuthToken('');
    authUser = null;
    chatSessions = [];
    currentChatSessionId = null;
    if (authMenu) authMenu.classList.add('hidden');
    renderAuthUI();
    startNewChat();
  };

  // Server se logged-in user ki saari saved chat sessions laao.
  const loadChatSessions = async () => {
    if (!authUser) {
      chatSessions = [];
      renderChatSessions();
      return;
    }
    try {
      const res = await fetch('/api/chat/sessions', { headers: authHeaders() });
      if (res.status === 401) {
        handleSessionExpired();
        return;
      }
      if (!res.ok) return;
      const data = await res.json();
      chatSessions = Array.isArray(data.sessions) ? data.sessions : [];
    } catch {
      chatSessions = [];
    }
    renderChatSessions();
  };

  // Nayi chat session server par banao aur uska id return karo.
  const createChatSession = async (title) => {
    try {
      const res = await fetch('/api/chat/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ character: selectedCompanion, title }),
      });
      if (!res.ok) return null;
      const data = await res.json();
      if (data.session) chatSessions.unshift(data.session);
      return data.session ? data.session.id : null;
    } catch {
      return null;
    }
  };

  // Message bhejne se pehle: logged-in user ke liye session banao agar zaroorat ho.
  // Anonymous users ke liye null return karta hai (kuch save nahi hota).
  const ensureSessionForMessage = async (firstMessageText) => {
    if (!authUser) return null;
    if (currentChatSessionId) return currentChatSessionId;
    const title = (firstMessageText || '').replace(/\s+/g, ' ').trim().slice(0, 48) || 'New chat';
    const id = await createChatSession(title);
    if (id) {
      currentChatSessionId = id;
      renderChatSessions();
    }
    return id;
  };

  // Saved session kholo aur uske saare messages chat window me dikhao.
  const loadChatSession = async (sessionId) => {
    if (!sessionId) return;
    try {
      const res = await fetch(`/api/chat/sessions/${sessionId}`, { headers: authHeaders() });
      if (!res.ok) return;
      const data = await res.json();
      if (!data.session) return;

      const comp = companionConfig[data.session.character] ? data.session.character : 'lumi';
      selectedCompanion = comp;
      currentChatSessionId = sessionId;

      // Companion pills + header update karo (switch note ke bina).
      companionPillBtns.forEach((btn) => {
        const isSel = btn.getAttribute('data-companion') === comp;
        btn.classList.toggle('active', isSel);
        btn.setAttribute('aria-checked', String(isSel));
      });
      const cfg = companionConfig[comp];
      if (chatCompanionTitle) chatCompanionTitle.textContent = cfg.fullName;
      if (chatCompanionStatus) chatCompanionStatus.textContent = cfg.status;
      if (typingText) typingText.textContent = cfg.typing;

      // Greeting ke baad saved messages se conversation rebuild karo.
      conversationHistory = [{ role: 'model', text: cfg.greeting }];
      (data.messages || []).forEach((m) => {
        conversationHistory.push({
          role: m.role === 'user' ? 'user' : 'model',
          text: m.content,
          ts: m.createdAt,
        });
      });
      renderConversation();
      renderChatSessions();
    } catch (e) {
      console.warn('Failed to load chat session:', e);
    }
  };

  // Session delete karo; agar wahi open tha toh naya chat shuru karo.
  const deleteChatSession = async (sessionId) => {
    try {
      const res = await fetch(`/api/chat/sessions/${sessionId}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      if (!res.ok) return;
      chatSessions = chatSessions.filter((s) => s.id !== sessionId);
      if (currentChatSessionId === sessionId) startNewChat();
      else renderChatSessions();
    } catch {
      // Ignore network errors on delete.
    }
  };

  // Page load par saved token se login session restore karo.
  const initAuth = async () => {
    renderAuthUI();
    if (!authToken) return;
    try {
      const res = await fetch('/api/auth/me', { headers: authHeaders() });
      if (res.ok) {
        const data = await res.json();
        authUser = data.user;
        renderAuthUI();
        await loadChatSessions();
      } else {
        saveAuthToken('');
        renderAuthUI();
      }
    } catch {
      // Network issue: token rakho, bas logged-in UI mat dikhao.
    }
  };

  // --- Auth + sessions event wiring ---
  if (authNavBtn) {
    authNavBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (authUser) {
        if (authMenu) {
          authMenu.classList.toggle('hidden');
          authNavBtn.setAttribute('aria-expanded', String(!authMenu.classList.contains('hidden')));
        }
      } else {
        openAuthModal('signin');
      }
    });
  }

  // Account menu / modal ke bahar click karne par band karo.
  document.addEventListener('click', (e) => {
    if (authMenu && !authMenu.classList.contains('hidden') && !authMenu.contains(e.target)) {
      authMenu.classList.add('hidden');
      if (authNavBtn) authNavBtn.setAttribute('aria-expanded', 'false');
    }
  });

  if (authMenuLogoutBtn) authMenuLogoutBtn.addEventListener('click', handleLogout);
  if (authForm) authForm.addEventListener('submit', handleAuthSubmit);
  authTabs.forEach((t) => {
    t.addEventListener('click', () => setAuthMode(t.getAttribute('data-auth-tab')));
  });
  if (authModalCloseBtn) authModalCloseBtn.addEventListener('click', closeAuthModal);
  if (authModal) {
    authModal.addEventListener('click', (e) => {
      if (e.target === authModal) closeAuthModal();
    });
  }
  if (newChatBtn) newChatBtn.addEventListener('click', startNewChat);
  if (sessionsSignInBtn) sessionsSignInBtn.addEventListener('click', () => openAuthModal('signup'));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && authModal && !authModal.classList.contains('hidden')) closeAuthModal();
  });

  // App start hote hi auth state restore karo.
  initAuth();

  /* ==========================================================================
     9. MY SPACE (Sanctuary Dashboard & Wellness Insights)
     ========================================================================== */
  const dashTotalMoods = document.getElementById('dashTotalMoods');
  const dashLatestMoodName = document.getElementById('dashLatestMoodName');
  const dashLatestMoodIcon = document.getElementById('dashLatestMoodIcon');
  const dashLatestMoodTime = document.getElementById('dashLatestMoodTime');
  const dashBreathingSessions = document.getElementById('dashBreathingSessions');
  const dashBreathingMinutes = document.getElementById('dashBreathingMinutes');
  const dashAcorns = document.getElementById('dashAcorns');
  const dashFocusMinutes = document.getElementById('dashFocusMinutes');
  const acornCacheDisplay = document.getElementById('acornCacheDisplay');
  const dashRecentHistoryList = document.getElementById('dashRecentHistoryList');
  const resetDataBtn = document.getElementById('resetDataBtn');

  const insightWeeklySummary = document.getElementById('insightWeeklySummary');
  const insightJournalSummary = document.getElementById('insightJournalSummary');
  const insightFavClearing = document.getElementById('insightFavClearing');
  const insightMilestoneText = document.getElementById('insightMilestoneText');

  const updateDashboard = () => {
    if (dashTotalMoods) dashTotalMoods.textContent = String(moods.length);

    if (moods.length > 0) {
      const latest = moods[0];
      if (dashLatestMoodName) dashLatestMoodName.textContent = latest.mood;
      if (dashLatestMoodIcon) dashLatestMoodIcon.textContent = latest.flower || moodFlowers[latest.mood] || '🪷';
      if (dashLatestMoodTime) dashLatestMoodTime.textContent = latest.timestamp;
    } else {
      if (dashLatestMoodName) dashLatestMoodName.textContent = 'None yet';
      if (dashLatestMoodIcon) dashLatestMoodIcon.textContent = '🌱';
      if (dashLatestMoodTime) dashLatestMoodTime.textContent = 'Plant a seed in the garden';
    }

    if (dashBreathingSessions) dashBreathingSessions.textContent = String(breathingSessions);
    if (dashBreathingMinutes) dashBreathingMinutes.textContent = String(Math.round(totalBreathSeconds / 60));
    if (dashAcorns) dashAcorns.textContent = String(acorns);
    if (dashFocusMinutes) dashFocusMinutes.textContent = String(focusMinutes);

    // Render Acorn Cache visual
    if (acornCacheDisplay) {
      acornCacheDisplay.innerHTML = '';
      const displayCount = Math.min(acorns, 36);
      for (let i = 0; i < displayCount; i++) {
        const span = document.createElement('span');
        span.className = 'cache-acorn';
        span.textContent = '🌰';
        acornCacheDisplay.appendChild(span);
      }
      if (acorns > 36) {
        const extra = document.createElement('span');
        extra.style.fontSize = '0.85rem';
        extra.style.fontWeight = '700';
        extra.style.color = '#8B4513';
        extra.textContent = `+${acorns - 36} more`;
        acornCacheDisplay.appendChild(extra);
      }
    }

    // Render recent 3 mood entries in Dashboard
    if (dashRecentHistoryList) {
      dashRecentHistoryList.innerHTML = '';
      if (moods.length === 0) {
        dashRecentHistoryList.innerHTML = `<p style="font-size:0.86rem; color:#8A7A64;">No emotional entries logged yet.</p>`;
      } else {
        moods.slice(0, 3).forEach(entry => {
          const item = document.createElement('div');
          item.className = 'mood-entry-card';
          item.innerHTML = `
            <div class="entry-left">
              <span class="entry-flower-badge">${entry.flower || moodFlowers[entry.mood] || '🌱'}</span>
              <div>
                <div class="entry-meta">
                  <span class="entry-mood-name">${entry.mood}</span>
                  <span class="entry-timestamp">${entry.timestamp}</span>
                </div>
                ${entry.notes ? `<p class="entry-notes">"${entry.notes}"</p>` : ''}
              </div>
            </div>
          `;
          dashRecentHistoryList.appendChild(item);
        });
      }
    }

    // Update Wellness Insights
    if (insightWeeklySummary) {
      insightWeeklySummary.textContent = moods.length > 0
        ? `Primary internal climate: ${moods[0].mood}. Steady presence logged across ${moods.length} total entries.`
        : 'Plant a seed in the Mood Garden to begin your gentle weekly climate map.';
    }

    if (insightJournalSummary) {
      insightJournalSummary.textContent = `${journals.length} private reflection${journals.length === 1 ? '' : 's'} safely stored in your browser.`;
    }

    if (insightFavClearing) {
      if (breathingSessions >= journals.length) {
        insightFavClearing.textContent = "Penguin's Pause Breathing Clearing";
      } else {
        insightFavClearing.textContent = "The Private Mind Journal";
      }
    }

    if (insightMilestoneText) {
      const milestones = [];
      if (breathingSessions >= 1) milestones.push("First Breath Anchor 🪷");
      if (acorns >= 5) milestones.push("Acorn Harvester 🌰");
      if (journals.length >= 2) milestones.push("Mindful Chronicler 📓");
      if (unlockedDiscoveries.length >= 3) milestones.push("Jungle Explorer 🧭");

      insightMilestoneText.textContent = milestones.length > 0
        ? milestones.join(' • ')
        : "First gentle steps into the tropical sanctuary!";
    }
  };

  // Reset Data confirmation
  if (resetDataBtn) {
    resetDataBtn.addEventListener('click', () => {
      if (confirm("Would you like to reset your personal sanctuary data? This will clear your mood garden reflections, private journal entries, and stored acorns.")) {
        localStorage.removeItem(STORAGE_KEYS.MOODS);
        localStorage.removeItem(STORAGE_KEYS.JOURNALS);
        localStorage.removeItem(STORAGE_KEYS.BREATHING_SESSIONS);
        localStorage.removeItem(STORAGE_KEYS.TOTAL_BREATH_SECONDS);
        localStorage.removeItem(STORAGE_KEYS.ACORNS);
        localStorage.removeItem(STORAGE_KEYS.FOCUS_MINUTES);
        localStorage.removeItem(STORAGE_KEYS.DISCOVERIES);
        localStorage.removeItem(STORAGE_KEYS.THOUGHTS);
        localStorage.removeItem(STORAGE_KEYS.STREAK);

        moods = [];
        journals = [];
        breathingSessions = 0;
        totalBreathSeconds = 0;
        acorns = 0;
        focusMinutes = 0;
        unlockedDiscoveries = [];
        streak = 1;

        renderVirtualSoil();
        renderMoodHistory();
        renderWeeklyPattern();
        renderJournalEntries();
        renderDiscoveriesModal();
        updateDashboard();
      }
    });
  }

  updateDashboard();

  /* ==========================================================================
     10. ENVIRONMENTAL PARTICLES CANVAS (Fireflies & Sunlit Spores)
     ========================================================================== */
  const canvas = document.getElementById('forest-particles');
  if (canvas) {
    const ctx = canvas.getContext('2d');
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    window.addEventListener('resize', () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    });

    const particles = [];
    const PARTICLE_COUNT = 38;

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      particles.push({
        x: Math.random() * width,
        y: Math.random() * height,
        radius: Math.random() * 2.5 + 1.2,
        vx: (Math.random() - 0.5) * 0.5,
        vy: (Math.random() - 0.5) * 0.4 - 0.2,
        alpha: Math.random() * 0.7 + 0.2,
        pulseSpeed: Math.random() * 0.02 + 0.01,
        color: Math.random() > 0.4 ? 'rgba(247, 208, 112,' : 'rgba(96, 211, 148,'
      });
    }

    const animateParticles = () => {
      ctx.clearRect(0, 0, width, height);

      particles.forEach(p => {
        p.x += p.vx;
        p.y += p.vy;
        p.alpha += p.pulseSpeed;

        if (p.alpha > 0.85 || p.alpha < 0.15) {
          p.pulseSpeed = -p.pulseSpeed;
        }

        if (p.x < 0) p.x = width;
        if (p.x > width) p.x = 0;
        if (p.y < 0) p.y = height;
        if (p.y > height) p.y = 0;

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = `${p.color} ${Math.max(0.1, Math.min(1, p.alpha))})`;
        ctx.shadowBlur = 8;
        ctx.shadowColor = p.color + ' 0.8)';
        ctx.fill();
        ctx.shadowBlur = 0;
      });

      requestAnimationFrame(animateParticles);
    };

    animateParticles();
  }
});

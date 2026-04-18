/**
 * useTTS — Text-to-Speech hook
 * Uses Web Speech API SpeechSynthesis with a male voice.
 * Speech rate 0.88 — calm, clinical, not robotic.
 *
 * Usage:
 *   const { speak, stop, speaking } = useTTS();
 *   speak("Your triage result is high severity.");
 */

import { useState, useEffect, useRef, useCallback } from 'react';

// Target voice preferences in order (first match wins)
const MALE_VOICE_PREFS = [
  'Google UK English Male',
  'Microsoft David',
  'Microsoft Mark',
  'Alex',
  'Daniel',
  'en-GB',   // fallback: any en-GB voice (usually male)
];

const SPEECH_RATE  = 0.88;   // calm clinical pace
const SPEECH_PITCH = 0.95;   // slightly lower = more authoritative
const SPEECH_VOL   = 1.0;

function pickMaleVoice(voices) {
  for (const pref of MALE_VOICE_PREFS) {
    const match = voices.find(v =>
      v.name.toLowerCase().includes(pref.toLowerCase()) ||
      v.lang.toLowerCase().startsWith(pref.toLowerCase())
    );
    if (match) return match;
  }
  // Last resort: any English voice
  return voices.find(v => v.lang.startsWith('en')) || voices[0] || null;
}

export function useTTS() {
  const [speaking,  setSpeaking]  = useState(false);
  const [supported, setSupported] = useState(false);
  const [voice,     setVoice]     = useState(null);
  const utterRef = useRef(null);

  useEffect(() => {
    if (!('speechSynthesis' in window)) return;
    setSupported(true);

    const loadVoices = () => {
      const voices = window.speechSynthesis.getVoices();
      if (voices.length > 0) setVoice(pickMaleVoice(voices));
    };

    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
    return () => { window.speechSynthesis.onvoiceschanged = null; };
  }, []);

  const stop = useCallback(() => {
    window.speechSynthesis?.cancel();
    setSpeaking(false);
  }, []);

  const speak = useCallback((text, options = {}) => {
    if (!supported || !text) return;
    stop();

    const utter = new SpeechSynthesisUtterance(text);
    utter.rate   = options.rate   ?? SPEECH_RATE;
    utter.pitch  = options.pitch  ?? SPEECH_PITCH;
    utter.volume = options.volume ?? SPEECH_VOL;
    if (voice) utter.voice = voice;

    utter.onstart = () => setSpeaking(true);
    utter.onend   = () => setSpeaking(false);
    utter.onerror = () => setSpeaking(false);

    utterRef.current = utter;
    window.speechSynthesis.speak(utter);
  }, [supported, voice, stop]);

  return { speak, stop, speaking, supported };
}

/**
 * buildTriageSpeech — builds a natural clinical summary for TTS
 * Designed to sound like a calm medical assistant, not a robot.
 */
export function buildTriageSpeech(data) {
  const sev       = data.severity || 'unknown';
  const dept      = data.department || 'the appropriate department';
  const urgency   = data.urgency || '';
  const score     = data.score ?? null;
  const conditions = data.conditions?.slice(0, 2) || [];
  const steps     = data.steps?.slice(0, 2) || [];
  const followUp  = data.follow_up || '';

  const sevPhrases = {
    HIGH:     'Your condition has been assessed as HIGH severity. This requires immediate medical attention.',
    MODERATE: 'Your condition has been assessed as MODERATE severity. You need medical care within the next hour.',
    LOW:      'Your condition has been assessed as LOW severity. Routine care is recommended.',
  };

  let speech = sevPhrases[sev] || `Your triage severity is ${sev}.`;

  if (score !== null) {
    speech += ` Your risk score is ${score} out of 100.`;
  }

  if (dept) {
    speech += ` You are being directed to ${dept}.`;
  }

  if (urgency && urgency !== 'Routine') {
    speech += ` Urgency level: ${urgency}.`;
  }

  if (conditions.length > 0) {
    speech += ` Possible conditions include: ${conditions.join(', ')}.`;
  }

  if (steps.length > 0) {
    speech += ` Immediate steps: ${steps[0]}.`;
    if (steps[1]) speech += ` Also, ${steps[1]}.`;
  }

  if (followUp) {
    speech += ` Follow-up note: ${followUp}`;
  }

  if (sev === 'HIGH') {
    speech += ' Please do not delay. Seek emergency care immediately.';
  }

  return speech;
}

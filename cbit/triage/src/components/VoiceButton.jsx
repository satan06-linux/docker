import React, { useState, useRef } from 'react';
import { Mic, MicOff } from 'lucide-react';
import { motion } from 'framer-motion';

export default function VoiceButton({ onTranscript }) {
  const [isRecording, setIsRecording] = useState(false);
  const [supported] = useState(() => 'webkitSpeechRecognition' in window || 'SpeechRecognition' in window);
  const recognitionRef = useRef(null);

  const startRecording = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const recognition = new SpeechRecognition();
    recognition.lang = 'en-US';
    recognition.continuous = false;
    recognition.interimResults = false;

    recognition.onresult = (e) => {
      const transcript = e.results[0][0].transcript;
      onTranscript?.(transcript);
    };
    recognition.onend = () => setIsRecording(false);
    recognition.onerror = () => setIsRecording(false);

    recognitionRef.current = recognition;
    recognition.start();
    setIsRecording(true);
  };

  const stopRecording = () => {
    recognitionRef.current?.stop();
    setIsRecording(false);
  };

  const handleClick = () => {
    if (!supported) return;
    isRecording ? stopRecording() : startRecording();
  };

  if (!supported) return null;

  return (
    <div className="relative flex justify-center items-center">
      {isRecording && (
        <>
          <motion.div
            className="absolute w-16 h-16 rounded-full bg-primary/30"
            animate={{ scale: [1, 1.5, 1], opacity: [0.7, 0, 0.7] }}
            transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut' }}
          />
          <motion.div
            className="absolute w-20 h-20 rounded-full bg-primary/20"
            animate={{ scale: [1, 1.8, 1], opacity: [0.5, 0, 0.5] }}
            transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut', delay: 0.2 }}
          />
        </>
      )}
      <motion.button
        type="button"
        whileHover={{ scale: 1.1 }}
        whileTap={{ scale: 0.95 }}
        onClick={handleClick}
        title={isRecording ? 'Stop recording' : 'Speak symptoms'}
        className={`w-12 h-12 rounded-full flex items-center justify-center z-10 shadow-lg border border-white/20 transition-colors ${
          isRecording
            ? 'bg-red-500 text-white shadow-[0_0_20px_rgba(239,68,68,0.5)]'
            : 'bg-white/10 text-primary backdrop-blur-md hover:bg-white/20 hover:shadow-[0_0_15px_rgba(14,165,233,0.4)]'
        }`}
      >
        {isRecording ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
      </motion.button>
    </div>
  );
}

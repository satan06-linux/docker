import React, { useState, useRef } from 'react';
import { Camera, FileImage, Sparkles, ScanLine, X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

export default function VisionScanner({ onScanComplete }) {
  const [file, setFile] = useState(null);
  const [scanning, setScanning] = useState(false);
  const [preview, setPreview] = useState(null);
  const fileInputRef = useRef(null);

  const handleFileChange = (e) => {
    const selected = e.target.files[0];
    if (selected) {
      setFile(selected);
      const url = URL.createObjectURL(selected);
      setPreview(url);
      simulateScan();
    }
  };

  const simulateScan = () => {
    setScanning(true);
    // Simulate API delay
    setTimeout(() => {
      setScanning(false);
      // Dummy OCR extracted data
      const extractedText = "Patient exhibits signs of moderate respiratory distress. Chest X-Ray indicates mild lower lobe opacities. Patient reports persistent cough and fatigue.";
      onScanComplete(extractedText);
    }, 3000);
  };

  const clearFile = (e) => {
    e.stopPropagation();
    setFile(null);
    setPreview(null);
    setScanning(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div className="w-full">
      <input type="file" accept="image/*" className="hidden" ref={fileInputRef} onChange={handleFileChange} />
      
      {!file ? (
        <div 
          onClick={() => fileInputRef.current?.click()}
          className="w-full h-32 border-2 border-dashed border-white/20 rounded-xl bg-white/5 hover:bg-white/10 hover:border-primary/50 transition-all cursor-pointer flex flex-col items-center justify-center gap-2 group"
        >
          <div className="p-3 bg-white/5 rounded-full group-hover:bg-primary/20 transition-colors">
            <Camera className="w-5 h-5 text-gray-400 group-hover:text-primary transition-colors" />
          </div>
          <p className="text-sm text-gray-500 group-hover:text-gray-300 transition-colors">
            Tap or Drag to upload <span className="text-primary font-semibold">ECG or X-Ray</span>
          </p>
        </div>
      ) : (
        <div className="relative w-full h-48 border border-white/20 rounded-xl overflow-hidden bg-black/60 flex items-center justify-center group">
          <img src={preview} alt="Medical scan preview" className={`object-cover w-full h-full transition-opacity ${scanning ? 'opacity-50' : 'opacity-80'}`} />
          
          <button onClick={clearFile} disabled={scanning} className="absolute top-2 right-2 p-1.5 bg-black/50 hover:bg-highRisk/80 text-white rounded-full transition-colors z-20">
            <X className="w-4 h-4" />
          </button>

          <AnimatePresence>
            {scanning && (
              <>
                <div className="absolute inset-0 bg-primary/10" />
                <motion.div 
                  initial={{ top: 0 }}
                  animate={{ top: "100%" }}
                  transition={{ duration: 1.5, repeat: Infinity, ease: "linear" }}
                  className="absolute left-0 right-0 h-1 bg-primary shadow-[0_0_15px_rgba(14,165,233,1)] z-10 flex items-center justify-center"
                >
                  <ScanLine className="w-6 h-6 text-primary absolute -bottom-3" />
                </motion.div>
                <div className="absolute z-20 flex flex-col items-center justify-center bg-black/60 px-4 py-2 rounded-lg border border-primary/40 backdrop-blur-sm">
                  <Sparkles className="w-5 h-5 text-primary animate-pulse mb-1" />
                  <span className="text-primary text-xs font-bold tracking-widest uppercase">Extracting Vision Data...</span>
                </div>
              </>
            )}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}

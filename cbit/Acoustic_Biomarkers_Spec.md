# Technical Specification: Acoustic Biomarkers for Healthcare Triage

This document outlines the technical framework for integrating **Acoustic Biomarkers** into the Agentic Healthcare Triage Assistant (AHTA). These features turn raw audio data into clinical indicators for respiratory and psychological health.

---

## 1. Core Biomarker Modules

### A. Cough Detection & Analysis
*   **Metric**: `cough_pulses` (Count), `cough_intensity` (dB), `cough_type` (Dry vs. Wet).
*   **Mechanism**:
    *   **Preprocessing**: 16kHz sampling, MFCC (Mel-frequency cepstral coefficients) extraction.
    *   **Model**: Lightweight CNN (Convolutional Neural Network) trained on the *COUGHVID* dataset.
    *   **Real-time Logic**: Segmentation of audio into 100ms windows to detect explosive "pulse" peaks characteristic of coughs.
*   **Clinical Value**: Detects secondary respiratory indicators for COVID-19, TB, or COPD exacerbation.

### B. Breathing Rate Estimation (RR)
*   **Metric**: `breathing_bpm` (Respirations Per Minute).
*   **Mechanism**:
    *   **Capture**: Background sound isolation using adaptive noise cancellation (ANC).
    *   **Analysis**: Power Spectral Density (PSD) analysis to identify rhythmic inhalation/exhalation cycles (usually in the 0.1Hz - 0.5Hz range).
    *   **Validation**: Comparing acoustic RR with user-reported SpO2 trends.
*   **Clinical Value**: Tachypnea (high RR) is a primary marker for acute respiratory distress.

### C. Speech Stress Analysis
*   **Metric**: `vocal_tension_score` (0.0 - 1.0).
*   **Mechanism**:
    *   **Features**: Jitter (frequency instability), Shimmer (amplitude instability), and Fundamental Frequency ($F_0$).
    *   **Analysis**: Tracking the "Micro-Tremor" in the 8-12Hz range of the human voice, which increases under physiological or psychological stress.
*   **Clinical Value**: High stress scores correlate with acute pain or panic, triggering a higher triage priority.

---

## 2. Technical Architecture

### Frontend (React + Web Audio API)
1.  **Audio Stream**: Use `MediaDevices.getUserMedia()` to capture pulse or breathing audio samples.
2.  **Visualization**: Real-time waveform and spectrogram using HTML5 Canvas.
3.  **Client-Side Filtering**: High-pass filter (>100Hz) to remove background hum before transmission.

### Backend (Python + Librosa + PyTorch)
1.  **Inference Pipeline**:
    ```python
    Audio Stream → Noise Suppression → Feature Extraction (MFCC) → Inference Layer → Biomarker JSON
    ```
2.  **The "Acoustic Agent"**: A new specialized agent to be added to the AHTA multi-agent system. This agent will weigh acoustic data against Fitbit vitals.

---

## 3. Implementation Roadmap for ChatGPT/Models

To turn this into a "real thing", the following model templates are recommended:

> [!TIP]
> **Recommended Model Architecture**: Use a **YamNet** or **AudioSpectrogram Transformer (AST)** base model. These are pre-trained on generic audio and can be fine-tuned specifically for medical acoustics with minimal data.

1.  **Layer 1 (Audio Quality Agent)**: A simple SNR (Signal-To-Noise) check to ensure the user is in a quiet environment.
2.  **Layer 2 (The Multi-Task Head)**: A single transformer model with three heads outputting:
    *   Categorical: `is_cough`
    *   Numerical: `respiratory_rhythm`
    *   Continuous: `stress_index`

---

## 4. Proposed UI Integration

Items to add to the **Intake Page**:
- **Microphone Icon**: "Please breathe normally for 15 seconds near your phone."
- **Animated Pulse Counters**: Visual feedback for each detected cough pulse.
- **Spectrum Analyzer**: A glowing, dynamic bridge between audio input and AI diagnosis.

---
*Document prepared for AHTA Development Phase 2.0*

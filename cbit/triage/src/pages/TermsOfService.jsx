import React from 'react';
import { motion } from 'framer-motion';

const TermsOfService = () => {
  return (
    <div className="min-h-screen bg-black text-gray-300 p-8 md:p-16">
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-4xl mx-auto space-y-8"
      >
        <h1 className="text-4xl font-bold bg-gradient-to-r from-blue-400 to-primary bg-clip-text text-transparent">
          Terms of Service
        </h1>
        <p className="text-sm text-gray-500">Last updated: April 18, 2026</p>

        <section className="space-y-4">
          <h2 className="text-2xl font-semibold text-white">1. Use of the Service</h2>
          <p>
            The Agentic Healthcare Triage Assistant is a prototype AI system meant for triaging guidance only. 
            It is NOT a replacement for qualified medical advice, diagnosis, or treatment. 
            Always seek the advice of your physician or other qualified health provider with any questions you 
            may have regarding a medical condition.
          </p>
        </section>

        <section className="space-y-4">
          <h2 className="text-2xl font-semibold text-white">2. Emergency Situations</h2>
          <p className="text-red-400 font-medium">
            IF YOU ARE EXPERIENCING A MEDICAL EMERGENCY, CALL EMERGENCY SERVICES (911 OR LOCAL EQUIVALENT) IMMEDIATELY. 
            DO NOT RELY ON THIS APP FOR TIME-CRITICAL MEDICAL INTERVENTION.
          </p>
        </section>

        <section className="space-y-4">
          <h2 className="text-2xl font-semibold text-white">3. Integration with Fitbit</h2>
          <p>
            By connecting your Fitbit account, you authorize AHTA to read your heart rate and profile data. 
            You acknowledge that consumer wearables are not clinical-grade medical devices and their data 
            may contain inaccuracies.
          </p>
        </section>

        <section className="space-y-4">
          <h2 className="text-2xl font-semibold text-white">4. Disclaimer of Liability</h2>
          <p>
            AHTA and its developers shall not be liable for any medical outcomes, decisions, or complications 
            arising from the use of this software. The user accepts all risks associated with AI-driven health triage.
          </p>
        </section>

        <div className="pt-8 border-t border-gray-800">
          <p className="text-gray-500 text-sm italic">
            By using this application, you agree to these terms in their entirety.
          </p>
        </div>
      </motion.div>
    </div>
  );
};

export default TermsOfService;

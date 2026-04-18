import React from 'react';
import { motion } from 'framer-motion';

const PrivacyPolicy = () => {
  return (
    <div className="min-h-screen bg-black text-gray-300 p-8 md:p-16">
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-4xl mx-auto space-y-8"
      >
        <h1 className="text-4xl font-bold bg-gradient-to-r from-primary to-blue-400 bg-clip-text text-transparent">
          Privacy Policy
        </h1>
        <p className="text-sm text-gray-500">Last updated: April 18, 2026</p>

        <section className="space-y-4">
          <h2 className="text-2xl font-semibold text-white">1. Information We Collect</h2>
          <p>
            The Agentic Healthcare Triage Assistant (AHTA) collects health-related data provided by you (symptoms, vitals) 
            to perform AI-powered triage analysis. If you connect your Fitbit account, we collect heart rate and age data 
            to enhance the accuracy of our triage assessments.
          </p>
        </section>

        <section className="space-y-4">
          <h2 className="text-2xl font-semibold text-white">2. How We Use Data</h2>
          <p>
            Your data is used solely for the purpose of assessing clinical urgency and providing healthcare recommendations. 
            Data is processed locally within our secure backend and transmitted to Groq LLM for analysis under strict 
            privacy protocols.
          </p>
        </section>

        <section className="space-y-4">
          <h2 className="text-2xl font-semibold text-white">3. Third-Party Integrations</h2>
          <p>
            Our service integrates with the Fitbit API. We do not sell or share your Fitbit data with third-party 
            entities. We only request the minimum scopes (<code>heartrate</code> and <code>profile</code>) required for triage.
          </p>
        </section>

        <section className="space-y-4">
          <h2 className="text-2xl font-semibold text-white">4. Your Rights</h2>
          <p>
            You can disconnect your Fitbit account at any time through the app settings or via the Fitbit portal. 
            All stored triage cases are accessible only by the authorized user and the attending medical staff.
          </p>
        </section>

        <div className="pt-8 border-t border-gray-800">
          <p className="text-gray-500">
            For privacy inquiries, contact: privacy@ahta-triage.dev
          </p>
        </div>
      </motion.div>
    </div>
  );
};

export default PrivacyPolicy;

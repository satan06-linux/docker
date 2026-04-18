import { motion } from 'framer-motion';
import { Activity, Brain, Route, Lightbulb, CheckCircle2 } from 'lucide-react';

const AGENTS = [
  { name: 'TriageAgent', icon: Activity, desc: 'Assessing severity...' },
  { name: 'DiagnosisAgent', icon: Brain, desc: 'Running differential diagnosis...' },
  { name: 'RoutingAgent', icon: Route, desc: 'Determining care pathway...' },
  { name: 'RecommendationAgent', icon: Lightbulb, desc: 'Generating action plan...' },
];

export default function LiveAgentStepper({ currentStep }) {
  return (
    <div className="flex flex-col items-center justify-center min-h-[70vh] relative">
      {/* Animated background pulse */}
      <motion.div
        className="absolute inset-0 bg-gradient-radial from-primary/10 via-transparent to-transparent"
        animate={{ scale: [1, 1.2, 1], opacity: [0.3, 0.6, 0.3] }}
        transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
      />

      {/* Central spinner */}
      <div className="relative w-24 h-24 mb-12 z-10">
        <motion.div
          className="absolute inset-0 border-t-4 border-primary rounded-full"
          animate={{ rotate: 360 }}
          transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
        />
        <motion.div
          className="absolute inset-2 border-r-4 border-moderate rounded-full"
          animate={{ rotate: -360 }}
          transition={{ duration: 1.5, repeat: Infinity, ease: 'linear' }}
        />
        <Activity className="absolute inset-0 m-auto text-primary w-10 h-10" />
      </div>

      <h2 className="text-3xl font-bold text-white tracking-wide mb-3 z-10">
        Analyzing patient using AI agents
      </h2>

      {/* Agent stepper */}
      <div className="flex flex-col gap-4 mt-8 w-full max-w-md z-10">
        {AGENTS.map((agent, i) => {
          const Icon = agent.icon;
          const isActive = i === currentStep;
          const isComplete = i < currentStep;

          return (
            <motion.div
              key={agent.name}
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.15 }}
              className={`flex items-center gap-4 p-4 rounded-xl border transition-all ${
                isActive
                  ? 'bg-primary/10 border-primary/50 shadow-[0_0_20px_rgba(14,165,233,0.3)]'
                  : isComplete
                  ? 'bg-low/10 border-low/30'
                  : 'bg-white/5 border-white/10'
              }`}
            >
              <div
                className={`flex items-center justify-center w-10 h-10 rounded-full shrink-0 ${
                  isActive
                    ? 'bg-primary/20 border-2 border-primary'
                    : isComplete
                    ? 'bg-low/20 border-2 border-low'
                    : 'bg-white/10 border border-white/20'
                }`}
              >
                {isComplete ? (
                  <CheckCircle2 className="w-5 h-5 text-low" />
                ) : (
                  <Icon className={`w-5 h-5 ${isActive ? 'text-primary' : 'text-gray-500'}`} />
                )}
              </div>

              <div className="flex-1">
                <h4 className={`font-semibold text-sm ${isActive ? 'text-white' : isComplete ? 'text-gray-400' : 'text-gray-500'}`}>
                  {agent.name}
                </h4>
                {isActive && (
                  <motion.p
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="text-xs text-primary font-medium mt-0.5"
                  >
                    {agent.desc}
                  </motion.p>
                )}
              </div>

              {isActive && (
                <motion.div
                  className="w-2 h-2 rounded-full bg-primary"
                  animate={{ scale: [1, 1.5, 1], opacity: [1, 0.5, 1] }}
                  transition={{ duration: 1, repeat: Infinity }}
                />
              )}
            </motion.div>
          );
        })}
      </div>

      {/* Progress bar */}
      <div className="w-full max-w-md mt-8 z-10">
        <div className="h-2 bg-white/10 rounded-full overflow-hidden">
          <motion.div
            className="h-full bg-gradient-to-r from-primary to-blue-600"
            initial={{ width: '0%' }}
            animate={{ width: `${((currentStep + 1) / AGENTS.length) * 100}%` }}
            transition={{ duration: 0.5, ease: 'easeOut' }}
          />
        </div>
        <p className="text-center text-xs text-gray-500 mt-2 font-mono">
          Step {currentStep + 1} of {AGENTS.length}
        </p>
      </div>
    </div>
  );
}

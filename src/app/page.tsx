import React from from "react";

export default function Home() {
  return (
    <main className="min-h-screen power-room-bg text-slate-100 flex flex-col items-center justify-center p-6">
      <div className="max-w-4xl w-full mx-auto text-center space-y-8">
        <div className="cobalt-card p-8 md:p-12 rounded-2xl border border-blue-500/30 shadow-2xl space-y-6">
          <span className="px-4 py-1.5 rounded-full text-xs font-semibold bg-blue-500/20 text-sky-300 border border-blue-500/40 uppercase tracking-wider">
            Enterprise Talent Stack V2
          </span>
          <h1 className="text-5xl md:text-6xl font-extrabold tracking-tight text-white">
            Next-Gen Autonomous Hiring
          </h1>
          <p className="text-lg text-slate-300 max-w-2xl mx-auto leading-relaxed">
            Experience the power room. Deploy verified job slots, automated hunting, and precision assessments tailored for high-scale enterprise growth.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-4">
            <a href="/post-job" className="w-full sm:w-auto cobalt-btn px-8 py-4 rounded-xl font-bold text-center">
              Deploy Job Slot
            </a>
            <a href="/pricing" className="w-full sm:w-auto px-8 py-4 rounded-xl font-semibold bg-slate-800/80 hover:bg-slate-800 text-slate-200 border border-slate-700 transition duration-200 text-center">
              View Plans
            </a>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-left">
          <div className="cobalt-card p-6 rounded-xl border border-slate-800 space-y-3">
            <div className="w-10 h-10 rounded-lg bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-sky-400 font-bold">
              01
            </div>
            <h3 className="text-xl font-bold text-white">30-Day Slots</h3>
            <p className="text-sm text-slate-400">
              Eliminate free tier friction with mandated recurring active hiring slots and automated card-on-file billing.
            </p>
          </div>

          <div className="cobalt-card p-6 rounded-xl border border-slate-800 space-y-3">
            <div className="w-10 h-10 rounded-lg bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-sky-400 font-bold">
              02
            </div>
            <h3 className="text-xl font-bold text-white">Adaptive AI Hunt</h3>
            <p className="text-sm text-slate-400">
              Autonomous agents source passive candidates matching your exact knowledge and applied logic thresholds.
            </p>
          </div>

          <div className="cobalt-card p-6 rounded-xl border border-slate-800 space-y-3">
            <div className="w-10 h-10 rounded-lg bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-sky-400 font-bold">
              03
            </div>
            <h3 className="text-xl font-bold text-white">Verified Storefronts</h3>
            <p className="text-sm text-slate-400">
              Showcase your brand with 10x company hubs, embedded media storage, and editable interview toolkits.
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}

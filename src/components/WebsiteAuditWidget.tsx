import React, { useState } from 'react';
import { 
  Search, 
  Sparkles, 
  CheckCircle, 
  AlertTriangle, 
  Zap, 
  Smartphone, 
  ShieldCheck, 
  RefreshCw
} from 'lucide-react';
import confetti from 'canvas-confetti';

export const WebsiteAuditWidget: React.FC = () => {
  const [urlInput, setUrlInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [auditResult, setAuditResult] = useState<{
    url: string;
    overallScore: number;
    performance: number;
    accessibilityScore: number;
    bestPracticesScore: number;
    strategy: string;
    seoScore: number;
    findings: { text: string; status: 'good' | 'warning' | 'urgent' }[];
  } | null>(null);
  const [auditError, setAuditError] = useState('');
  const [reportStatus, setReportStatus] = useState('');
  const [reportError, setReportError] = useState('');
  const [isSubmittingReport, setIsSubmittingReport] = useState(false);

  const handleRunAudit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlInput.trim()) return;

    setIsAnalyzing(true);
    setAuditResult(null);
    setAuditError('');
    setReportStatus('');
    try {
      const response = await fetch('/api/audits', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: urlInput, strategy: 'mobile' }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'The audit could not be completed.');
      setAuditResult(result);
      confetti({ particleCount: 50, spread: 60, origin: { y: 0.8 } });
    } catch (error) {
      setAuditError(error instanceof Error ? error.message : 'Could not connect to the audit service.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailInput.trim()) return;
    setIsSubmittingReport(true);
    setReportError('');
    setReportStatus('');
    try {
      const response = await fetch('/api/audit-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: urlInput, email: emailInput }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not submit your request.');
      setReportStatus(`Request saved (${result.reference}). Our team will follow up.`);
      setEmailInput('');
    } catch (error) {
      setReportError(error instanceof Error ? error.message : 'Could not connect to the API.');
    } finally {
      setIsSubmittingReport(false);
    }
  };

  return (
    <section id="audit-tool" className="py-20 bg-slate-900/70 text-white relative">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        
        <div className="rounded-3xl border border-indigo-500/30 bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 p-7 sm:p-12 shadow-2xl relative overflow-hidden">
          {/* Background subtle glow */}
          <div className="absolute top-0 right-0 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />

          <div className="text-center max-w-2xl mx-auto mb-8">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-semibold mb-3">
              <Zap className="w-3.5 h-3.5 text-emerald-400" />
              <span>Live Lighthouse Analysis</span>
            </span>
            <h3 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight font-display">
              Is Your Current Website Costing You Customers?
            </h3>
            <p className="mt-3 text-slate-400 text-sm sm:text-base">
              Enter a public website address to run a live mobile Lighthouse check for performance, accessibility, best practices, and SEO.
            </p>
          </div>

          {/* Form */}
          <form onSubmit={handleRunAudit} className="max-w-2xl mx-auto">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="e.g. yourcompany.com or brandidea.com"
                  className="w-full pl-12 pr-4 py-3.5 rounded-xl bg-slate-900 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 text-sm"
                  required
                />
              </div>

              <button
                type="submit"
                disabled={isAnalyzing}
                className="px-6 py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-sm shadow-lg shadow-indigo-600/30 transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {isAnalyzing ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin text-white" />
                    <span>Analyzing Site...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 text-cyan-200" />
                    <span>Run Free Audit</span>
                  </>
                )}
              </button>
            </div>
          </form>
          {auditError && <p role="alert" className="max-w-2xl mx-auto mt-3 text-sm text-rose-300">{auditError}</p>}

          {/* Audit Results Container */}
          {auditResult && (
            <div className="mt-10 pt-8 border-t border-slate-800 animate-in fade-in duration-500">
              <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
                <div>
                  <span className="text-xs text-slate-400 uppercase tracking-wider font-semibold">Audit Report for</span>
                  <h4 className="text-lg font-bold text-white font-mono">{auditResult.url}</h4>
                </div>

                <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs font-semibold">
                  <span>Current Overall Health Score:</span>
                  <span className="font-bold text-base">{auditResult.overallScore}/100</span>
                </div>
              </div>

              {/* Metric meters */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-8">
                <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800 text-center">
                  <Smartphone className="w-4 h-4 text-indigo-400 mx-auto mb-1" />
                  <div className="text-xl font-bold text-amber-400 font-mono">{auditResult.accessibilityScore}%</div>
                  <div className="text-[11px] text-slate-400">Accessibility</div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800 text-center">
                  <Zap className="w-4 h-4 text-rose-400 mx-auto mb-1" />
                  <div className="text-xl font-bold text-rose-400 font-mono">{auditResult.performance}%</div>
                  <div className="text-[11px] text-slate-400">Performance</div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800 text-center">
                  <ShieldCheck className="w-4 h-4 text-emerald-400 mx-auto mb-1" />
                  <div className="text-xl font-bold text-emerald-400 font-mono">{auditResult.seoScore}%</div>
                  <div className="text-[11px] text-slate-400">SEO Schema</div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800 text-center">
                  <Sparkles className="w-4 h-4 text-cyan-400 mx-auto mb-1" />
                  <div className="text-xl font-bold text-cyan-400 font-mono">{auditResult.bestPracticesScore}%</div>
                  <div className="text-[11px] text-slate-400">Best Practices</div>
                </div>
              </div>

              {/* Key Diagnostic Observations */}
              <div className="space-y-2.5 mb-8">
                {auditResult.findings.length === 0 && <p className="text-sm text-emerald-300">No failed Lighthouse checks were reported for this run.</p>}
                {auditResult.findings.map((item, idx) => (
                  <div 
                    key={idx}
                    className="p-3 rounded-xl bg-slate-900/60 border border-slate-800/80 flex items-start gap-3 text-xs sm:text-sm"
                  >
                    {item.status === 'good' ? (
                      <CheckCircle className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
                    ) : (
                      <AlertTriangle className={`w-4 h-4 mt-0.5 shrink-0 ${item.status === 'urgent' ? 'text-rose-400' : 'text-amber-400'}`} />
                    )}
                    <span className="text-slate-300">{item.text}</span>
                  </div>
                ))}
              </div>

              {/* Free Video Walkthrough CTA */}
              <div className="p-5 rounded-2xl bg-indigo-950/40 border border-indigo-500/30 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div>
                  <h5 className="font-bold text-white text-sm">Want our senior developers to fix this?</h5>
                  <p className="text-xs text-slate-300 mt-0.5">
                    Request a follow-up about this Lighthouse report.
                  </p>
                </div>

                <form onSubmit={handleSubmitReport} className="flex gap-2 w-full sm:w-auto">
                  <input
                    type="email"
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="Enter your work email"
                    className="px-3.5 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400 w-full sm:w-56"
                    required
                  />
                  <button
                    type="submit"
                    disabled={isSubmittingReport}
                    className="px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs whitespace-nowrap transition cursor-pointer"
                  >
                    {isSubmittingReport ? 'Sending…' : 'Request Follow-up'}
                  </button>
                </form>
                {reportError && <p role="alert" className="text-xs text-rose-300 mt-2">{reportError}</p>}
                {reportStatus && <p role="status" className="text-xs text-emerald-300 mt-2">{reportStatus}</p>}
              </div>

            </div>
          )}

        </div>

      </div>
    </section>
  );
};

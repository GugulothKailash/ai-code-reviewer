import React from 'react';
import { ShieldAlert, AlertTriangle, Info, Network, BookOpen, Layers, BarChart2 } from 'lucide-react';
import MermaidDiagram from './MermaidDiagram';

export default function Dashboard({ reviewData, onFileSelect }) {
  if (!reviewData) {
    return (
      <div className="flex flex-col items-center justify-center text-center h-[500px] p-6 glass-panel rounded-xl border border-slate-800/80">
        <Layers className="w-12 h-12 text-slate-600 mb-3 animate-pulse-slow" />
        <h3 className="text-lg font-semibold text-slate-300">No Scanned Reviews Yet</h3>
        <p className="text-sm text-slate-500 max-w-sm mt-1">
          Click the "Run Review Scan" button in the header to crawl local workspaces, parse AST parameters, and retrieve AI diagnostics.
        </p>
      </div>
    );
  }

  const { issues = [], mermaid_code = '', created_at = '' } = reviewData;

  // Compute issue counts
  const criticalCount = issues.filter(i => i.severity === 'CRITICAL').length;
  const warningCount = issues.filter(i => i.severity === 'WARNING').length;
  const infoCount = issues.filter(i => i.severity === 'INFO').length;

  // Compute categories
  const securityCount = issues.filter(i => i.issue_category === 'SECURITY').length;
  const performanceCount = issues.filter(i => i.issue_category === 'PERFORMANCE').length;
  const styleCount = issues.filter(i => i.issue_category === 'CODE_STYLE').length;

  const totalIssues = issues.length;

  // Find unique file paths affected
  const uniqueFiles = [...new Set(issues.map(i => i.file_path))];

  return (
    <div className="flex flex-col gap-6 overflow-y-auto max-h-[85vh] pr-2">
      {/* Overview Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Critical Card */}
        <div className="p-4 rounded-xl border border-red-500/30 bg-red-500/5 glass-panel flex items-center justify-between shadow-lg shadow-red-500/5">
          <div className="flex flex-col gap-1">
            <span className="text-xs text-slate-400 font-medium uppercase tracking-wider">Critical Alerts</span>
            <span className="text-2xl font-bold text-red-400 glow-text-red">{criticalCount}</span>
          </div>
          <div className="p-2.5 bg-red-500/10 border border-red-500/20 rounded-lg">
            <ShieldAlert className="w-6 h-6 text-red-400" />
          </div>
        </div>

        {/* Warnings Card */}
        <div className="p-4 rounded-xl border border-warningYellow/30 bg-warningYellow/5 glass-panel flex items-center justify-between shadow-lg shadow-warningYellow/5">
          <div className="flex flex-col gap-1">
            <span className="text-xs text-slate-400 font-medium uppercase tracking-wider">Warnings</span>
            <span className="text-2xl font-bold text-warningYellow glow-text-warning">{warningCount}</span>
          </div>
          <div className="p-2.5 bg-warningYellow/10 border border-warningYellow/20 rounded-lg">
            <AlertTriangle className="w-6 h-6 text-warningYellow" />
          </div>
        </div>

        {/* Info Card */}
        <div className="p-4 rounded-xl border border-primaryBlue/30 bg-primaryBlue/5 glass-panel flex items-center justify-between shadow-lg shadow-primaryBlue/5">
          <div className="flex flex-col gap-1">
            <span className="text-xs text-slate-400 font-medium uppercase tracking-wider">Style & Info</span>
            <span className="text-2xl font-bold text-primaryBlue glow-text-blue">{infoCount}</span>
          </div>
          <div className="p-2.5 bg-primaryBlue/10 border border-primaryBlue/20 rounded-lg">
            <Info className="w-6 h-6 text-primaryBlue" />
          </div>
        </div>
      </div>

      {/* Main Grid Content */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Architecture Diagram Column */}
        <div className="flex flex-col gap-4">
          <MermaidDiagram code={mermaid_code} />
        </div>

        {/* Stats and Issue feed column */}
        <div className="flex flex-col gap-6">
          {/* Category Breakdown Progress */}
          <div className="glass-panel border border-slate-800 p-5 rounded-xl flex flex-col gap-4">
            <h4 className="text-sm font-semibold text-slate-200 flex items-center gap-2">
              <BarChart2 className="w-4 h-4 text-primaryBlue" />
              Issue Categories Breakdown
            </h4>
            
            <div className="flex flex-col gap-3">
              {/* Security */}
              <div className="flex flex-col gap-1">
                <div className="flex justify-between text-xs font-semibold">
                  <span className="text-red-400">Security Vulnerabilities</span>
                  <span className="text-slate-300">{securityCount} ({totalIssues > 0 ? Math.round((securityCount / totalIssues) * 100) : 0}%)</span>
                </div>
                <div className="h-1.5 w-full bg-slate-900 rounded-full overflow-hidden">
                  <div 
                    className="h-full bg-red-500 rounded-full" 
                    style={{ width: `${totalIssues > 0 ? (securityCount / totalIssues) * 100 : 0}%` }}
                  ></div>
                </div>
              </div>

              {/* Performance */}
              <div className="flex flex-col gap-1">
                <div className="flex justify-between text-xs font-semibold">
                  <span className="text-warningYellow">Performance Hotspots</span>
                  <span className="text-slate-300">{performanceCount} ({totalIssues > 0 ? Math.round((performanceCount / totalIssues) * 100) : 0}%)</span>
                </div>
                <div className="h-1.5 w-full bg-slate-900 rounded-full overflow-hidden">
                  <div 
                    className="h-full bg-warningYellow rounded-full" 
                    style={{ width: `${totalIssues > 0 ? (performanceCount / totalIssues) * 100 : 0}%` }}
                  ></div>
                </div>
              </div>

              {/* Code Style */}
              <div className="flex flex-col gap-1">
                <div className="flex justify-between text-xs font-semibold">
                  <span className="text-primaryBlue">Code Style & Linters</span>
                  <span className="text-slate-300">{styleCount} ({totalIssues > 0 ? Math.round((styleCount / totalIssues) * 100) : 0}%)</span>
                </div>
                <div className="h-1.5 w-full bg-slate-900 rounded-full overflow-hidden">
                  <div 
                    className="h-full bg-primaryBlue rounded-full" 
                    style={{ width: `${totalIssues > 0 ? (styleCount / totalIssues) * 100 : 0}%` }}
                  ></div>
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-800/80 grid grid-cols-2 gap-2 text-center text-xs text-slate-400">
              <div className="flex flex-col py-1 bg-slate-950/40 rounded border border-slate-900">
                <span className="text-slate-500">Affected Files</span>
                <span className="text-sm font-bold text-slate-300 mt-0.5">{uniqueFiles.length}</span>
              </div>
              <div className="flex flex-col py-1 bg-slate-950/40 rounded border border-slate-900">
                <span className="text-slate-500">Scan Complete</span>
                <span className="text-sm font-bold text-slate-300 mt-0.5">
                  {created_at ? new Date(created_at).toLocaleTimeString() : 'N/A'}
                </span>
              </div>
            </div>
          </div>

          {/* Scanned issues feed list */}
          <div className="glass-panel border border-slate-800 p-5 rounded-xl flex-1 flex flex-col gap-3 min-h-[300px]">
            <h4 className="text-sm font-semibold text-slate-200 flex items-center gap-2 border-b border-slate-800 pb-2.5">
              <BookOpen className="w-4 h-4 text-primaryBlue" />
              Diagnostics Feed
            </h4>
            
            <div className="overflow-y-auto max-h-72 flex-1 flex flex-col gap-2 pr-1">
              {issues && issues.length > 0 ? (
                issues.map((issue, idx) => {
                  let badgeColor = '';
                  let borderColor = '';
                  if (issue.severity === 'CRITICAL') {
                    badgeColor = 'text-red-400 bg-red-500/10 border-red-500/20';
                    borderColor = 'hover:border-red-500/30';
                  } else if (issue.severity === 'WARNING') {
                    badgeColor = 'text-warningYellow bg-warningYellow/10 border-warningYellow/20';
                    borderColor = 'hover:border-warningYellow/30';
                  } else {
                    badgeColor = 'text-primaryBlue bg-primaryBlue/10 border-primaryBlue/20';
                    borderColor = 'hover:border-primaryBlue/30';
                  }

                  return (
                    <button
                      key={idx}
                      onClick={() => onFileSelect(issue.file_path)}
                      className={`flex flex-col gap-1 p-2.5 rounded-lg bg-slate-950/50 border border-slate-900 text-left transition-all duration-150 ${borderColor}`}
                    >
                      <div className="flex items-center justify-between gap-2 w-full">
                        <span className="text-xs font-semibold text-slate-300 truncate max-w-[200px]">
                          {issue.file_path.split('/').pop()}
                          {issue.line_number && <span className="text-slate-500 font-mono text-[10px] ml-1">L{issue.line_number}</span>}
                        </span>
                        <div className="flex items-center gap-1.5 flex-shrink-0">
                          <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded border uppercase tracking-wider ${badgeColor}`}>
                            {issue.severity}
                          </span>
                        </div>
                      </div>
                      <p className="text-[11px] text-slate-400 line-clamp-1">
                        {issue.issue_description}
                      </p>
                    </button>
                  );
                })
              ) : (
                <div className="flex items-center justify-center h-full text-slate-500 text-xs">
                  No issues found in this review workspace.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

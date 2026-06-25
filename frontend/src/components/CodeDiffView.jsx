import React, { useState } from 'react';
import { AlertTriangle, ShieldAlert, Info, Check, Copy, ChevronDown, ChevronUp, FileCode } from 'lucide-react';

export default function CodeDiffView({ filePath, content, issues }) {
  const [copiedIndex, setCopiedIndex] = useState(null);
  const [expandedIssues, setExpandedIssues] = useState({});
  const [filterSeverity, setFilterSeverity] = useState('ALL');

  if (!content) {
    return (
      <div className="flex flex-col items-center justify-center h-64 bg-slate-900/10 border border-slate-800 rounded-xl">
        <span className="text-slate-500 text-sm">Select a file from the tree to view reviews</span>
      </div>
    );
  }

  // Filter issues for this specific file
  const fileIssues = issues.filter(
    (issue) => issue.file_path.replace(/\\/g, '/') === filePath.replace(/\\/g, '/')
  );

  // Filtered list based on selector
  const activeIssues = fileIssues.filter(
    (issue) => filterSeverity === 'ALL' || issue.severity === filterSeverity
  );

  // Map issues to line numbers (1-indexed)
  const issuesByLine = {};
  activeIssues.forEach((issue) => {
    const line = issue.line_number || 1;
    if (!issuesByLine[line]) {
      issuesByLine[line] = [];
    }
    issuesByLine[line].push(issue);
  });

  const lines = content.split('\n');

  const toggleIssueExpand = (issueId) => {
    setExpandedIssues((prev) => ({
      ...prev,
      [issueId]: !prev[issueId],
    }));
  };

  const handleCopy = (text, index) => {
    navigator.clipboard.writeText(text);
    setCopiedIndex(index);
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  const getSeverityStyles = (severity) => {
    switch (severity) {
      case 'CRITICAL':
        return {
          bg: 'bg-red-500/10 border-red-500/30',
          text: 'text-red-400',
          lineHighlight: 'diff-line-issue-critical',
          badge: 'bg-red-500/20 text-red-400 border-red-500/30',
          icon: <ShieldAlert className="w-4 h-4 text-red-400" />
        };
      case 'WARNING':
        return {
          bg: 'bg-warningYellow/10 border-warningYellow/30',
          text: 'text-warningYellow',
          lineHighlight: 'diff-line-issue-warning',
          badge: 'bg-warningYellow/20 text-warningYellow border-warningYellow/30',
          icon: <AlertTriangle className="w-4 h-4 text-warningYellow" />
        };
      case 'INFO':
      default:
        return {
          bg: 'bg-primaryBlue/10 border-primaryBlue/30',
          text: 'text-primaryBlue',
          lineHighlight: 'diff-line-issue-info',
          badge: 'bg-primaryBlue/20 text-primaryBlue border-primaryBlue/30',
          icon: <Info className="w-4 h-4 text-primaryBlue" />
        };
    }
  };

  return (
    <div className="flex flex-col h-full bg-slate-950/20 border border-slate-800 rounded-xl overflow-hidden glass-panel">
      {/* Header bar controls */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-4 border-b border-slate-800 bg-slate-900/40">
        <div className="flex items-center gap-2">
          <FileCode className="w-5 h-5 text-primaryBlue" />
          <div>
            <h3 className="text-sm font-semibold text-slate-200">{filePath.split('/').pop()}</h3>
            <span className="text-xs text-slate-500">{filePath}</span>
          </div>
        </div>

        {/* Severity Filter Dropdown */}
        <div className="flex items-center gap-3">
          <span className="text-xs text-slate-400 font-medium">Filter Severity:</span>
          <select
            value={filterSeverity}
            onChange={(e) => setFilterSeverity(e.target.value)}
            className="bg-slate-900 border border-slate-800 rounded-lg text-xs px-2.5 py-1 text-slate-300 focus:outline-none focus:border-primaryBlue/50"
          >
            <option value="ALL">All issues ({fileIssues.length})</option>
            <option value="CRITICAL">Critical ({fileIssues.filter((i) => i.severity === 'CRITICAL').length})</option>
            <option value="WARNING">Warnings ({fileIssues.filter((i) => i.severity === 'WARNING').length})</option>
            <option value="INFO">Info ({fileIssues.filter((i) => i.severity === 'INFO').length})</option>
          </select>
        </div>
      </div>

      {/* Code diff comparative dual panel scrollable */}
      <div className="flex-1 flex overflow-hidden min-h-0 bg-[#060911]">
        {/* Left Side: Original Code only */}
        <div className="w-1/2 overflow-y-auto border-r border-slate-900/80 pr-2">
          <div className="px-4 py-2 border-b border-slate-900 bg-slate-950/40 sticky top-0 z-10">
            <span className="text-xs text-slate-500 uppercase tracking-wider font-semibold">Original Source</span>
          </div>
          <table className="w-full text-xs font-mono select-text border-collapse">
            <tbody>
              {lines.map((line, idx) => (
                <tr key={`orig-${idx}`} className="hover:bg-slate-900/30">
                  <td className="w-12 text-right pr-3 select-none text-slate-600 border-r border-slate-900 py-0.5 sticky left-0 bg-[#060911]">
                    {idx + 1}
                  </td>
                  <td className="pl-4 py-0.5 whitespace-pre text-slate-400 max-w-0 overflow-x-auto">
                    {line || ' '}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Right Side: AI Review & Overlays */}
        <div className="w-1/2 overflow-y-auto pl-2 flex flex-col">
          <div className="px-4 py-2 border-b border-slate-900 bg-slate-950/40 sticky top-0 z-10 flex justify-between">
            <span className="text-xs text-slate-500 uppercase tracking-wider font-semibold">AI Recommendations</span>
            <span className="text-[10px] text-primaryBlue font-semibold bg-primaryBlue/10 px-1.5 py-0.5 rounded">Annotated</span>
          </div>
          <div className="flex-1">
            <table className="w-full text-xs font-mono select-text border-collapse">
              <tbody>
                {lines.map((line, idx) => {
                  const lineNum = idx + 1;
                  const lineIssues = issuesByLine[lineNum];
                  const hasIssues = lineIssues && lineIssues.length > 0;
                  
                  // Use severity styles of the highest issue on this line
                  let highlightClass = '';
                  if (hasIssues) {
                    const topSeverity = lineIssues.some((i) => i.severity === 'CRITICAL')
                      ? 'CRITICAL'
                      : lineIssues.some((i) => i.severity === 'WARNING')
                      ? 'WARNING'
                      : 'INFO';
                    highlightClass = getSeverityStyles(topSeverity).lineHighlight;
                  }

                  return (
                    <React.Fragment key={`rev-frag-${idx}`}>
                      <tr className={`${highlightClass} hover:bg-slate-900/30`}>
                        <td className="w-12 text-right pr-3 select-none text-slate-600 border-r border-slate-900 py-0.5 sticky left-0 bg-[#060911]">
                          {lineNum}
                        </td>
                        <td className="pl-4 py-0.5 whitespace-pre text-slate-300 max-w-0 overflow-x-auto">
                          {line || ' '}
                        </td>
                      </tr>
                      {hasIssues && (
                        <tr>
                          <td></td>
                          <td className="pl-4 py-2 pr-4 bg-slate-950/40 select-none">
                            <div className="flex flex-col gap-2 my-1">
                              {lineIssues.map((issue, issueIdx) => {
                                const issueId = `${lineNum}-${issueIdx}`;
                                const isExpanded = expandedIssues[issueId] ?? true;
                                const styles = getSeverityStyles(issue.severity);

                                return (
                                  <div
                                    key={issueId}
                                    className={`rounded-lg border glass-panel p-3 text-sm font-sans flex flex-col gap-2 transition-all duration-200 ${styles.bg}`}
                                  >
                                    <div className="flex items-center justify-between">
                                      <div className="flex items-center gap-2">
                                        {styles.icon}
                                        <span className={`text-xs font-semibold px-2 py-0.5 rounded-full border ${styles.badge}`}>
                                          {issue.severity}
                                        </span>
                                        <span className="text-xs text-slate-400 font-semibold bg-slate-800 px-2 py-0.5 rounded border border-slate-700">
                                          {issue.issue_category}
                                        </span>
                                      </div>
                                      <button
                                        onClick={() => toggleIssueExpand(issueId)}
                                        className="text-slate-500 hover:text-slate-300 transition-colors"
                                      >
                                        {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                                      </button>
                                    </div>
                                    
                                    {isExpanded && (
                                      <div className="flex flex-col gap-2.5 mt-1">
                                        <p className="text-slate-300 leading-relaxed text-xs">
                                          {issue.issue_description}
                                        </p>
                                        
                                        {issue.suggested_fix && (
                                          <div className="flex flex-col rounded-md border border-slate-800/80 bg-slate-950 overflow-hidden font-mono mt-1">
                                            <div className="flex items-center justify-between px-3 py-1.5 border-b border-slate-800 bg-slate-900/50 text-[10px] text-slate-500">
                                              <span>SUGGESTED CORRECTION</span>
                                              <button
                                                onClick={() => handleCopy(issue.suggested_fix, issueId)}
                                                className="flex items-center gap-1 hover:text-slate-300 transition-colors"
                                              >
                                                {copiedIndex === issueId ? (
                                                  <>
                                                    <Check className="w-3.5 h-3.5 text-successGreen" />
                                                    <span className="text-successGreen">Copied</span>
                                                  </>
                                                ) : (
                                                  <>
                                                    <Copy className="w-3.5 h-3.5" />
                                                    <span>Copy</span>
                                                  </>
                                                )}
                                              </button>
                                            </div>
                                            <pre className="p-3 overflow-x-auto text-[11px] text-successGreen bg-slate-950 max-h-48 leading-relaxed whitespace-pre">
                                              {issue.suggested_fix}
                                            </pre>
                                          </div>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

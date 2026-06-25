import React, { useState, useEffect, useRef } from 'react';
import { Layers, Plus, RotateCw, Play, CheckCircle, AlertTriangle, X, Terminal, Loader2 } from 'lucide-react';
import FileTree from './components/FileTree';
import CodeDiffView from './components/CodeDiffView';
import Dashboard from './components/Dashboard';
import confetti from 'canvas-confetti';

export default function App() {
  const [workspaces, setWorkspaces] = useState([]);
  const [activeWorkspace, setActiveWorkspace] = useState(null);
  const [treeData, setTreeData] = useState([]);
  const [selectedFilePath, setSelectedFilePath] = useState(null);
  const [selectedFileContent, setSelectedFileContent] = useState('');
  const [recentReviews, setRecentReviews] = useState([]);
  const [activeReview, setActiveReview] = useState(null);
  
  // Scans/SSE state
  const [isScanning, setIsScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState({ status: '', message: '', percent: 0 });
  const eventSourceRef = useRef(null);

  // Modals state
  const [showModal, setShowModal] = useState(false);
  const [wsName, setWsName] = useState('');
  const [wsPath, setWsPath] = useState('');
  const [modalError, setModalError] = useState('');

  // Fetch all workspaces on mount
  useEffect(() => {
    fetchWorkspaces();
  }, []);

  // Fetch workspaces list
  const fetchWorkspaces = async () => {
    try {
      const res = await fetch('/api/workspaces');
      if (res.ok) {
        const data = await res.json();
        setWorkspaces(data);
        // Default to first workspace if available
        if (data.length > 0 && !activeWorkspace) {
          handleSelectWorkspace(data[0]);
        }
      }
    } catch (err) {
      console.error("Error fetching workspaces:", err);
    }
  };

  // Select a workspace and load its tree + review history
  const handleSelectWorkspace = async (ws) => {
    setActiveWorkspace(ws);
    setSelectedFilePath(null);
    setSelectedFileContent('');
    setActiveReview(null);
    setRecentReviews([]);

    try {
      // 1. Fetch file tree
      const treeRes = await fetch(`/api/workspaces/${ws.id}/files`);
      if (treeRes.ok) {
        const tree = await treeRes.json();
        setTreeData(tree);
      }

      // 2. Fetch review history
      const reviewsRes = await fetch(`/api/reviews/workspace/${ws.id}`);
      if (reviewsRes.ok) {
        const reviews = await reviewsRes.json();
        setRecentReviews(reviews);
        // Set latest completed review as active review
        const latestCompleted = reviews.find(r => r.status === 'COMPLETED');
        if (latestCompleted) {
          fetchReviewDetails(latestCompleted.id);
        }
      }
    } catch (err) {
      console.error("Error loading workspace data:", err);
    }
  };

  // Fetch specific completed review
  const fetchReviewDetails = async (reviewId) => {
    try {
      const res = await fetch(`/api/reviews/${reviewId}`);
      if (res.ok) {
        const review = await res.json();
        setActiveReview(review);
      }
    } catch (err) {
      console.error("Error loading review detail:", err);
    }
  };

  // Fetch individual file content
  const handleFileSelect = async (filePath) => {
    if (!activeWorkspace) return;
    setSelectedFilePath(filePath);
    try {
      const res = await fetch(`/api/workspaces/${activeWorkspace.id}/file-content?file_path=${encodeURIComponent(filePath)}`);
      if (res.ok) {
        const data = await res.json();
        setSelectedFileContent(data.content);
      } else {
        setSelectedFileContent('[Error reading file content]');
      }
    } catch (err) {
      console.error("Error loading file content:", err);
      setSelectedFileContent('[Error loading file content]');
    }
  };

  // Create workspace submission
  const handleCreateWorkspace = async (e) => {
    e.preventDefault();
    setModalError('');
    if (!wsName || !wsPath || !wsName.trim() || !wsPath.trim()) {
      setModalError('Workspace Name and Folder Path are required.');
      return;
    }

    try {
      const res = await fetch('/api/workspaces', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: wsName, path: wsPath })
      });
      if (res.ok) {
        const ws = await res.json();
        await fetchWorkspaces();
        handleSelectWorkspace(ws);
        setShowModal(false);
        setWsName('');
        setWsPath('');
      } else {
        const errData = await res.json();
        setModalError(errData.detail || 'Failed to create workspace.');
      }
    } catch (err) {
      setModalError('Connection to server failed.');
    }
  };

  // Launch review scan (Start SSE)
  const handleRunReview = async () => {
    if (!activeWorkspace || isScanning) return;
    
    setIsScanning(true);
    setScanProgress({ status: 'initializing', message: 'Requesting scan session...', percent: 0 });

    try {
      // 1. Create a review record
      const reviewRecordRes = await fetch(`/api/reviews/${activeWorkspace.id}`, { method: 'POST' });
      if (!reviewRecordRes.ok) {
        setIsScanning(false);
        alert("Failed to initialize review record on server.");
        return;
      }
      const newReview = await reviewRecordRes.json();

      // 2. Open SSE Source to stream the actual scan run
      const eventSource = new EventSource(`/api/reviews/${newReview.id}/stream`);
      eventSourceRef.current = eventSource;

      eventSource.addEventListener('progress', (e) => {
        const progress = JSON.parse(e.data);
        setScanProgress(progress);
      });

      eventSource.addEventListener('result', async (e) => {
        const result = JSON.parse(e.data);
        eventSource.close();
        setIsScanning(false);
        
        // Load details of completed scan
        await fetchReviewDetails(result.review_id);
        
        // Refresh history
        if (activeWorkspace) {
          const historyRes = await fetch(`/api/reviews/workspace/${activeWorkspace.id}`);
          if (historyRes.ok) {
            const history = await historyRes.json();
            setRecentReviews(history);
          }
        }

        // Celebrate with confetti micro-animation!
        confetti({
          particleCount: 80,
          spread: 60,
          origin: { y: 0.8 },
          colors: ['#3b82f6', '#10b981', '#8b5cf6']
        });
      });

      eventSource.addEventListener('error', (e) => {
        console.error("SSE stream error:", e);
        let errorMsg = "Scan stream disconnected unexpectedly.";
        if (e.data) {
          try {
            const data = JSON.parse(e.data);
            errorMsg = data.message || errorMsg;
          } catch(err) {}
        }
        setScanProgress(p => ({ ...p, status: 'error', message: errorMsg }));
        eventSource.close();
        setIsScanning(false);
      });

    } catch (err) {
      console.error("Failed to execute review scan:", err);
      setIsScanning(false);
    }
  };

  return (
    <div className="flex flex-col min-h-screen text-slate-200">
      
      {/* Top Navigation Panel Header */}
      <header className="flex items-center justify-between px-6 py-4 bg-slate-900/60 border-b border-slate-800/80 sticky top-0 z-40 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-primaryBlue/10 border border-primaryBlue/20 rounded-xl text-primaryBlue shadow-md shadow-primaryBlue/5">
            <Layers className="w-5 h-5 animate-pulse-slow" />
          </div>
          <div>
            <h1 className="text-md font-bold bg-gradient-to-r from-slate-100 to-slate-400 bg-clip-text text-transparent">
              AI Code Review & Architecture Portal
            </h1>
            <span className="text-[10px] text-slate-500 font-mono">AST-POWERED LINTER V1.0</span>
          </div>
        </div>

        {/* Action controls */}
        <div className="flex items-center gap-4">
          
          {/* Workspace selector dropdown */}
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 font-medium hidden sm:inline">Workspace:</span>
            <select
              value={activeWorkspace?.id || ''}
              onChange={(e) => {
                const target = workspaces.find(w => w.id === parseInt(e.target.value));
                if (target) handleSelectWorkspace(target);
              }}
              className="bg-slate-950 border border-slate-800 rounded-lg text-xs px-3 py-1.5 focus:outline-none focus:border-primaryBlue/50 text-slate-200"
            >
              {workspaces.map(ws => (
                <option key={ws.id} value={ws.id}>{ws.name}</option>
              ))}
              {workspaces.length === 0 && <option>No Workspaces</option>}
            </select>
          </div>

          {/* Add workspace button */}
          <button
            onClick={() => setShowModal(true)}
            className="flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700/80 text-xs font-semibold px-3 py-1.5 rounded-lg border border-slate-700/50 transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Register</span>
          </button>

          {/* Review run button */}
          <button
            onClick={handleRunReview}
            disabled={!activeWorkspace || isScanning}
            className="flex items-center gap-2 bg-primaryBlue hover:bg-primaryBlue/90 disabled:bg-slate-800 disabled:text-slate-600 disabled:border-slate-800/80 text-slate-950 text-xs font-bold px-4 py-1.5 rounded-lg border border-primaryBlue/20 shadow-lg shadow-primaryBlue/5 transition-all"
          >
            {isScanning ? (
              <Loader2 className="w-4 h-4 text-slate-600 animate-spin" />
            ) : (
              <Play className="w-4 h-4 fill-slate-950" />
            )}
            <span>{isScanning ? 'Scanning...' : 'Run Review Scan'}</span>
          </button>
        </div>
      </header>

      {/* SSE streaming indicator banner */}
      {isScanning && (
        <div className="bg-slate-900 border-b border-primaryBlue/20 px-6 py-2.5 flex items-center justify-between text-xs transition-all duration-300">
          <div className="flex items-center gap-3">
            <Loader2 className="w-4 h-4 text-primaryBlue animate-spin" />
            <span className="text-slate-400 font-medium">
              <span className="font-semibold text-primaryBlue text-uppercase tracking-wider mr-1">
                [{scanProgress.status.toUpperCase()}]
              </span> 
              {scanProgress.message}
            </span>
          </div>
          <div className="flex items-center gap-3 w-48">
            <div className="w-full bg-slate-950 h-2 rounded-full overflow-hidden border border-slate-800">
              <div 
                className="bg-primaryBlue h-full rounded-full transition-all duration-300"
                style={{ width: `${scanProgress.percent}%` }}
              ></div>
            </div>
            <span className="font-mono text-slate-400 w-8 text-right">{scanProgress.percent}%</span>
          </div>
        </div>
      )}

      {/* Error SSE Banner */}
      {scanProgress.status === 'error' && (
        <div className="bg-red-500/10 border-b border-red-500/20 px-6 py-2.5 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2 text-red-400">
            <AlertTriangle className="w-4 h-4" />
            <span>Scan error: {scanProgress.message}</span>
          </div>
          <button 
            onClick={() => setScanProgress({ status: '', message: '', percent: 0 })}
            className="text-slate-500 hover:text-slate-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Application Layout Columns */}
      <main className="flex-1 grid grid-cols-12 gap-6 p-6 min-h-0">
        
        {/* Left Hand: Collapsible File Tree (3 Columns) */}
        <section className="col-span-12 lg:col-span-3 h-[85vh]">
          <FileTree 
            treeData={treeData} 
            onFileSelect={handleFileSelect} 
            selectedFilePath={selectedFilePath} 
          />
        </section>

        {/* Right Hand: Analytical workspace area (9 Columns) */}
        <section className="col-span-12 lg:col-span-9 h-[85vh]">
          {selectedFilePath ? (
            <CodeDiffView
              filePath={selectedFilePath}
              content={selectedFileContent}
              issues={activeReview?.issues || []}
            />
          ) : (
            <Dashboard 
              reviewData={activeReview} 
              onFileSelect={handleFileSelect}
            />
          )}
        </section>
      </main>

      {/* Modal Dialog for Registering Workspaces */}
      {showModal && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl glass-panel">
            <div className="flex items-center justify-between p-4 border-b border-slate-800 bg-slate-950/40">
              <h3 className="font-bold text-slate-200 text-sm flex items-center gap-2">
                <Terminal className="w-4 h-4 text-primaryBlue" />
                Register Local Workspace Folder
              </h3>
              <button 
                onClick={() => { setShowModal(false); setModalError(''); }}
                className="text-slate-500 hover:text-slate-300 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <form onSubmit={handleCreateWorkspace} className="p-5 flex flex-col gap-4 text-xs">
              {modalError && (
                <div className="bg-red-500/10 border border-red-500/20 p-3 rounded-lg text-red-400 font-medium">
                  {modalError}
                </div>
              )}

              <div className="flex flex-col gap-1.5">
                <label className="text-slate-400 font-semibold uppercase tracking-wider">Workspace Name</label>
                <input
                  type="text"
                  placeholder="e.g. My FastAPI Backend"
                  value={wsName}
                  onChange={(e) => setWsName(e.target.value)}
                  className="bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-slate-200 focus:outline-none focus:border-primaryBlue/50"
                  required
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-slate-400 font-semibold uppercase tracking-wider">Absolute Disk Folder Path</label>
                <input
                  type="text"
                  placeholder="e.g. C:\Projects\my-app"
                  value={wsPath}
                  onChange={(e) => setWsPath(e.target.value)}
                  className="bg-slate-950 border border-slate-800 rounded-lg p-2.5 text-slate-200 focus:outline-none focus:border-primaryBlue/50"
                  required
                />
                <span className="text-[10px] text-slate-500 font-medium">
                  Provide the full absolute path of the local folder you want this app to review on your host machine.
                </span>
              </div>

              <div className="flex gap-3 justify-end pt-3 border-t border-slate-800 mt-2">
                <button
                  type="button"
                  onClick={() => { setShowModal(false); setModalError(''); }}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700/80 rounded-lg text-slate-300 font-semibold border border-slate-700/30 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-primaryBlue hover:bg-primaryBlue/90 text-slate-950 font-bold rounded-lg transition-colors"
                >
                  Register Workspace
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}

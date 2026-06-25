import React, { useEffect, useRef, useState } from 'react';
import mermaid from 'mermaid';
import { AlertCircle, RefreshCw } from 'lucide-react';

// Setup default theme config for Mermaid
mermaid.initialize({
  startOnLoad: false,
  theme: 'dark',
  securityLevel: 'loose',
  themeVariables: {
    background: '#0B0F19',
    primaryColor: '#1e293b',
    primaryTextColor: '#f8fafc',
    primaryBorderColor: '#3b82f6',
    lineColor: '#475569',
    secondaryColor: '#0f172a',
    tertiaryColor: '#1e293b'
  },
  flowchart: {
    htmlLabels: true,
    useMaxWidth: true,
    curve: 'basis'
  }
});

export default function MermaidDiagram({ code }) {
  const containerRef = useRef(null);
  const [svgContent, setSvgContent] = useState('');
  const [error, setError] = useState(null);
  const [rendering, setRendering] = useState(false);

  useEffect(() => {
    if (!code) {
      setSvgContent('');
      return;
    }

    let isMounted = true;
    const elementId = `mermaid-render-${Math.floor(Math.random() * 1000000)}`;
    setRendering(true);
    setError(null);

    const parseAndRender = async () => {
      try {
        // Render the SVG using mermaid api
        const { svg } = await mermaid.render(elementId, code);
        if (isMounted) {
          setSvgContent(svg);
          setRendering(false);
        }
      } catch (err) {
        console.error("Mermaid error:", err);
        if (isMounted) {
          setError("Failed to compile workspace dependencies diagram. Ensure valid Mermaid syntax.");
          setRendering(false);
        }
        // Clean up the DOM element injected by Mermaid in case of error
        const badElement = document.getElementById(elementId);
        if (badElement) badElement.remove();
      }
    };

    parseAndRender();

    return () => {
      isMounted = false;
    };
  }, [code]);

  if (rendering) {
    return (
      <div className="flex flex-col items-center justify-center h-64 bg-slate-900/40 border border-slate-800/80 rounded-xl">
        <RefreshCw className="w-8 h-8 text-primaryBlue animate-spin mb-2" />
        <span className="text-sm text-slate-400">Rendering relationship diagram...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center p-6 bg-red-950/20 border border-red-900/30 rounded-xl text-center text-red-400">
        <AlertCircle className="w-8 h-8 mb-2" />
        <span className="text-sm font-semibold mb-1">Rendering Error</span>
        <span className="text-xs text-slate-400 max-w-md">{error}</span>
      </div>
    );
  }

  return (
    <div className="relative w-full flex flex-col glass-panel rounded-xl overflow-hidden glass-panel-glow border border-slate-800">
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-slate-900/60">
        <h4 className="text-sm font-medium text-slate-300 flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-successGreen glow-text-green"></span>
          Workspace Architecture Relationship Map
        </h4>
        <span className="text-xs text-slate-500">Nodes represent files (red indicates critical alerts)</span>
      </div>
      <div className="p-6 flex justify-center items-center overflow-auto bg-slate-950/50 max-h-[500px]">
        {svgContent ? (
          <div 
            ref={containerRef}
            className="w-full flex justify-center select-none"
            dangerouslySetInnerHTML={{ __html: svgContent }}
          />
        ) : (
          <span className="text-sm text-slate-500">No architecture map available. Run a review to generate.</span>
        )}
      </div>
    </div>
  );
}

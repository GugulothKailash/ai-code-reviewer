import React, { useState } from 'react';
import { Folder, FolderOpen, FileCode, ChevronDown, ChevronRight, Search, FileText } from 'lucide-react';

export default function FileTree({ treeData, onFileSelect, selectedFilePath }) {
  const [openNodes, setOpenNodes] = useState({});
  const [searchQuery, setSearchQuery] = useState('');

  const toggleFolder = (path) => {
    setOpenNodes((prev) => ({
      ...prev,
      [path]: !prev[path],
    }));
  };

  // Helper to check if node or any of its children match search query
  const matchesSearch = (node, query) => {
    if (!query) return true;
    if (node.name.toLowerCase().includes(query.toLowerCase())) return true;
    if (node.children) {
      return node.children.some((child) => matchesSearch(child, query));
    }
    return false;
  };

  const renderTree = (nodes) => {
    return nodes
      .filter((node) => matchesSearch(node, searchQuery))
      .map((node) => {
        const isFolder = node.type === 'directory';
        const isOpen = openNodes[node.path] || searchQuery.length > 0;
        const isSelected = selectedFilePath === node.path;
        
        // Match code extensions for icon
        const getFileIcon = (fileName) => {
          const ext = fileName.split('.').pop().toLowerCase();
          if (['py', 'js', 'jsx', 'ts', 'tsx', 'html', 'css', 'json'].includes(ext)) {
            return <FileCode className={`w-4 h-4 ${isSelected ? 'text-primaryBlue' : 'text-slate-400'}`} />;
          }
          return <FileText className="w-4 h-4 text-slate-400" />;
        };

        if (isFolder) {
          return (
            <div key={node.path} className="flex flex-col">
              <button
                onClick={() => toggleFolder(node.path)}
                className="flex items-center gap-1.5 py-1 px-2 rounded-md hover:bg-slate-800/40 text-left text-sm text-slate-300 transition-colors w-full font-medium"
              >
                {isOpen ? <ChevronDown className="w-4 h-4 text-slate-500" /> : <ChevronRight className="w-4 h-4 text-slate-500" />}
                {isOpen ? (
                  <FolderOpen className="w-4 h-4 text-primaryBlue fill-primaryBlue/10" />
                ) : (
                  <Folder className="w-4 h-4 text-primaryBlue fill-primaryBlue/5" />
                )}
                <span className="truncate">{node.name}</span>
              </button>
              {isOpen && node.children && (
                <div className="pl-4 border-l border-slate-800/80 ml-3.5 my-0.5 flex flex-col gap-0.5">
                  {renderTree(node.children)}
                </div>
              )}
            </div>
          );
        }

        return (
          <button
            key={node.path}
            onClick={() => onFileSelect(node.path)}
            className={`flex items-center gap-2 py-1 px-2.5 rounded-md text-left text-sm transition-all duration-150 w-full group ${
              isSelected
                ? 'bg-primaryBlue/15 text-primaryBlue font-semibold border-l-2 border-primaryBlue pl-2'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/30'
            }`}
          >
            {getFileIcon(node.name)}
            <span className="truncate flex-1">{node.name}</span>
            {node.extension && (
              <span className={`text-[10px] uppercase font-mono px-1 rounded border hidden group-hover:inline-block ${
                isSelected ? 'border-primaryBlue/30 text-primaryBlue/80' : 'border-slate-800 text-slate-500'
              }`}>
                {node.extension.replace('.', '')}
              </span>
            )}
          </button>
        );
      });
  };

  return (
    <div className="flex flex-col h-full bg-slate-950/20 border border-slate-800/80 rounded-xl overflow-hidden glass-panel">
      {/* File Tree Header */}
      <div className="p-4 border-b border-slate-800/80 bg-slate-900/40">
        <h3 className="text-sm font-semibold text-slate-200 uppercase tracking-wider mb-3">Workspace Files</h3>
        <div className="relative">
          <Search className="absolute left-2.5 top-2.5 w-4 h-4 text-slate-500" />
          <input
            type="text"
            placeholder="Search workspace files..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-slate-950 border border-slate-800 text-sm pl-9 pr-3 py-1.5 rounded-lg text-slate-200 placeholder-slate-500 focus:outline-none focus:border-primaryBlue/50 transition-colors"
          />
        </div>
      </div>

      {/* File Tree Scroll Container */}
      <div className="p-3 overflow-y-auto flex-1 flex flex-col gap-1">
        {treeData && treeData.length > 0 ? (
          renderTree(treeData)
        ) : (
          <div className="flex flex-col items-center justify-center py-8 text-center px-4">
            <span className="text-sm text-slate-500">No workspace files indexed.</span>
          </div>
        )}
      </div>
    </div>
  );
}

import { useState } from 'react';
import { Check, Copy, Download, FileCode2, Terminal, X } from 'lucide-react';
import { PYTHON_PROJECT_FILES } from '../data/pythonSourceFiles';
import { buildZipBlob } from '../utils/zipBuilder';

interface PythonSourceModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function PythonSourceModal({ isOpen, onClose }: PythonSourceModalProps) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const activeFile = PYTHON_PROJECT_FILES[selectedIndex] ?? PYTHON_PROJECT_FILES[0];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard API may be blocked in restricted iframes
    }
  };

  const handleDownloadZip = () => {
    const blob = buildZipBlob(
      PYTHON_PROJECT_FILES.map((f) => ({
        path: f.path,
        content: f.content,
      })),
    );
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'tetris-python-pygame.zip';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#06080D]/88 p-4 md:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="python-source-title"
    >
      <div className="flex h-[min(86vh,760px)] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-white/10 bg-[#121620] shadow-2xl">
        {/* Top Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/8 px-5 py-4">
          <div className="min-w-0">
            <h2
              id="python-source-title"
              className="font-display text-2xl font-bold tracking-wide text-slate-100"
            >
              Python + Pygame Desktop Source
            </h2>
            <p className="text-xs text-slate-400">
              Complete modular Python 3 codebase · 12 files · Ready to run locally with Pygame
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleDownloadZip}
              className="inline-flex items-center gap-2 rounded-lg bg-[#00E5FF] px-4 py-2 text-xs font-semibold text-[#0B0D12] transition-colors hover:bg-[#3CEEFF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00E5FF] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Download Project (.zip)
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Python source explorer"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-[#181D2A] text-slate-300 transition-colors hover:bg-[#232A3C] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00E5FF] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Quick Run Strip */}
        <div className="flex flex-wrap items-center gap-3 border-b border-white/8 bg-[#0E1119] px-5 py-2.5 text-xs text-slate-300">
          <Terminal className="h-3.5 w-3.5 text-[#00E5FF] shrink-0" />
          <span className="text-slate-400">Quick run:</span>
          <code className="font-mono-tabular text-slate-200">
            cd python_tetris &amp;&amp; pip install -r requirements.txt &amp;&amp; python main.py
          </code>
        </div>

        {/* File Tree + Code Viewer Split */}
        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          {/* File Navigation List */}
          <aside className="flex shrink-0 gap-1 overflow-x-auto border-b border-white/8 bg-[#0E1119] p-2.5 md:w-60 md:flex-col md:overflow-x-hidden md:overflow-y-auto md:border-r md:border-b-0 code-scroll">
            {PYTHON_PROJECT_FILES.map((file, idx) => {
              const isSelected = idx === selectedIndex;
              return (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => {
                    setSelectedIndex(idx);
                    setCopied(false);
                  }}
                  className={`flex items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isSelected
                      ? 'bg-[#1D2436] text-[#00E5FF]'
                      : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
                  }`}
                >
                  <FileCode2 className="h-3.5 w-3.5 shrink-0 opacity-80" />
                  <span className="truncate font-mono-tabular">{file.label}</span>
                </button>
              );
            })}
          </aside>

          {/* Active File Contents */}
          <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-[#0B0E14]">
            <div className="flex items-center justify-between gap-4 border-b border-white/8 px-4 py-2.5">
              <div className="min-w-0">
                <div className="font-mono-tabular text-xs font-semibold text-slate-100 truncate">
                  {activeFile.path}
                </div>
                <div className="text-xs text-slate-400 truncate">{activeFile.summary}</div>
              </div>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-[#181D2A] px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:bg-[#232A3C] whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-[#00E676]" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy File'}
              </button>
            </div>

            <pre className="code-scroll min-h-0 flex-1 overflow-auto p-4 font-mono-tabular text-xs leading-6 text-slate-200">
              <code>{activeFile.content}</code>
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}

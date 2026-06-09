import { useState, useEffect } from 'react';
import Editor from '@monaco-editor/react';
import { 
  Code, Table, GitMerge, FileCode, Layers, BookOpen, 
  Play, Download, Sun, Moon, Sparkles, Cpu, ShieldAlert 
} from 'lucide-react';
import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';

import GraphViewer from './components/GraphViewer';
import AutomataPanel from './components/AutomataPanel';

// Sample C programs
const SAMPLES = {
  factorial: {
    name: 'Recursion (Factorial)',
    code: `#include <stdio.h>

int factorial(int n) {
    if (n <= 1) {
        return 1;
    }
    return n * factorial(n - 1);
}

int main() {
    int x = 5;
    int res = factorial(x);
    printf("Factorial of %d is %d\\n", x, res);
    return 0;
}`
  },
  bubbleSort: {
    name: 'Loops & Arrays (Bubble Sort)',
    code: `#include <stdio.h>

void bubbleSort(int arr[], int n) {
    for (int i = 0; i < n - 1; i++) {
        for (int j = 0; j < n - i - 1; j++) {
            if (arr[j] > arr[j + 1]) {
                int temp = arr[j];
                arr[j] = arr[j + 1];
                arr[j + 1] = temp;
            }
        }
    }
}

int main() {
    int nums[5] = {64, 34, 25, 12, 22};
    bubbleSort(nums, 5);
    return 0;
}`
  },
  pointerSwap: {
    name: 'Pointers (Swap variables)',
    code: `#include <stdio.h>

void swap(int *a, int *b) {
    int temp = *a;
    *a = *b;
    *b = temp;
}

int main() {
    int x = 10;
    int y = 20;
    swap(&x, &y);
    return 0;
}`
  },
  structDistance: {
    name: 'Structures (Point distance)',
    code: `struct Point {
    int x;
    int y;
};

int main() {
    struct Point p1 = {0, 0};
    struct Point p2 = {3, 4};
    int dx = p2.x - p1.x;
    int dy = p2.y - p1.y;
    int dist_sq = dx * dx + dy * dy;
    return 0;
}`
  }
};

type TabName = 'tokens' | 'ast' | 'cfg' | 'dfg' | 'cpg' | 'automata';

export default function App() {
  const [code, setCode] = useState(SAMPLES.factorial.code);
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [activeTab, setActiveTab] = useState<TabName>('tokens');
  const [analysis, setAnalysis] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  // Selected function for graphs that are function-scoped
  const [selectedFunc, setSelectedFunc] = useState<string>('');

  // Synchronize theme with class list on HTML element
  useEffect(() => {
    const root = window.document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  // Handle run analysis
  const runAnalysis = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch('http://127.0.0.1:8000/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code })
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || 'Internal server error');
      }
      
      const payload = await response.json();
      setAnalysis(payload);
      
      // Auto select the first available function for graph views
      const functions = Object.keys(payload.cfg || {});
      if (functions.length > 0) {
        // Prefer 'main' if it exists, otherwise choose the first one
        if (functions.includes('main')) {
          setSelectedFunc('main');
        } else {
          setSelectedFunc(functions[0]);
        }
      } else {
        setSelectedFunc('');
      }
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'Failed to connect to the backend server. Please verify Uvicorn is running.');
    } finally {
      setLoading(false);
    }
  };

  // Run initial analysis once on startup
  useEffect(() => {
    runAnalysis();
  }, []);

  // Export actions
  const triggerPngExport = () => {
    const activeCanvas = document.querySelector('.react-flow');
    if (!activeCanvas) return;
    
    // Select the container of active canvas
    const container = activeCanvas.parentElement;
    if (!container) return;

    toPng(container as HTMLElement, { 
      backgroundColor: theme === 'dark' ? '#0f172a' : '#f8fafc',
      style: {
        borderRadius: '0px'
      }
    })
      .then((dataUrl) => {
        const link = document.createElement('a');
        link.download = `c_analyzer_${activeTab}_${selectedFunc || 'global'}.png`;
        link.href = dataUrl;
        link.click();
      })
      .catch((err) => {
        console.error('PNG export failed', err);
      });
  };

  const triggerPdfExport = () => {
    const activeCanvas = document.querySelector('.react-flow');
    if (!activeCanvas) return;
    
    const container = activeCanvas.parentElement;
    if (!container) return;

    toPng(container as HTMLElement, { 
      backgroundColor: theme === 'dark' ? '#0f172a' : '#f8fafc',
    })
      .then((dataUrl) => {
        const pdf = new jsPDF('l', 'mm', 'a4');
        const imgProps = pdf.getImageProperties(dataUrl);
        const pdfWidth = pdf.internal.pageSize.getWidth();
        const pdfHeight = (imgProps.height * pdfWidth) / imgProps.width;
        
        pdf.setFont('helvetica', 'bold');
        pdf.text(`C Program Analysis - Tab: ${activeTab.toUpperCase()}`, 10, 10);
        pdf.setFontSize(10);
        pdf.text(`Scope: Function [${selectedFunc || 'Global'}]`, 10, 15);
        
        pdf.addImage(dataUrl, 'PNG', 0, 20, pdfWidth, Math.min(pdfHeight, 180));
        pdf.save(`c_analyzer_${activeTab}.pdf`);
      })
      .catch((err) => {
        console.error('PDF export failed', err);
      });
  };

  const triggerJsonExport = () => {
    if (!analysis) return;
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(analysis, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", "c_program_analysis.json");
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  // Get active graph based on selected function
  const activeCfg = analysis?.cfg?.[selectedFunc] || null;
  const activeDfg = analysis?.dfg?.[selectedFunc] || null;
  const activeCpg = analysis?.cpg?.[selectedFunc] || null;

  return (
    <div className="w-full min-h-screen flex flex-col font-sans">
      {/* Top Academic Header */}
      <header className="px-6 py-4 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shadow-sm shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-500 flex items-center justify-center text-white shadow-md">
            <Cpu className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-md md:text-lg font-bold tracking-tight bg-gradient-to-r from-blue-600 to-indigo-500 bg-clip-text text-transparent">
              C Program Structural Analyzer
            </h1>
            <p className="text-[10px] text-slate-400 dark:text-slate-500 uppercase tracking-widest font-semibold">
              Lexical • AST • CFG • DFG • CPG • Automata
            </p>
          </div>
        </div>

        {/* Header Controls */}
        <div className="flex items-center gap-3">
          {/* Light/Dark Toggle */}
          <button
            onClick={() => setTheme(t => t === 'dark' ? 'light' : 'dark')}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-850 text-slate-500 transition-colors"
            title="Toggle theme"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {/* Export Dropdown options */}
          {analysis && (
            <div className="flex gap-1">
              <button
                onClick={triggerJsonExport}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-850 text-xs font-semibold transition-colors"
                title="Export raw data to JSON"
              >
                <Download className="w-3.5 h-3.5" />
                <span>JSON</span>
              </button>
              
              {activeTab !== 'tokens' && activeTab !== 'automata' && (
                <>
                  <button
                    onClick={triggerPngExport}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-850 text-xs font-semibold transition-colors"
                    title="Export graph to PNG"
                  >
                    <span>PNG</span>
                  </button>
                  <button
                    onClick={triggerPdfExport}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-850 text-xs font-semibold transition-colors"
                    title="Export report to PDF"
                  >
                    <span>PDF</span>
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </header>

      {/* Main Grid Layout */}
      <main className="flex-1 p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 overflow-hidden min-h-0 bg-slate-50 dark:bg-slate-950">
        
        {/* Top: Editor and Input Config (takes 5 cols) */}
        <section className="lg:col-span-5 flex flex-col gap-4 min-h-0">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col gap-3 shadow-sm h-full">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-slate-100">
                <Code className="w-4 h-4 text-blue-500" />
                <span>Input C Code</span>
              </div>
              
              {/* Sample Selector */}
              <select
                onChange={(e) => setCode(SAMPLES[e.target.value as keyof typeof SAMPLES].code)}
                className="text-xs bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-md px-2 py-1 focus:outline-none focus:ring-1 focus:ring-blue-500 font-semibold"
              >
                {Object.entries(SAMPLES).map(([key, value]) => (
                  <option key={key} value={key}>{value.name}</option>
                ))}
              </select>
            </div>

            {/* Monaco Editor Canvas */}
            <div className="flex-1 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden min-h-[300px]">
              <Editor
                height="100%"
                language="c"
                value={code}
                onChange={(val) => setCode(val || '')}
                theme={theme === 'dark' ? 'vs-dark' : 'light'}
                options={{
                  minimap: { enabled: false },
                  fontSize: 13,
                  fontFamily: "'JetBrains Mono', monospace",
                  automaticLayout: true,
                  padding: { top: 10 },
                  lineNumbersMinChars: 3,
                }}
              />
            </div>

            {/* Analyze trigger buttons */}
            <button
              onClick={runAnalysis}
              disabled={loading}
              className={`w-full py-2.5 rounded-lg bg-gradient-to-r from-blue-600 to-indigo-500 text-white font-semibold text-xs flex items-center justify-center gap-2 shadow-md transition-all active:scale-95 ${
                loading ? 'opacity-50 cursor-not-allowed' : 'hover:opacity-95 shadow-blue-500/20'
              }`}
            >
              {loading ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                  <span>Running Analysis...</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4" />
                  <span>Run Pipeline Analysis</span>
                </>
              )}
            </button>
          </div>
        </section>

        {/* Bottom / Right: Visual Tabs (takes 7 cols) */}
        <section className="lg:col-span-7 flex flex-col min-h-0">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col shadow-sm h-full overflow-hidden">
            
            {/* Tabs List */}
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 px-4 shrink-0 overflow-x-auto">
              <div className="flex gap-1.5 py-2">
                {[
                  { id: 'tokens', label: 'Lexical Tokens', icon: Table },
                  { id: 'ast', label: 'AST Structure', icon: FileCode },
                  { id: 'cfg', label: 'CFG Control', icon: GitMerge },
                  { id: 'dfg', label: 'DFG Data', icon: Layers },
                  { id: 'cpg', label: 'CPG Combined', icon: Sparkles },
                  { id: 'automata', label: 'Automata Theory', icon: BookOpen },
                ].map((tab) => {
                  const Icon = tab.icon;
                  const isActive = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      onClick={() => setActiveTab(tab.id as TabName)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all shrink-0 ${
                        isActive
                          ? 'bg-white dark:bg-slate-800 shadow text-blue-600 dark:text-blue-400'
                          : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-300'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Scope/Function Selection Dropdown (Only for CFG, DFG, CPG) */}
              {(activeTab === 'cfg' || activeTab === 'dfg' || activeTab === 'cpg') && analysis && (
                <div className="flex items-center gap-1.5 pl-2 py-2 shrink-0">
                  <span className="text-[10px] uppercase font-bold text-slate-400">Scope:</span>
                  <select
                    value={selectedFunc}
                    onChange={(e) => setSelectedFunc(e.target.value)}
                    className="text-xs bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-md px-2 py-1 focus:outline-none focus:ring-1 focus:ring-blue-500 font-bold"
                  >
                    {Object.keys(analysis.cfg || {}).map((f) => (
                      <option key={f} value={f}>{f}()</option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Error notifications */}
            {error && (
              <div className="m-4 p-3 bg-red-50 border border-red-200 dark:bg-red-950/20 dark:border-red-800/80 rounded-lg text-red-700 dark:text-red-400 text-xs flex gap-2 items-center">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Tab content wrapper */}
            <div className="flex-1 p-4 min-h-0 relative">
              {!analysis && !loading ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-400 text-xs gap-2">
                  <Cpu className="w-8 h-8 animate-pulse text-slate-300" />
                  <span>Submit C code above and trigger the compilation pipeline.</span>
                </div>
              ) : (
                <div className="w-full h-full min-h-[350px]">
                  {activeTab === 'tokens' && analysis?.tokens && (
                    <div className="w-full h-full overflow-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead className="bg-slate-50 dark:bg-slate-950 sticky top-0 border-b border-slate-200 dark:border-slate-800">
                          <tr className="text-slate-500 font-semibold">
                            <th className="p-3">Line</th>
                            <th className="p-3">Lexeme</th>
                            <th className="p-3">Token Type</th>
                            <th className="p-3">Category</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 font-mono">
                          {analysis.tokens.map((tok: any, idx: number) => {
                            // Category coloring
                            let catStyle = 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
                            if (tok.category === 'Keyword') catStyle = 'bg-blue-100 text-blue-700 dark:bg-blue-950/40 dark:text-blue-400';
                            else if (tok.category === 'Identifier') catStyle = 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400';
                            else if (tok.category === 'Operator') catStyle = 'bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400';
                            else if (tok.category === 'Constant') catStyle = 'bg-purple-100 text-purple-700 dark:bg-purple-950/40 dark:text-purple-400';
                            else if (tok.category === 'Comment') catStyle = 'bg-slate-200 text-slate-500 dark:bg-slate-800/80 dark:text-slate-500';

                            return (
                              <tr key={idx} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/20">
                                <td className="p-3 text-slate-400">L{tok.line}</td>
                                <td className="p-3 font-semibold dark:text-slate-200">{tok.lexeme}</td>
                                <td className="p-3 text-slate-500 text-[11px]">{tok.type}</td>
                                <td className="p-3">
                                  <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${catStyle}`}>
                                    {tok.category}
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {activeTab === 'ast' && analysis?.ast && (
                    <GraphViewer data={analysis.ast} mode="ast" />
                  )}

                  {activeTab === 'cfg' && activeCfg && (
                    <GraphViewer data={activeCfg} mode="cfg" />
                  )}

                  {activeTab === 'dfg' && activeDfg && (
                    <GraphViewer data={activeDfg} mode="dfg" />
                  )}

                  {activeTab === 'cpg' && activeCpg && (
                    <GraphViewer data={activeCpg} mode="cpg" />
                  )}

                  {activeTab === 'automata' && analysis && (
                    <AutomataPanel 
                      tokens={analysis.tokens} 
                      ast={analysis.ast} 
                    />
                  )}
                </div>
              )}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}

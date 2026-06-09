import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Network, FileText, ArrowRight, Binary, Cpu, HardDrive } from 'lucide-react';

interface AutomataPanelProps {
  tokens: any[];
  ast: any;
}

export default function AutomataPanel({ tokens, ast }: AutomataPanelProps) {
  const [activeSubTab, setActiveSubTab] = useState<'dfa' | 'cfg_grammar' | 'fsm' | 'turing'>('dfa');
  
  // Find identifiers in user code for DFA demo
  const userIdentifiers = Array.from(new Set(
    tokens.filter(t => t.category === 'Identifier').map(t => t.lexeme)
  )).slice(0, 5);
  
  const [selectedId, setSelectedId] = useState(userIdentifiers[0] || 'counter');
  
  // DFA Simulation State
  const dfaStates = [
    { name: 'S_Start', desc: 'Initial State', isStart: true, isAccept: false },
    { name: 'S_Valid', desc: 'Accepting State (Valid C Identifier)', isStart: false, isAccept: true },
    { name: 'S_Trap', desc: 'Trap State (Invalid characters)', isStart: false, isAccept: false }
  ];

  // Helper to trace DFA processing
  const getDfaTrace = (input: string) => {
    const trace = [];
    let state = 'S_Start';
    trace.push({ char: '', state, description: 'DFA is initialized in the Start state.' });
    
    for (let i = 0; i < input.length; i++) {
      const char = input[i];
      let nextState = 'S_Trap';
      let desc = '';
      
      if (state === 'S_Start') {
        if (/[a-zA-Z_]/.test(char)) {
          nextState = 'S_Valid';
          desc = `Initial character '${char}' is a letter or underscore. Move to accepting state S_Valid.`;
        } else {
          nextState = 'S_Trap';
          desc = `Initial character '${char}' is invalid for identifiers (must start with letter or _). Go to S_Trap.`;
        }
      } else if (state === 'S_Valid') {
        if (/[a-zA-Z0-9_]/.test(char)) {
          nextState = 'S_Valid';
          desc = `Subsequent character '${char}' is valid. Remain in accepting state S_Valid.`;
        } else {
          nextState = 'S_Trap';
          desc = `Character '${char}' is invalid for identifiers. Go to S_Trap.`;
        }
      } else {
        nextState = 'S_Trap';
        desc = `Already in trap state. Character '${char}' ignored.`;
      }
      
      state = nextState;
      trace.push({ char, state, description: desc });
    }
    
    return { trace, isValid: state === 'S_Valid' };
  };

  const { trace: dfaTrace, isValid: isDfaValid } = getDfaTrace(selectedId);

  // Extract loops and conditions in AST to show parsing derivation rules
  const getGrammarConstructs = (node: any, constructs: string[] = []) => {
    if (!node) return constructs;
    if (node.type === 'IfStatement') constructs.push('IfStatement');
    if (node.type === 'ForStatement' || node.type === 'WhileStatement' || node.type === 'DoWhileStatement') constructs.push('LoopStatement');
    if (node.type === 'VariableDeclaration') constructs.push('VariableDeclaration');
    
    if (node.children) {
      node.children.forEach((c: any) => getGrammarConstructs(c, constructs));
    }
    return constructs;
  };
  const codeConstructs = Array.from(new Set(getGrammarConstructs(ast)));

  // Turing Machine Memory Tape Demo
  const [tapeOffset, setTapeOffset] = useState(0);
  // Extract variable declarations as TM variables
  const variables = Array.from(new Set(
    tokens.filter(t => t.category === 'Identifier').map(t => t.lexeme)
  )).slice(0, 6);

  return (
    <div className="w-full bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm flex flex-col md:flex-row h-full">
      {/* Automata Tab Side-Bar */}
      <div className="w-full md:w-64 bg-slate-50 dark:bg-slate-950 p-4 border-r border-slate-200 dark:border-slate-800 flex flex-row md:flex-col gap-2 overflow-x-auto md:overflow-x-visible shrink-0">
        <div className="hidden md:block mb-4">
          <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Theory Mappings</h3>
          <p className="text-[11px] text-slate-500 mt-1">Explore how compilation maps to formal mathematical automata.</p>
        </div>
        
        <button
          onClick={() => setActiveSubTab('dfa')}
          className={`flex items-center gap-2 px-3 py-2.5 rounded-lg text-xs font-semibold w-full shrink-0 transition-all ${
            activeSubTab === 'dfa'
              ? 'bg-blue-500 text-white shadow-md'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800'
          }`}
        >
          <Network className="w-4 h-4" />
          <div className="text-left">
            <div>Lexical Analysis → DFA</div>
            <div className="text-[9px] opacity-75 font-normal hidden md:block">Recognizing token patterns</div>
          </div>
        </button>

        <button
          onClick={() => setActiveSubTab('cfg_grammar')}
          className={`flex items-center gap-2 px-3 py-2.5 rounded-lg text-xs font-semibold w-full shrink-0 transition-all ${
            activeSubTab === 'cfg_grammar'
              ? 'bg-blue-500 text-white shadow-md'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800'
          }`}
        >
          <FileText className="w-4 h-4" />
          <div className="text-left">
            <div>Parsing → CFG Grammar</div>
            <div className="text-[9px] opacity-75 font-normal hidden md:block">Validating structure syntax</div>
          </div>
        </button>

        <button
          onClick={() => setActiveSubTab('fsm')}
          className={`flex items-center gap-2 px-3 py-2.5 rounded-lg text-xs font-semibold w-full shrink-0 transition-all ${
            activeSubTab === 'fsm'
              ? 'bg-blue-500 text-white shadow-md'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800'
          }`}
        >
          <Binary className="w-4 h-4" />
          <div className="text-left">
            <div>Control Flow → FSM</div>
            <div className="text-[9px] opacity-75 font-normal hidden md:block">State execution transition</div>
          </div>
        </button>

        <button
          onClick={() => setActiveSubTab('turing')}
          className={`flex items-center gap-2 px-3 py-2.5 rounded-lg text-xs font-semibold w-full shrink-0 transition-all ${
            activeSubTab === 'turing'
              ? 'bg-blue-500 text-white shadow-md'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800'
          }`}
        >
          <Cpu className="w-4 h-4" />
          <div className="text-left">
            <div>Execution → Turing Machine</div>
            <div className="text-[9px] opacity-75 font-normal hidden md:block">Memory tapes & read/writes</div>
          </div>
        </button>
      </div>

      {/* Main Tab Panel */}
      <div className="flex-1 p-6 overflow-y-auto">
        <AnimatePresence mode="wait">
          {activeSubTab === 'dfa' && (
            <motion.div
              key="dfa"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
              className="space-y-6"
            >
              <div>
                <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100">Lexical Analysis & DFA Simulation</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  The lexer scans source code character-by-character, using **Regular Expressions** implemented as **Deterministic Finite Automata (DFA)** to group characters into lexemes.
                </p>
              </div>

              {/* Selector for Identifiers */}
              <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-4">
                <div>
                  <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 block mb-1">
                    Select an identifier from your C program to trace:
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {userIdentifiers.map((id) => (
                      <button
                        key={id}
                        onClick={() => setSelectedId(id)}
                        className={`px-3 py-1 rounded-md text-xs font-mono border transition-all ${
                          selectedId === id
                            ? 'bg-blue-50 border-blue-300 text-blue-700 dark:bg-blue-950/40 dark:border-blue-800 dark:text-blue-400'
                            : 'bg-white border-slate-200 dark:bg-slate-800 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {id}
                      </button>
                    ))}
                    <input
                      type="text"
                      value={selectedId}
                      onChange={(e) => setSelectedId(e.target.value.slice(0, 15))}
                      placeholder="Or type custom word..."
                      className="px-3 py-1 text-xs border border-slate-200 dark:border-slate-700 dark:bg-slate-800 rounded-md font-mono text-slate-800 dark:text-slate-100 max-w-[150px] focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                </div>

                {/* DFA Animation Visual */}
                <div className="flex flex-col sm:flex-row items-center justify-around py-4 gap-4 bg-white dark:bg-slate-900 rounded-lg border border-slate-100 dark:border-slate-800">
                  {dfaStates.map((state, idx) => {
                    // Check if current trace state matches this state name
                    const currentTraceState = dfaTrace[dfaTrace.length - 1].state;
                    const isActive = currentTraceState === state.name;
                    return (
                      <div key={state.name} className="flex items-center gap-4">
                        <div className={`relative flex flex-col items-center justify-center w-24 h-24 rounded-full border-2 transition-all ${
                          isActive
                            ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/20 shadow-md shadow-blue-500/20 scale-105'
                            : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800'
                        } ${state.isAccept ? 'ring-4 ring-slate-100 dark:ring-slate-800' : ''}`}>
                          <span className="text-xs font-mono font-bold">{state.name}</span>
                          <span className="text-[9px] text-center text-slate-400 dark:text-slate-500 px-1 mt-1 leading-tight">{state.desc}</span>
                          
                          {state.isStart && (
                            <span className="absolute -left-5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400 flex items-center">
                              Start <ArrowRight className="w-3.5 h-3.5" />
                            </span>
                          )}
                        </div>
                        {idx < dfaStates.length - 1 && (
                          <div className="hidden sm:block text-slate-300 dark:text-slate-700">
                            <ArrowRight className="w-6 h-6" />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* DFA Trace Log */}
                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300">DFA State Transitions:</h4>
                  <div className="overflow-hidden rounded-lg border border-slate-100 dark:border-slate-800 text-xs">
                    <table className="w-full text-left font-mono">
                      <thead className="bg-slate-100 dark:bg-slate-900 text-slate-500">
                        <tr>
                          <th className="p-2 border-b dark:border-slate-800">Character</th>
                          <th className="p-2 border-b dark:border-slate-800">State Transition</th>
                          <th className="p-2 border-b dark:border-slate-800">Explanation</th>
                        </tr>
                      </thead>
                      <tbody>
                        {dfaTrace.map((step, idx) => (
                          <tr key={idx} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                            <td className="p-2 border-b dark:border-slate-800 font-bold text-blue-600 dark:text-blue-400">
                              {step.char === '' ? 'λ (empty)' : `'${step.char}'`}
                            </td>
                            <td className="p-2 border-b dark:border-slate-800">
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-semibold">{step.state}</span>
                            </td>
                            <td className="p-2 border-b dark:border-slate-800 text-slate-600 dark:text-slate-400 leading-tight">
                              {step.description}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className={`p-3 rounded-lg border flex items-center gap-2 font-semibold text-xs ${
                    isDfaValid
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/20 dark:border-emerald-800 dark:text-emerald-400'
                      : 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/20 dark:border-rose-800 dark:text-rose-400'
                  }`}>
                    <span>Result:</span>
                    <span>
                      {isDfaValid 
                        ? `Token accepted! "${selectedId}" is a valid identifier lexeme.` 
                        : `Token rejected! "${selectedId}" violates variable naming grammar.`}
                    </span>
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {activeSubTab === 'cfg_grammar' && (
            <motion.div
              key="cfg_grammar"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
              className="space-y-6"
            >
              <div>
                <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100">Parsing & Context-Free Grammar (CFG)</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Parsing compiles sequences of tokens into hierarchical structures according to the rules of a **Context-Free Grammar (CFG)**, usually represented mathematically by Backus-Naur Form (BNF) rules.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Standard C Grammar Rules */}
                <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
                  <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-2 border-b pb-1">Sample BNF Grammar Rules</h3>
                  <pre className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed font-mono whitespace-pre-wrap">
{`Program     ::= DeclarationList
FuncDecl    ::= Type identifier "(" Params? ")" Block
Block       ::= "{" StatementList "}"
Statement   ::= IfStmt | ForLoop | WhileLoop | AssignStmt | ReturnStmt
IfStmt      ::= "if" "(" Expr ")" Statement ("else" Statement)?
ForLoop     ::= "for" "(" AssignStmt? ";" Expr? ";" Expr? ")" Statement
Expr        ::= Term (("+" | "-" | "<" | ">") Term)*
Term        ::= identifier | literal`}
                  </pre>
                </div>

                {/* Analysis of constructs */}
                <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
                  <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-2 border-b pb-1">Grammar Rules Detected in Your Program</h3>
                  {codeConstructs.length > 0 ? (
                    <div className="flex flex-col gap-2.5">
                      {codeConstructs.map((construct) => {
                        let desc = '';
                        let rule = '';
                        if (construct === 'IfStatement') {
                          rule = 'IfStmt ::= "if" "(" Expr ")" Statement ("else" Statement)?';
                          desc = 'Recognized nested or simple conditional logic, mapping to a Pushdown Automaton branch state.';
                        } else if (construct === 'LoopStatement') {
                          rule = 'ForLoop ::= "for" "(" ... ")" Statement';
                          desc = 'Recognized iterative structures. Handled using loop-body execution scopes.';
                        } else if (construct === 'VariableDeclaration') {
                          rule = 'Declaration ::= Type identifier ("=" Expr)? ";"';
                          desc = 'Allocates symbolic names to types in the compiler Symbol Table.';
                        }
                        return (
                          <div key={construct} className="bg-white dark:bg-slate-900 p-2.5 rounded border border-slate-100 dark:border-slate-800/80">
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-400">{construct}</span>
                            <div className="text-[11px] font-mono mt-1 text-slate-700 dark:text-slate-300 font-semibold">{rule}</div>
                            <div className="text-[10px] text-slate-500 mt-0.5">{desc}</div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="text-xs text-slate-500">
                      No advanced loops or conditionals found. The parser mapped simple expression statements and identifiers using standard expression derivations:
                      <div className="font-mono mt-2 bg-white dark:bg-slate-900 p-2 rounded border">Expr ::= Term ("=" Term)?</div>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          )}

          {activeSubTab === 'fsm' && (
            <motion.div
              key="fsm"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
              className="space-y-6"
            >
              <div>
                <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100">Control Flow & Finite State Machines (FSM)</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  At the execution block level, a program acts as a **Finite State Machine**. The states correspond to basic blocks (sequential statements) or decision check-points, and input inputs (like condition evaluations) trigger transitions between them.
                </p>
              </div>

              {/* FSM Transition Table */}
              <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-4">
                <div className="flex items-center justify-between border-b pb-2">
                  <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">State Transition Mapping</h3>
                  <span className="text-[10px] bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 px-2 py-0.5 rounded font-mono">CFG → FSM</span>
                </div>
                
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  By treating each control node as a state, we can write a transition function `δ(State, Condition) → NextState`. Below is the mapping for the active code structures:
                </p>

                <div className="overflow-hidden rounded-lg border border-slate-100 dark:border-slate-800 text-xs">
                  <table className="w-full text-left font-mono">
                    <thead className="bg-slate-100 dark:bg-slate-900 text-slate-500">
                      <tr>
                        <th className="p-2.5">Current State (CFG Node)</th>
                        <th className="p-2.5">Trigger / Event</th>
                        <th className="p-2.5">Next State</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/50">
                      <tr className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                        <td className="p-2.5 font-bold">Start</td>
                        <td className="p-2.5 text-slate-500">Enter function</td>
                        <td className="p-2.5 text-blue-600 dark:text-blue-400">First statement</td>
                      </tr>
                      <tr className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                        <td className="p-2.5 font-bold">Decision (if)</td>
                        <td className="p-2.5 text-emerald-600 font-semibold">Condition evaluates to True</td>
                        <td className="p-2.5">If-body block</td>
                      </tr>
                      <tr className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                        <td className="p-2.5 font-bold">Decision (if)</td>
                        <td className="p-2.5 text-rose-600 font-semibold">Condition evaluates to False</td>
                        <td className="p-2.5">Else-body or Next statement</td>
                      </tr>
                      <tr className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                        <td className="p-2.5 font-bold">Loop Condition</td>
                        <td className="p-2.5 text-emerald-600 font-semibold">Iteration check passes</td>
                        <td className="p-2.5">Loop-body block</td>
                      </tr>
                      <tr className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                        <td className="p-2.5 font-bold">Loop Condition</td>
                        <td className="p-2.5 text-rose-600 font-semibold">Iteration check fails</td>
                        <td className="p-2.5">Statement after loop block</td>
                      </tr>
                      <tr className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                        <td className="p-2.5 font-bold">Return statement</td>
                        <td className="p-2.5 text-slate-500">Return value computed</td>
                        <td className="p-2.5 text-rose-600 dark:text-rose-400 font-bold">End</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </motion.div>
          )}

          {activeSubTab === 'turing' && (
            <motion.div
              key="turing"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
              className="space-y-6"
            >
              <div>
                <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100">Program Execution & Turing Machines</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  At the hardware execution level, a C program running on RAM operates similarly to a **Turing Machine**. Variables and arrays are stored sequentially on the memory **Tape**, pointer dereferences are equivalent to shifting the **Read/Write Head**, and statements alter the machine's internal state.
                </p>
              </div>

              {/* Tape Visualization */}
              <div className="bg-slate-50 dark:bg-slate-950 p-5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-6">
                <div>
                  <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-2">Interactive Memory Tape Model</h3>
                  <p className="text-xs text-slate-500">
                    Below is a visualization of the computer's memory space. Variables declared in your code occupy specific tape cells.
                  </p>
                </div>

                {/* Tape Cells */}
                <div className="flex flex-col items-center gap-4">
                  <div className="flex items-center gap-1.5 overflow-x-auto py-3 max-w-full">
                    {Array.from({ length: 9 }).map((_, idx) => {
                      const cellIndex = idx + tapeOffset;
                      const varName = variables[cellIndex % variables.length] || null;
                      const isHead = idx === 4; // Center cell is the read/write head
                      
                      return (
                        <div
                          key={idx}
                          className={`flex flex-col items-center justify-center w-14 h-14 border rounded-md shrink-0 transition-all ${
                            isHead
                              ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/20 shadow-md ring-2 ring-blue-400'
                              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                          }`}
                        >
                          <span className="text-[10px] text-slate-400 font-mono">#{cellIndex}</span>
                          <span className="text-[11px] font-bold font-mono text-slate-700 dark:text-slate-200 truncate px-1 w-full text-center">
                            {varName ? varName : 'B (blank)'}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {/* Tape Controls */}
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => setTapeOffset(p => Math.max(0, p - 1))}
                      className="px-3 py-1 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
                    >
                      ◀ Head Left (Shift Tape Right)
                    </button>
                    <div className="text-xs font-bold text-blue-600 dark:text-blue-400 font-mono flex items-center gap-1">
                      <HardDrive className="w-3.5 h-3.5" />
                      <span>R/W Head Pointed at Cell #{tapeOffset + 4}</span>
                    </div>
                    <button
                      onClick={() => setTapeOffset(p => p + 1)}
                      className="px-3 py-1 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
                    >
                      Head Right (Shift Tape Left) ▶
                    </button>
                  </div>
                </div>

                {/* Theoretical notes */}
                <div className="bg-white dark:bg-slate-900 p-4 rounded border border-slate-100 dark:border-slate-800 text-xs space-y-2 leading-relaxed">
                  <h4 className="font-bold text-slate-700 dark:text-slate-300">Turing Equivalencies in C:</h4>
                  <ul className="list-disc list-inside space-y-1 text-slate-500">
                    <li><strong className="text-slate-700 dark:text-slate-300">Variables/Arrays</strong> → Slots/Cells on the tape (storing values).</li>
                    <li><strong className="text-slate-700 dark:text-slate-300">Pointers/Addresses (`*ptr`, `&val`)</strong> → The physical index (cell number) of the tape. Incrementing a pointer (`ptr++`) is equivalent to the Turing transition `R` (move head Right).</li>
                    <li><strong className="text-slate-700 dark:text-slate-300">Assignment statements (`x = 5`)</strong> → Writing value `5` to the tape cell under the head.</li>
                    <li><strong className="text-slate-700 dark:text-slate-300">Recursion / Call Stack</strong> → The Turing machine states using auxiliary tape tracks to store call frame variables.</li>
                  </ul>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

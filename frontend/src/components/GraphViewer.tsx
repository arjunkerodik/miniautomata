import { useState, useEffect, useCallback } from 'react';
import ReactFlow, {
  Background,
  Controls,
  MiniMap,
  useNodesState,
  useEdgesState,
  MarkerType,
  Position,
  Panel,
} from 'reactflow';
import 'reactflow/dist/style.css';
import dagre from 'dagre';
import { Compass, Sliders } from 'lucide-react';

// Custom styling for custom node rendering
const CustomNode = ({ data }: any) => {

  // Choose styles based on node type
  let borderStyle = 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100';
  let badgeStyle = 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300';
  let glowStyle = '';
  
  const type = data.type || '';
  if (type === 'Start') {
    borderStyle = 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 font-bold';
    badgeStyle = 'bg-emerald-100 dark:bg-emerald-900 text-emerald-700 dark:text-emerald-400';
    glowStyle = 'shadow-lg shadow-emerald-500/20';
  } else if (type === 'End') {
    borderStyle = 'border-rose-500 bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-300 font-bold';
    badgeStyle = 'bg-rose-100 dark:bg-rose-900 text-rose-700 dark:text-rose-400';
    glowStyle = 'shadow-lg shadow-rose-500/20';
  } else if (type === 'Decision' || type === 'IfStatement' || type === 'SwitchStatement') {
    borderStyle = 'border-amber-500 bg-amber-50 dark:bg-amber-950/20 text-amber-800 dark:text-amber-300';
    badgeStyle = 'bg-amber-100 dark:bg-amber-900 text-amber-700 dark:text-amber-400';
  } else if (type === 'Loop' || type.includes('Statement') && (type.includes('For') || type.includes('While') || type.includes('Do'))) {
    borderStyle = 'border-purple-500 bg-purple-50 dark:bg-purple-950/20 text-purple-800 dark:text-purple-300';
    badgeStyle = 'bg-purple-100 dark:bg-purple-900 text-purple-700 dark:text-purple-400';
  } else if (type === 'Return' || type === 'ReturnStatement') {
    borderStyle = 'border-red-500 bg-red-50 dark:bg-red-950/20 text-red-800 dark:text-red-300';
    badgeStyle = 'bg-red-100 dark:bg-red-900 text-red-700 dark:text-red-400';
  } else if (type === 'VariableDeclaration' || type === 'FieldDeclaration') {
    borderStyle = 'border-blue-500 bg-blue-50 dark:bg-blue-950/10 text-blue-800 dark:text-blue-300';
    badgeStyle = 'bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-400';
  } else if (type === 'Assignment' || type === 'UpdateExpression') {
    borderStyle = 'border-teal-500 bg-teal-50 dark:bg-teal-950/10 text-teal-800 dark:text-teal-300';
    badgeStyle = 'bg-teal-100 dark:bg-teal-900 text-teal-700 dark:text-teal-400';
  }

  const isCollapsed = data.isCollapsed;
  const hasChildren = data.hasChildren;

  return (
    <div className={`px-3 py-2 rounded-lg border text-xs min-w-[160px] max-w-[220px] transition-all hover:scale-105 duration-200 ${borderStyle} ${glowStyle}`}>
      {/* Handles */}
      <div className="flex justify-between items-start mb-1 font-mono text-[10px]">
        <span className={`px-1.5 py-0.5 rounded font-semibold ${badgeStyle}`}>
          {type}
        </span>
        {data.line && (
          <span className="text-slate-400 dark:text-slate-500">
            L{data.line}
          </span>
        )}
      </div>
      
      {/* Main Label */}
      <div className="font-semibold truncate text-[11px] code-font mb-1" title={data.label}>
        {data.label}
      </div>

      {/* Collapse AST indicator */}
      {hasChildren && (
        <div className="text-[9px] text-slate-400 flex justify-end font-semibold pt-1 border-t border-slate-100 dark:border-slate-700 mt-1">
          {isCollapsed ? '➕ Expand subtree' : '➖ Collapse subtree'}
        </div>
      )}

      {/* Defs & Uses badges for CFG/DFG/CPG */}
      {(data.defs && data.defs.length > 0) || (data.uses && data.uses.length > 0) ? (
        <div className="mt-1.5 pt-1 border-t border-slate-100 dark:border-slate-700/50 flex flex-wrap gap-1 text-[9px] font-mono">
          {data.defs && data.defs.map((d: string) => (
            <span key={d} className="px-1 bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-400 rounded" title={`Defines variable: ${d}`}>
              def: {d}
            </span>
          ))}
          {data.uses && data.uses.map((u: string) => (
            <span key={u} className="px-1 bg-blue-100 text-blue-700 dark:bg-blue-950/40 dark:text-blue-400 rounded" title={`Uses variable: ${u}`}>
              use: {u}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
};

// Node types configuration
const nodeTypes = {
  customNode: CustomNode,
};

// Layout calculation function using dagre
const getLayoutedElements = (nodes: any[], edges: any[], direction = 'TB') => {
  const dagreGraph = new dagre.graphlib.Graph();
  dagreGraph.setDefaultEdgeLabel(() => ({}));
  
  const isHorizontal = direction === 'LR';
  dagreGraph.setGraph({ rankdir: direction, nodesep: 70, ranksep: 100 });
  
  nodes.forEach((node) => {
    // Standard size of our customNode container
    dagreGraph.setNode(node.id, { width: 190, height: 75 });
  });
  
  edges.forEach((edge) => {
    dagreGraph.setEdge(edge.source, edge.target);
  });
  
  dagre.layout(dagreGraph);
  
  const layoutedNodes = nodes.map((node) => {
    const nodeWithPosition = dagreGraph.node(node.id);
    return {
      ...node,
      targetPosition: isHorizontal ? Position.Left : Position.Top,
      sourcePosition: isHorizontal ? Position.Right : Position.Bottom,
      position: {
        x: nodeWithPosition.x - 95,
        y: nodeWithPosition.y - 37.5,
      },
    };
  });
  
  return { nodes: layoutedNodes, edges };
};

interface GraphViewerProps {
  data: any; // The AST, CFG, DFG, or CPG raw response
  mode: 'ast' | 'cfg' | 'dfg' | 'cpg';
}

export default function GraphViewer({ data, mode }: GraphViewerProps) {
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [direction, setDirection] = useState<'TB' | 'LR'>(mode === 'ast' ? 'TB' : 'LR');
  
  // Collapse state for AST nodes: id -> boolean
  const [collapsedNodes, setCollapsedNodes] = useState<Set<string>>(new Set());
  
  // Checkbox filters for CPG edges
  const [cpgShowAst, setCpgShowAst] = useState(true);
  const [cpgShowCfg, setCpgShowCfg] = useState(true);
  const [cpgShowDfg, setCpgShowDfg] = useState(true);

  // Re-generate layout when data, mode, direction, collapsed nodes, or filters change
  useEffect(() => {
    if (!data) return;

    let initialNodes: any[] = [];
    let initialEdges: any[] = [];

    if (mode === 'ast') {
      // Build collapsible AST tree
      const nodesList: any[] = [];
      const edgesList: any[] = [];
      
      const traverseAST = (node: any, parentId: string | null) => {
        const isCollapsed = collapsedNodes.has(node.id);
        const hasChildren = node.children && node.children.length > 0;
        
        nodesList.push({
          id: node.id,
          type: 'customNode',
          data: {
            label: node.label,
            type: node.type,
            line: node.line,
            hasChildren,
            isCollapsed,
          },
          position: { x: 0, y: 0 },
        });

        if (parentId) {
          edgesList.push({
            id: `e_${parentId}_${node.id}`,
            source: parentId,
            target: node.id,
            type: 'smoothstep',
            markerEnd: { type: MarkerType.ArrowClosed, color: '#64748b' },
            style: { stroke: '#64748b', strokeWidth: 1.5 },
          });
        }

        // If collapsed, don't traverse children
        if (!isCollapsed && hasChildren) {
          node.children.forEach((child: any) => {
            traverseAST(child, node.id);
          });
        }
      };

      traverseAST(data, null);
      initialNodes = nodesList;
      initialEdges = edgesList;

    } else if (mode === 'cfg') {
      // CFG processing
      initialNodes = (data.nodes || []).map((node: any) => ({
        id: node.id,
        type: 'customNode',
        data: {
          label: node.label,
          type: node.type,
          line: node.line,
        },
        position: { x: 0, y: 0 },
      }));

      initialEdges = (data.edges || []).map((edge: any, idx: number) => {
        const isConditional = edge.label === 'True' || edge.label === 'False' || edge.label.startsWith('==') || edge.label === 'match';
        const color = edge.label === 'True' || edge.label === 'match' ? '#10b981' : edge.label === 'False' ? '#f43f5e' : '#64748b';
        
        return {
          id: `cfg_e_${idx}`,
          source: edge.source,
          target: edge.target,
          label: edge.label,
          type: 'smoothstep',
          animated: !isConditional,
          style: { stroke: color, strokeWidth: isConditional ? 2 : 1.5 },
          labelStyle: { fill: color, fontWeight: 600, fontSize: 10 },
          markerEnd: { type: MarkerType.ArrowClosed, color },
        };
      });

    } else if (mode === 'dfg') {
      // DFG processing
      initialNodes = (data.nodes || []).map((node: any) => ({
        id: node.id,
        type: 'customNode',
        data: {
          label: node.label,
          type: node.type,
          line: node.line,
          defs: node.defs,
          uses: node.uses,
        },
        position: { x: 0, y: 0 },
      }));

      initialEdges = (data.edges || []).map((edge: any) => ({
        id: edge.id,
        source: edge.source,
        target: edge.target,
        label: edge.label,
        type: 'smoothstep',
        animated: true,
        style: { stroke: '#f97316', strokeWidth: 2 }, // Data flow = Orange
        labelStyle: { fill: '#ea580c', fontWeight: 600, fontSize: 11 },
        markerEnd: { type: MarkerType.ArrowClosed, color: '#f97316' },
      }));

    } else if (mode === 'cpg') {
      // CPG processing (Combined Property Graph)
      initialNodes = (data.nodes || []).map((node: any) => ({
        id: node.id,
        type: 'customNode',
        data: {
          label: node.label,
          type: node.type,
          line: node.line,
          defs: node.defs,
          uses: node.uses,
        },
        position: { x: 0, y: 0 },
      }));

      // Filter CPG edges based on active toggles
      const rawEdges = data.edges || [];
      const filteredEdges = rawEdges.filter((edge: any) => {
        if (edge.type === 'ast' && !cpgShowAst) return false;
        if (edge.type === 'cfg' && !cpgShowCfg) return false;
        if (edge.type === 'dfg' && !cpgShowDfg) return false;
        return true;
      });

      initialEdges = filteredEdges.map((edge: any) => {
        const isAst = edge.type === 'ast';
        const isCfg = edge.type === 'cfg';
        const color = edge.color || '#64748b';
        
        return {
          id: edge.id,
          source: edge.source,
          target: edge.target,
          label: isAst ? '' : edge.label,
          type: isAst ? 'straight' : 'smoothstep',
          animated: !isAst, // Animate CFG and DFG edges in CPG
          style: { 
            stroke: color, 
            strokeWidth: isAst ? 1 : 2, 
            strokeDasharray: isCfg ? '5 5' : undefined 
          },
          labelStyle: { fill: color, fontWeight: 600, fontSize: 9 },
          markerEnd: { type: MarkerType.ArrowClosed, color },
        };
      });
    }

    if (initialNodes.length > 0) {
      const { nodes: layoutedNodes, edges: layoutedEdges } = getLayoutedElements(
        initialNodes,
        initialEdges,
        direction
      );
      setNodes(layoutedNodes);
      setEdges(layoutedEdges);
    } else {
      setNodes([]);
      setEdges([]);
    }
  }, [data, mode, direction, collapsedNodes, cpgShowAst, cpgShowCfg, cpgShowDfg, setNodes, setEdges]);

  // Click handler to toggle node collapsing in AST mode
  const onNodeClick = useCallback((_: any, node: any) => {
    if (mode !== 'ast') return;
    if (!node.data.hasChildren) return;
    
    setCollapsedNodes((prev) => {
      const next = new Set(prev);
      if (next.has(node.id)) {
        next.delete(node.id);
      } else {
        next.add(node.id);
      }
      return next;
    });
  }, [mode]);

  return (
    <div className="w-full h-full relative border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-slate-50 dark:bg-slate-950">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        nodeTypes={nodeTypes}
        onNodeClick={onNodeClick}
        fitView
        attributionPosition="bottom-right"
      >
        <Background gap={16} size={1} className="dark:opacity-30" />
        <Controls className="dark:bg-slate-800 dark:border-slate-700 dark:text-slate-100" />
        <MiniMap 
          nodeColor={(n) => {
            const type = n.data.type || '';
            if (type === 'Start') return '#10b981';
            if (type === 'End') return '#f43f5e';
            if (type === 'Decision' || type === 'IfStatement') return '#f59e0b';
            if (type === 'Loop' || type.includes('For') || type.includes('While')) return '#a855f7';
            return '#3b82f6';
          }}
          maskColor="rgba(15, 23, 42, 0.1)"
          className="dark:bg-slate-800 dark:border-slate-700"
        />

        {/* Panel controls */}
        <Panel position="top-left" className="bg-white/80 dark:bg-slate-900/80 backdrop-blur px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center gap-3 shadow-md">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
            <Sliders className="w-3.5 h-3.5" />
            <span>Layout:</span>
          </div>
          <div className="flex bg-slate-100 dark:bg-slate-800 rounded p-0.5 text-xs">
            <button
              onClick={() => setDirection('TB')}
              className={`px-2 py-1 rounded font-medium transition-colors ${direction === 'TB' ? 'bg-white dark:bg-slate-700 shadow text-slate-900 dark:text-white' : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'}`}
            >
              Vertical
            </button>
            <button
              onClick={() => setDirection('LR')}
              className={`px-2 py-1 rounded font-medium transition-colors ${direction === 'LR' ? 'bg-white dark:bg-slate-700 shadow text-slate-900 dark:text-white' : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'}`}
            >
              Horizontal
            </button>
          </div>
        </Panel>

        {/* CPG Edge filter panel */}
        {mode === 'cpg' && (
          <Panel position="top-right" className="bg-white/90 dark:bg-slate-900/90 backdrop-blur p-4 rounded-lg border border-slate-200 dark:border-slate-800 shadow-lg min-w-[200px]">
            <h4 className="text-xs font-bold text-slate-700 dark:text-slate-200 mb-2 flex items-center gap-1.5 border-b pb-1.5 border-slate-100 dark:border-slate-800">
              <Compass className="w-3.5 h-3.5" />
              CPG Graph Layers
            </h4>
            <div className="flex flex-col gap-2">
              <label className="flex items-center gap-2.5 text-xs cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={cpgShowAst}
                  onChange={(e) => setCpgShowAst(e.target.checked)}
                  className="rounded text-blue-500 focus:ring-blue-500 w-3.5 h-3.5 border-slate-300 dark:border-slate-700"
                />
                <span className="w-3 h-3 rounded-full bg-blue-500 inline-block"></span>
                <span className="font-semibold text-slate-600 dark:text-slate-300">AST Structure</span>
              </label>
              <label className="flex items-center gap-2.5 text-xs cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={cpgShowCfg}
                  onChange={(e) => setCpgShowCfg(e.target.checked)}
                  className="rounded text-emerald-500 focus:ring-emerald-500 w-3.5 h-3.5 border-slate-300 dark:border-slate-700"
                />
                <span className="w-3 h-3 rounded-full bg-emerald-500 inline-block border-2 border-dashed border-emerald-300"></span>
                <span className="font-semibold text-slate-600 dark:text-slate-300">CFG Control Flow</span>
              </label>
              <label className="flex items-center gap-2.5 text-xs cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={cpgShowDfg}
                  onChange={(e) => setCpgShowDfg(e.target.checked)}
                  className="rounded text-orange-500 focus:ring-orange-500 w-3.5 h-3.5 border-slate-300 dark:border-slate-700"
                />
                <span className="w-3 h-3 rounded-full bg-orange-500 inline-block"></span>
                <span className="font-semibold text-slate-600 dark:text-slate-300">DFG Data Dependency</span>
              </label>
            </div>
          </Panel>
        )}
      </ReactFlow>
    </div>
  );
}

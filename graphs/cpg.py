class CPGBuilder:
    def __init__(self):
        pass

    def build_cpg(self, ast: dict, cfg: dict, dfg: dict) -> dict:
        # Flatten the AST to easily search and link nodes
        flat_ast_nodes = {}
        ast_edges = []
        self._flatten_ast(ast, flat_ast_nodes, ast_edges)
        
        # We need a mapping from CFG node IDs to AST node IDs.
        # We will match them based on:
        # 1. Line numbers
        # 2. Text/label similarity
        # 3. Node types
        cfg_to_ast_map = {}
        
        # First, build a map from lines to list of AST nodes on that line
        ast_by_line = {}
        for aid, anode in flat_ast_nodes.items():
            line = anode["line"]
            if line not in ast_by_line:
                ast_by_line[line] = []
            ast_by_line[line].append(anode)
            
        # Match CFG nodes to AST nodes
        for cfg_node in cfg["nodes"]:
            cid = cfg_node["id"]
            ctype = cfg_node["type"]
            cline = cfg_node["line"]
            clabel = cfg_node["label"]
            
            # Start/End nodes map to the function definition node or top-level block
            if ctype == "Start":
                # Find the FunctionDefinition node
                func_node = next((n for n in flat_ast_nodes.values() if n["type"] == "FunctionDefinition" and n["line"] == cline), None)
                if func_node:
                    cfg_to_ast_map[cid] = func_node["id"]
                continue
            elif ctype == "End":
                # End node does not have a direct AST counterpart, we can map it to the FunctionDefinition or create a special node
                # Let's map it to the FunctionDefinition node for simple flow visualization
                func_node = next((n for n in flat_ast_nodes.values() if n["type"] == "FunctionDefinition"), None)
                if func_node:
                    cfg_to_ast_map[cid] = func_node["id"]
                continue
                
            # For other statements, find AST nodes on the same line
            matching_nodes = ast_by_line.get(cline, [])
            if not matching_nodes:
                # Fallback: find any node on adjacent lines
                matching_nodes = ast_by_line.get(cline - 1, []) + ast_by_line.get(cline + 1, [])
                
            best_match = None
            
            # Look for exact label matches or type-based matches
            if matching_nodes:
                # 1. Try to find node containing similar code label
                for anode in matching_nodes:
                    # Strip spaces and semicolons to compare
                    al = anode["label"].replace(" ", "").replace(";", "")
                    cl = clabel.replace(" ", "").replace(";", "")
                    if cl in al or al in cl:
                        best_match = anode
                        break
                
                # 2. If no label match, try matching types
                if not best_match:
                    type_mappings = {
                        "Statement": ["VariableDeclaration", "Assignment", "UpdateExpression", "ExpressionStatement"],
                        "Decision": ["IfStatement", "SwitchStatement", "CaseStatement"],
                        "Loop": ["ForStatement", "WhileStatement", "DoWhileStatement"],
                        "Return": ["ReturnStatement"]
                    }
                    expected_types = type_mappings.get(ctype, [])
                    for anode in matching_nodes:
                        if anode["type"] in expected_types:
                            best_match = anode
                            break
                            
                # 3. Fallback to the first node on that line
                if not best_match:
                    best_match = matching_nodes[0]
                    
            if best_match:
                cfg_to_ast_map[cid] = best_match["id"]
                
        # Now construct the unified CPG:
        # CPG Nodes will be the AST nodes
        cpg_nodes = []
        for aid, anode in flat_ast_nodes.items():
            # Check if this AST node is associated with any CFG defs/uses (from DFG)
            # Find the CFG nodes that mapped to this AST node
            mapped_cfgs = [cid for cid, ast_id in cfg_to_ast_map.items() if ast_id == aid]
            
            # Collect defs and uses
            defs = []
            uses = []
            for cid in mapped_cfgs:
                # Find CFG node details from dfg or cfg
                cfg_details = next((n for n in dfg["nodes"] if n["id"] == cid), None)
                if cfg_details:
                    defs.extend(cfg_details.get("defs", []))
                    uses.extend(cfg_details.get("uses", []))
                    
            cpg_nodes.append({
                "id": aid,
                "type": anode["type"],
                "label": anode["label"],
                "line": anode["line"],
                "defs": list(set(defs)),
                "uses": list(set(uses))
            })
            
        # CPG Edges:
        cpg_edges = []
        edge_counter = 0
        
        # 1. Add AST Parent-Child Edges (Blue color)
        for src, tgt in ast_edges:
            cpg_edges.append({
                "id": f"cpg_e_ast_{edge_counter}",
                "source": src,
                "target": tgt,
                "label": "AST Parent-Child",
                "type": "ast",
                "color": "#3b82f6" # Blue
            })
            edge_counter += 1
            
        # 2. Add CFG Edges (Green color)
        for cfg_edge in cfg["edges"]:
            src_cfg = cfg_edge["source"]
            tgt_cfg = cfg_edge["target"]
            label = cfg_edge.get("label", "")
            
            src_ast = cfg_to_ast_map.get(src_cfg)
            tgt_ast = cfg_to_ast_map.get(tgt_cfg)
            
            # Only add if we successfully mapped both ends and they are distinct
            if src_ast and tgt_ast and src_ast != tgt_ast:
                # Check if this CFG edge already exists in the CPG edges (to avoid duplicates)
                duplicate = any(e["type"] == "cfg" and e["source"] == src_ast and e["target"] == tgt_ast for e in cpg_edges)
                if not duplicate:
                    cpg_edges.append({
                        "id": f"cpg_e_cfg_{edge_counter}",
                        "source": src_ast,
                        "target": tgt_ast,
                        "label": f"CFG Flow {label}".strip(),
                        "type": "cfg",
                        "color": "#10b981" # Green
                    })
                    edge_counter += 1
                    
        # 3. Add DFG Edges (Red/Orange color)
        for dfg_edge in dfg["edges"]:
            src_cfg = dfg_edge["source"]
            tgt_cfg = dfg_edge["target"]
            var_name = dfg_edge["label"]
            
            src_ast = cfg_to_ast_map.get(src_cfg)
            tgt_ast = cfg_to_ast_map.get(tgt_cfg)
            
            if src_ast and tgt_ast and src_ast != tgt_ast:
                cpg_edges.append({
                    "id": f"cpg_e_dfg_{edge_counter}",
                    "source": src_ast,
                    "target": tgt_ast,
                    "label": f"Data Flow: {var_name}",
                    "type": "dfg",
                    "color": "#f97316" # Orange
                })
                edge_counter += 1
                
        return {
            "nodes": cpg_nodes,
            "edges": cpg_edges
        }

    def _flatten_ast(self, node: dict, flat_nodes: dict, edges: list):
        nid = node["id"]
        flat_nodes[nid] = {
            "id": nid,
            "type": node["type"],
            "label": node["label"],
            "line": node["line"]
        }
        for child in node["children"]:
            edges.append((nid, child["id"]))
            self._flatten_ast(child, flat_nodes, edges)

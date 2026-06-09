class DFGBuilder:
    def __init__(self):
        pass

    def build_dfg(self, cfg: dict, code: str) -> dict:
        code_bytes = bytes(code, "utf8")
        
        # We need to find which variables are defined and used at each CFG node.
        # Let's create an association between CFG node ID and its tree-sitter C node (or approximate from source text/line)
        # Actually, we can use the tokenizer/parser to find definitions and uses directly by re-parsing the statement text.
        # But wait: it's much better to parse the entire code once and walk the tree, mapping node locations to CFG nodes.
        # Let's do a location-based mapping.
        # For each CFG node, we look at its line and text. We can find the corresponding tree-sitter node by traversing the AST.
        from tree_sitter import Language, Parser
        import tree_sitter_c
        
        c_lang = Language(tree_sitter_c.language())
        parser = Parser(c_lang)
        tree = parser.parse(code_bytes)
        
        node_defs = {} # node_id -> list of variables defined
        node_uses = {} # node_id -> list of variables used
        
        # We can traverse the tree-sitter nodes and map them to CFG nodes.
        # Alternatively, we can find defs and uses by walking the subtree of the function.
        # Let's do a simple recursive finder for the function.
        
        # First, find the function name from the CFG nodes (Start node code/label)
        start_node = next((n for n in cfg["nodes"] if n["type"] == "Start"), None)
        func_name = start_node["label"] if start_node else ""
        if func_name.endswith("()"):
            func_name = func_name[:-2]
            
        # Find the function definition node in the tree-sitter AST
        func_node = self._find_function_node(tree.root_node, func_name, code_bytes)
        
        # If we didn't find it, fallback to root node
        search_root = func_node if func_node else tree.root_node
        
        # Now, for each statement in the CFG, we find its defs and uses.
        # We can do this by matching the line number and statement label/code with nodes in the AST.
        for cfg_node in cfg["nodes"]:
            node_id = cfg_node["id"]
            node_type = cfg_node["type"]
            line = cfg_node["line"]
            
            # Start node: defines the parameters of the function
            if node_type == "Start" and func_node:
                params = self._get_function_parameters(func_node, code_bytes)
                node_defs[node_id] = params
                node_uses[node_id] = []
            elif node_type in ("Statement", "Decision", "Loop", "Return"):
                # Find the tree-sitter node at this line matching this text/type
                ast_match = self._find_ast_node_for_cfg(search_root, line, cfg_node["label"], code_bytes)
                if ast_match:
                    defs, uses = self._get_defs_and_uses(ast_match, code_bytes)
                    node_defs[node_id] = defs
                    node_uses[node_id] = uses
                else:
                    # Fallback parse of the statement code itself
                    defs, uses = self._fallback_parse_statement(cfg_node["label"])
                    node_defs[node_id] = defs
                    node_uses[node_id] = uses
            else:
                node_defs[node_id] = []
                node_uses[node_id] = []
                
        # Now solve Reaching Definitions analysis:
        # Gen[n] = { (v, n) for v in Defs[n] }
        # Kill[n] = { (v, d) for v in Defs[n] for d in all_nodes if v in Defs[d] and d != n }
        # In[n] = union of Out[p] for predecessors p
        # Out[n] = Gen[n] union (In[n] - Kill[n])
        
        predecessors = {n["id"]: [] for n in cfg["nodes"]}
        for edge in cfg["edges"]:
            predecessors[edge["target"]].append(edge["source"])
            
        # Initialize
        gen = {}
        kill = {}
        all_defs_for_var = {} # var -> set of node_ids where it is defined
        
        for cfg_node in cfg["nodes"]:
            nid = cfg_node["id"]
            gen[nid] = set((v, nid) for v in node_defs.get(nid, []))
            for v in node_defs.get(nid, []):
                if v not in all_defs_for_var:
                    all_defs_for_var[v] = set()
                all_defs_for_var[v].add(nid)
                
        for cfg_node in cfg["nodes"]:
            nid = cfg_node["id"]
            kill[nid] = set()
            for v in node_defs.get(nid, []):
                other_defs = all_defs_for_var.get(v, set()) - {nid}
                for od in other_defs:
                    kill[nid].add((v, od))
                    
        # Iterative analysis
        in_sets = {n["id"]: set() for n in cfg["nodes"]}
        out_sets = {n["id"]: set(gen[n["id"]]) for n in cfg["nodes"]}
        
        changed = True
        iterations = 0
        max_iterations = 100
        
        while changed and iterations < max_iterations:
            changed = False
            iterations += 1
            for cfg_node in cfg["nodes"]:
                nid = cfg_node["id"]
                
                # In[nid] = union of Out[p]
                new_in = set()
                for pred in predecessors[nid]:
                    new_in.update(out_sets[pred])
                    
                if new_in != in_sets[nid]:
                    in_sets[nid] = new_in
                    changed = True
                    
                # Out[nid] = Gen[nid] union (In[nid] - Kill[nid])
                new_out = gen[nid].union(in_sets[nid] - kill[nid])
                if new_out != out_sets[nid]:
                    out_sets[nid] = new_out
                    changed = True
                    
        # Build DFG edges
        dfg_edges = []
        edge_id_counter = 0
        
        for cfg_node in cfg["nodes"]:
            nid = cfg_node["id"]
            uses = node_uses.get(nid, [])
            
            for u in uses:
                # Find which definitions of 'u' reach this node's IN set
                reaching_defs = [d_id for (var, d_id) in in_sets[nid] if var == u]
                for d_id in reaching_defs:
                    dfg_edges.append({
                        "id": f"dfg_e_{edge_id_counter}",
                        "source": d_id,
                        "target": nid,
                        "label": u,
                        "type": "data_flow"
                    })
                    edge_id_counter += 1
                    
        # Prepare DFG output
        # DFG nodes are statement/variable nodes. For a clean UI, we can use the same CFG statement nodes
        # that actually participate in data flow (have defs or uses or edges).
        # We also enrich the nodes with details about defs and uses.
        dfg_nodes = []
        for n in cfg["nodes"]:
            nid = n["id"]
            if nid in node_defs or nid in node_uses:
                dfg_nodes.append({
                    "id": nid,
                    "type": n["type"],
                    "label": n["label"],
                    "line": n["line"],
                    "code": n["code"],
                    "defs": node_defs.get(nid, []),
                    "uses": node_uses.get(nid, [])
                })
                
        return {
            "nodes": dfg_nodes,
            "edges": dfg_edges
        }

    def _find_function_node(self, root, func_name, code_bytes):
        if root.type == "function_definition":
            # get name
            for child in root.children:
                if child.type == "function_declarator":
                    ident = next((c for c in child.children if c.type == "identifier"), None)
                    if ident:
                        name = code_bytes[ident.start_byte:ident.end_byte].decode("utf8")
                        if name == func_name:
                            return root
        for child in root.children:
            res = self._find_function_node(child, func_name, code_bytes)
            if res:
                return res
        return None

    def _get_function_parameters(self, func_node, code_bytes) -> list:
        params = []
        declarator = next((c for c in func_node.children if c.type == "function_declarator"), None)
        if declarator:
            param_list = next((c for c in declarator.children if c.type == "parameter_list"), None)
            if param_list:
                for param in param_list.children:
                    if param.type == "parameter_declaration":
                        # parameter name is declarator child
                        decl = next((c for c in param.children if c.type in ("identifier", "pointer_declarator", "array_declarator")), None)
                        if decl:
                            name = self._get_base_identifier(decl, code_bytes)
                            if name:
                                params.append(name)
        return params

    def _find_ast_node_for_cfg(self, root, line, label, code_bytes):
        # Recursively search for a statement/expression at 'line' that contains the 'label' or matches text
        if root.start_point[0] + 1 == line:
            text = code_bytes[root.start_byte:root.end_byte].decode("utf8").strip()
            # If the node represents a statement/expression and matches label
            if root.type in ("declaration", "expression_statement", "if_statement", "for_statement", "while_statement", "do_statement", "switch_statement", "case_statement", "return_statement", "assignment_expression", "update_expression", "binary_expression"):
                return root
                
        for child in root.children:
            res = self._find_ast_node_for_cfg(child, line, label, code_bytes)
            if res:
                return res
        return None

    def _get_base_identifier(self, node, code_bytes) -> str:
        if node.type == "identifier":
            return code_bytes[node.start_byte:node.end_byte].decode("utf8")
        elif node.type in ("pointer_declarator", "array_declarator", "parenthesized_declarator"):
            for child in node.children:
                if child.is_named:
                    res = self._get_base_identifier(child, code_bytes)
                    if res:
                        return res
        elif node.type == "subscript_expression":
            return self._get_base_identifier(node.children[0], code_bytes)
        elif node.type == "field_expression":
            return self._get_base_identifier(node.children[0], code_bytes)
        return None

    def _get_defs_and_uses(self, node, code_bytes) -> tuple:
        defs = set()
        uses = set()
        def_nodes = []

        def find_def_nodes(n):
            if n.type == "init_declarator":
                def_nodes.append(n.children[0])
                for child in n.children[1:]:
                    find_uses(child)
            elif n.type == "assignment_expression":
                def_nodes.append(n.children[0])
                find_uses(n.children[2])
            elif n.type == "update_expression":
                def_nodes.append(n.children[0])
                find_uses(n.children[0])
            elif n.type == "parameter_declaration":
                decl = next((c for c in n.children if c.type in ("identifier", "pointer_declarator", "array_declarator")), None)
                if decl:
                    def_nodes.append(decl)
            else:
                for child in n.children:
                    find_def_nodes(child)

        def find_uses(n):
            if n.type == "identifier":
                parent = n.parent
                if parent:
                    if parent.type == "function_declarator" and parent.children[0] == n:
                        return
                    if parent.type == "call_expression" and parent.children[0] == n:
                        return
                    if parent.type == "field_expression" and parent.children[1] == n:
                        return
                uses.add(code_bytes[n.start_byte:n.end_byte].decode("utf8"))
            else:
                for child in n.children:
                    find_uses(child)

        find_def_nodes(node)
        for dn in def_nodes:
            base = self._get_base_identifier(dn, code_bytes)
            if base:
                defs.add(base)

        def find_all_uses_except_defs(n):
            if n in def_nodes:
                parent = n.parent
                if parent and parent.type == "assignment_expression":
                    op = code_bytes[parent.children[1].start_byte:parent.children[1].end_byte].decode("utf8")
                    if op != "=":
                        base = self._get_base_identifier(n, code_bytes)
                        if base:
                            uses.add(base)
                traverse_def_internals(n)
                return

            if n.type == "identifier":
                parent = n.parent
                if parent:
                    if parent.type == "function_declarator" and parent.children[0] == n:
                        return
                    if parent.type == "call_expression" and parent.children[0] == n:
                        return
                    if parent.type == "field_expression" and parent.children[1] == n:
                        return
                uses.add(code_bytes[n.start_byte:n.end_byte].decode("utf8"))
            else:
                for child in n.children:
                    find_all_uses_except_defs(child)

        def traverse_def_internals(n):
            if n.type == "subscript_expression":
                find_uses(n.children[1])
            elif n.type == "array_declarator":
                if len(n.children) > 1:
                    find_uses(n.children[1])
            elif n.type == "field_expression":
                # In struct assignments pt.x = 5, pt is being modified, but is it read?
                # Usually no, so it is just a def, no use.
                pass
            else:
                for child in n.children:
                    traverse_def_internals(child)

        find_all_uses_except_defs(node)
        return list(defs), list(uses)

    def _fallback_parse_statement(self, text: str) -> tuple:
        # Fallback simple regex parsing for statement variables if AST matching fails
        import re
        defs = []
        uses = []
        
        # strip types
        clean_text = re.sub(r'\b(int|float|char|double|void|struct\s+\w+)\b', '', text)
        
        # Check assignment e.g. x = y + z
        if '=' in clean_text:
            parts = clean_text.split('=')
            lhs = parts[0].strip()
            rhs = parts[1].strip()
            
            # lhs defs
            lhs_vars = re.findall(r'\b[a-zA-Z_][a-zA-Z0-9_]*\b', lhs)
            if lhs_vars:
                defs.append(lhs_vars[0])
                # other variables on LHS (e.g. index in arr[i]) are uses
                uses.extend(lhs_vars[1:])
                
            # rhs uses
            rhs_vars = re.findall(r'\b[a-zA-Z_][a-zA-Z0-9_]*\b', rhs)
            uses.extend(rhs_vars)
        else:
            # e.g., if (x > y) or function calls
            vars_found = re.findall(r'\b[a-zA-Z_][a-zA-Z0-9_]*\b', clean_text)
            uses.extend(vars_found)
            
        # Clean up duplicates and filter numbers
        defs = list(set(defs))
        uses = list(set(uses))
        return defs, uses

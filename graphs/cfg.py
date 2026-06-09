import networkx as nx
from tree_sitter import Language, Parser
import tree_sitter_c

class CFGBuilder:
    def __init__(self):
        c_lang = Language(tree_sitter_c.language())
        self.parser = Parser(c_lang)
        self.node_counter = 0

    def get_next_id(self) -> str:
        self.node_counter += 1
        return f"cfg_{self.node_counter}"

    def build_all(self, code: str) -> dict:
        code_bytes = bytes(code, "utf8")
        tree = self.parser.parse(code_bytes)
        
        # Find all function definitions
        functions = []
        self._find_functions(tree.root_node, functions)
        
        cfg_graphs = {}
        for func_node in functions:
            func_name = self._get_function_name(func_node, code_bytes)
            cfg_graphs[func_name] = self.build_cfg_for_function(func_node, code_bytes, func_name)
            
        return cfg_graphs

    def _find_functions(self, node, functions):
        if node.type == "function_definition":
            functions.append(node)
        else:
            for child in node.children:
                self._find_functions(child, functions)

    def _get_function_name(self, func_node, code_bytes) -> str:
        for child in func_node.children:
            if child.type == "function_declarator":
                # The identifier of the function name is typically the first child of function_declarator
                # or a nested declarator in case of pointers, etc.
                ident = next((c for c in child.children if c.type == "identifier"), None)
                if ident:
                    return code_bytes[ident.start_byte:ident.end_byte].decode("utf8")
        return "unknown_func"

    def build_cfg_for_function(self, func_node, code_bytes, func_name) -> dict:
        self.node_counter = 0
        self.nodes = []
        self.edges = []
        
        # Stacks to track loop targets for break/continue
        self.loop_stack = [] # items: {"continue_target": id, "break_nodes": []}
        self.switch_stack = [] # items: {"break_nodes": []}
        
        # Find the compound statement of the function body
        body_node = next((c for c in func_node.children if c.type == "compound_statement"), None)
        if not body_node:
            return {"nodes": [], "edges": []}
            
        # Create Start node
        start_id = self.get_next_id()
        self.nodes.append({
            "id": start_id,
            "type": "Start",
            "label": "Start",
            "line": func_node.start_point[0] + 1,
            "code": f"{func_name}()"
        })
        
        # Create End node
        end_id = self.get_next_id()
        self.end_node_id = end_id # save so returns can link to it
        
        # Walk body statements
        active_exits = [start_id]
        final_exits = self._process_statement(body_node, code_bytes, active_exits)
        
        # Link final exits to End node
        for exit_id in final_exits:
            self.edges.append({
                "source": exit_id,
                "target": end_id,
                "label": ""
            })
            
        self.nodes.append({
            "id": end_id,
            "type": "End",
            "label": "End",
            "line": func_node.end_point[0] + 1,
            "code": "return"
        })
        
        return {
            "nodes": self.nodes,
            "edges": self.edges
        }

    def _process_statement(self, node, code_bytes: bytes, active_exits: list) -> list:
        if not active_exits:
            return []
            
        node_type = node.type
        line = node.start_point[0] + 1
        text = code_bytes[node.start_byte:node.end_byte].decode("utf8").strip()

        if node_type == "compound_statement":
            # Process statements inside the block sequentially
            current_exits = active_exits
            for child in node.children:
                if child.is_named and child.type not in ("{", "}"):
                    current_exits = self._process_statement(child, code_bytes, current_exits)
            return current_exits

        elif node_type == "declaration" or node_type == "expression_statement":
            # Normal simple statements
            node_id = self.get_next_id()
            self.nodes.append({
                "id": node_id,
                "type": "Statement",
                "label": text.rstrip(';'),
                "line": line,
                "code": text
            })
            for exit_id in active_exits:
                self.edges.append({
                    "source": exit_id,
                    "target": node_id,
                    "label": ""
                })
            return [node_id]

        elif node_type == "if_statement":
            # Decision point
            cond_node = next((c for c in node.children if c.type == "parenthesized_expression"), None)
            cond_text = code_bytes[cond_node.start_byte:cond_node.end_byte].decode("utf8") if cond_node else "if (cond)"
            
            cond_id = self.get_next_id()
            self.nodes.append({
                "id": cond_id,
                "type": "Decision",
                "label": cond_text,
                "line": line,
                "code": text.splitlines()[0]
            })
            
            # Connect active exits to condition
            for exit_id in active_exits:
                self.edges.append({
                    "source": exit_id,
                    "target": cond_id,
                    "label": ""
                })
                
            # Consequence (True) branch
            consequence = None
            else_clause = None
            for child in node.children:
                if child.is_named and child != cond_node:
                    if child.type == "else_clause":
                        else_clause = child
                    else:
                        consequence = child
                        
            consequence_exits = []
            if consequence:
                # We start consequence with the condition node as active exit
                conseq_entry_exits = self._process_statement(consequence, code_bytes, [cond_id])
                # We need to tag the edge from cond_id to its targets as "True"
                # Let's find edges originating from cond_id that were just created
                for edge in self.edges:
                    if edge["source"] == cond_id and edge["label"] == "":
                        edge["label"] = "True"
                consequence_exits.extend(conseq_entry_exits)
            else:
                consequence_exits.append(cond_id)
                
            # Alternative (False) branch
            else_exits = []
            if else_clause:
                # else_clause has statement children
                else_stmt = next((c for c in else_clause.children if c.is_named and c.type != "else"), None)
                if else_stmt:
                    else_entry_exits = self._process_statement(else_stmt, code_bytes, [cond_id])
                    for edge in self.edges:
                        if edge["source"] == cond_id and edge["label"] == "":
                            edge["label"] = "False"
                    else_exits.extend(else_entry_exits)
                else:
                    else_exits.append(cond_id)
            else:
                # No else branch: direct edge from cond_id representing False path
                # Since it has no statements, the cond_id itself acts as the exit node for False branch
                else_exits.append(cond_id)
                
            # Tag the false exit edge label if cond_id points to another node later
            # (In standard React Flow, we will have a True/False branch edge)
            # To handle no-else cleanly, we return cond_id in else_exits and its edges will flow to the next node.
            # When the next node is processed, it will draw an edge from cond_id. Let's make sure that edge gets labeled "False".
            # We can remember cond_id as a pending false edge.
            return consequence_exits + else_exits

        elif node_type == "while_statement":
            cond_node = next((c for c in node.children if c.type == "parenthesized_expression"), None)
            cond_text = code_bytes[cond_node.start_byte:cond_node.end_byte].decode("utf8") if cond_node else "while (cond)"
            
            cond_id = self.get_next_id()
            self.nodes.append({
                "id": cond_id,
                "type": "Loop",
                "label": cond_text,
                "line": line,
                "code": f"while {cond_text}"
            })
            
            for exit_id in active_exits:
                self.edges.append({
                    "source": exit_id,
                    "target": cond_id,
                    "label": ""
                })
                
            # Setup loop environment
            loop_env = {
                "continue_target": cond_id,
                "break_nodes": []
            }
            self.loop_stack.append(loop_env)
            
            # Body
            body_stmt = next((c for c in node.children if c.is_named and c.type not in ("while", "parenthesized_expression")), None)
            body_exits = []
            if body_stmt:
                body_exits = self._process_statement(body_stmt, code_bytes, [cond_id])
                for edge in self.edges:
                    if edge["source"] == cond_id and edge["label"] == "":
                        edge["label"] = "True"
                        
            # Link body exits back to loop condition
            for exit_id in body_exits:
                self.edges.append({
                    "source": exit_id,
                    "target": cond_id,
                    "label": ""
                })
                
            self.loop_stack.pop()
            
            # The while exit is when the condition is False
            # We return the cond_id itself (which represents False branch) + any breaks inside the loop body
            return [cond_id] + loop_env["break_nodes"]

        elif node_type == "do_statement":
            cond_node = next((c for c in node.children if c.type == "parenthesized_expression"), None)
            cond_text = code_bytes[cond_node.start_byte:cond_node.end_byte].decode("utf8") if cond_node else "while (cond)"
            
            cond_id = self.get_next_id()
            self.nodes.append({
                "id": cond_id,
                "type": "Loop",
                "label": f"do ... {cond_text}",
                "line": cond_node.start_point[0] + 1 if cond_node else line,
                "code": f"do-while cond: {cond_text}"
            })
            
            loop_env = {
                "continue_target": cond_id,
                "break_nodes": []
            }
            self.loop_stack.append(loop_env)
            
            body_stmt = next((c for c in node.children if c.is_named and c.type not in ("do", "while", "parenthesized_expression")), None)
            body_exits = []
            
            if body_stmt:
                # Do statement executes body first.
                # So active exits go to body first.
                body_exits = self._process_statement(body_stmt, code_bytes, active_exits)
                # Then body exits flow to the loop condition node.
                for exit_id in body_exits:
                    self.edges.append({
                        "source": exit_id,
                        "target": cond_id,
                        "label": ""
                    })
            else:
                # Empty body: active exits flow directly to condition
                for exit_id in active_exits:
                    self.edges.append({
                        "source": exit_id,
                        "target": cond_id,
                        "label": ""
                    })
            
            # Condition loops back to body start if True.
            # Let's find the first statement node of the body (if body is compound, its first child; else body_stmt itself).
            body_entry = None
            if body_stmt:
                if body_stmt.type == "compound_statement":
                    first_child = next((c for c in body_stmt.children if c.is_named and c.type not in ("{", "}")), None)
                    body_entry = first_child
                else:
                    body_entry = body_stmt
            
            # If we found a body entry, draw the True loop back to it. Otherwise, loop to condition itself.
            # But wait: if we processed the body, there's already nodes created in self.nodes.
            # We can find the node that was added right after active_exits.
            # Let's just draw the True edge back to the first node created for the body.
            # We can find that by checking which node the active_exits connected to.
            # Let's find the target node of the edge originating from active_exits[0] (if it exists).
            body_node_id = None
            if active_exits:
                for edge in self.edges:
                    if edge["source"] in active_exits:
                        body_node_id = edge["target"]
                        break
            
            if body_node_id:
                self.edges.append({
                    "source": cond_id,
                    "target": body_node_id,
                    "label": "True"
                })
            else:
                self.edges.append({
                    "source": cond_id,
                    "target": cond_id,
                    "label": "True"
                })
                
            self.loop_stack.pop()
            
            # Exit is when condition is False + breaks
            return [cond_id] + loop_env["break_nodes"]

        elif node_type == "for_statement":
            # For statement structure:
            # for (init; cond; update) body
            init_stmt = next((c for c in node.children if c.type in ("declaration", "expression_statement")), None)
            
            # Process initializer first
            current_exits = active_exits
            if init_stmt:
                current_exits = self._process_statement(init_stmt, code_bytes, current_exits)
                
            cond_node = None
            update_node = None
            body_stmt = None
            
            # Find loop header items and body
            header_items = []
            for child in node.children:
                if child.type in ("declaration", "expression_statement", "binary_expression", "update_expression", "comma_expression"):
                    header_items.append(child)
                elif child.type == "compound_statement" or (child.is_named and len(header_items) >= 2):
                    body_stmt = child
            
            # The condition node is typically the expression before the update expression, or standard binary_expression
            for item in header_items:
                if item != init_stmt:
                    if item.type in ("binary_expression", "parenthesized_expression") or (not cond_node and item.type != "update_expression"):
                        cond_node = item
                    else:
                        update_node = item
            
            cond_text = code_bytes[cond_node.start_byte:cond_node.end_byte].decode("utf8") if cond_node else "i < limit"
            
            cond_id = self.get_next_id()
            self.nodes.append({
                "id": cond_id,
                "type": "Loop",
                "label": cond_text,
                "line": cond_node.start_point[0] + 1 if cond_node else line,
                "code": f"for cond: {cond_text}"
            })
            
            # Connect exits to loop condition
            for exit_id in current_exits:
                self.edges.append({
                    "source": exit_id,
                    "target": cond_id,
                    "label": ""
                })
                
            # Update node
            update_id = None
            if update_node:
                update_text = code_bytes[update_node.start_byte:update_node.end_byte].decode("utf8")
                update_id = self.get_next_id()
                self.nodes.append({
                    "id": update_id,
                    "type": "Statement",
                    "label": update_text,
                    "line": update_node.start_point[0] + 1,
                    "code": update_text
                })
                # Update always loops back to condition
                self.edges.append({
                    "source": update_id,
                    "target": cond_id,
                    "label": ""
                })
                
            # Setup loop environment
            loop_env = {
                "continue_target": update_id if update_id else cond_id,
                "break_nodes": []
            }
            self.loop_stack.append(loop_env)
            
            # Build body
            body_exits = []
            if body_stmt:
                body_exits = self._process_statement(body_stmt, code_bytes, [cond_id])
                for edge in self.edges:
                    if edge["source"] == cond_id and edge["label"] == "":
                        edge["label"] = "True"
                        
            # Link body exits to continue target (update or condition)
            loop_back_target = update_id if update_id else cond_id
            for exit_id in body_exits:
                self.edges.append({
                    "source": exit_id,
                    "target": loop_back_target,
                    "label": ""
                })
                
            self.loop_stack.pop()
            
            # Exit is condition False + breaks
            return [cond_id] + loop_env["break_nodes"]

        elif node_type == "switch_statement":
            cond_node = next((c for c in node.children if c.type == "parenthesized_expression"), None)
            cond_text = code_bytes[cond_node.start_byte:cond_node.end_byte].decode("utf8") if cond_node else "switch (val)"
            
            switch_id = self.get_next_id()
            self.nodes.append({
                "id": switch_id,
                "type": "Decision",
                "label": cond_text,
                "line": line,
                "code": f"switch {cond_text}"
            })
            
            for exit_id in active_exits:
                self.edges.append({
                    "source": exit_id,
                    "target": switch_id,
                    "label": ""
                })
                
            # Setup switch environment
            switch_env = {
                "break_nodes": []
            }
            self.switch_stack.append(switch_env)
            
            # Find case statements in the body block
            body_block = next((c for c in node.children if c.type == "compound_statement"), None)
            
            case_exits = []
            if body_block:
                # Process case statements
                # In tree-sitter, switch block contains a list of case_statement nodes.
                # A case_statement child can be Case, Default, or general statements inside it.
                # Let's walk the children of compound_statement.
                # For each child:
                # If it's a case_statement, we extract its condition and execute its body.
                cases = [c for c in body_block.children if c.type == "case_statement"]
                
                prev_case_id = switch_id
                prev_stmt_exits = []
                
                for i, case_node in enumerate(cases):
                    # Find if default case
                    is_default = case_node.children[0].type == "default"
                    case_label = "default" if is_default else code_bytes[case_node.children[1].start_byte:case_node.children[1].end_byte].decode("utf8")
                    
                    case_cond_id = self.get_next_id()
                    self.nodes.append({
                        "id": case_cond_id,
                        "type": "Decision",
                        "label": f"case {case_label}:" if not is_default else "default:",
                        "line": case_node.start_point[0] + 1,
                        "code": f"case {case_label}:" if not is_default else "default:"
                    })
                    
                    # Connect switch header to case condition
                    self.edges.append({
                        "source": switch_id,
                        "target": case_cond_id,
                        "label": f"== {case_label}" if not is_default else "default"
                    })
                    
                    # Process statements inside this case
                    # The case node's statements start after ':' (which is child 2 for case, or child 1 for default)
                    # We can find all named statements in case_node children
                    case_stmts = [c for c in case_node.children if c.is_named and c.type not in ("case", "default")]
                    
                    # Entry to case statements can happen from:
                    # 1. This case condition matching (True path from case_cond_id)
                    # 2. Falling through from the previous case's statements (prev_stmt_exits)
                    case_entry_exits = [case_cond_id] + prev_stmt_exits
                    
                    # Walk statements in the case body
                    current_stmt_exits = case_entry_exits
                    for stmt in case_stmts:
                        current_stmt_exits = self._process_statement(stmt, code_bytes, current_stmt_exits)
                        # Tag True labels for edges coming out of case condition node
                        for edge in self.edges:
                            if edge["source"] == case_cond_id and edge["label"] == "":
                                edge["label"] = "match"
                                
                    prev_stmt_exits = current_stmt_exits
                    
                # Collect any remaining exits that fall out of the last case
                case_exits.extend(prev_stmt_exits)
                
            self.switch_stack.pop()
            
            # Switch exit points: breaks + any fallthrough exits from the last case
            return case_exits + switch_env["break_nodes"]

        elif node_type == "return_statement":
            return_id = self.get_next_id()
            self.nodes.append({
                "id": return_id,
                "type": "Return",
                "label": text.rstrip(';'),
                "line": line,
                "code": text
            })
            for exit_id in active_exits:
                self.edges.append({
                    "source": exit_id,
                    "target": return_id,
                    "label": ""
                })
            # Draw edge to End node
            self.edges.append({
                "source": return_id,
                "target": self.end_node_id,
                "label": ""
            })
            return [] # Dead end for sequential block

        elif node_type == "break_statement":
            break_id = self.get_next_id()
            self.nodes.append({
                "id": break_id,
                "type": "Break",
                "label": "break",
                "line": line,
                "code": "break;"
            })
            for exit_id in active_exits:
                self.edges.append({
                    "source": exit_id,
                    "target": break_id,
                    "label": ""
                })
            # Add to switch or loop stack break nodes
            if self.switch_stack:
                self.switch_stack[-1]["break_nodes"].append(break_id)
            elif self.loop_stack:
                self.loop_stack[-1]["break_nodes"].append(break_id)
            return [] # Dead end for sequential block

        elif node_type == "continue_statement":
            continue_id = self.get_next_id()
            self.nodes.append({
                "id": continue_id,
                "type": "Continue",
                "label": "continue",
                "line": line,
                "code": "continue;"
            })
            for exit_id in active_exits:
                self.edges.append({
                    "source": exit_id,
                    "target": continue_id,
                    "label": ""
                })
            if self.loop_stack:
                self.edges.append({
                    "source": continue_id,
                    "target": self.loop_stack[-1]["continue_target"],
                    "label": ""
                })
            return [] # Dead end for sequential block

        else:
            # Fallback for other statements or unhandled node types: recurse if has named children
            named_children = [c for c in node.children if c.is_named]
            if named_children:
                current_exits = active_exits
                for child in named_children:
                    current_exits = self._process_statement(child, code_bytes, current_exits)
                return current_exits
            else:
                # Treat as normal statement
                node_id = self.get_next_id()
                self.nodes.append({
                    "id": node_id,
                    "type": "Statement",
                    "label": text[:30],
                    "line": line,
                    "code": text
                })
                for exit_id in active_exits:
                    self.edges.append({
                        "source": exit_id,
                        "target": node_id,
                        "label": ""
                    })
                return [node_id]

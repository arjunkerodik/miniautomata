import sys
from tree_sitter import Language, Parser
import tree_sitter_c

class ASTBuilder:
    def __init__(self):
        c_lang = Language(tree_sitter_c.language())
        self.parser = Parser(c_lang)
        self.node_id_counter = 0

    def get_next_id(self) -> str:
        self.node_id_counter += 1
        return f"ast_{self.node_id_counter}"

    def build(self, code: str) -> dict:
        self.node_id_counter = 0
        code_bytes = bytes(code, "utf8")
        tree = self.parser.parse(code_bytes)
        return self._parse_node(tree.root_node, code_bytes)

    def _parse_node(self, node, code_bytes: bytes) -> dict:
        node_type = node.type
        line = node.start_point[0] + 1
        
        # Get raw text
        text = code_bytes[node.start_byte:node.end_byte].decode("utf8")
        
        # We simplify and map types
        ast_node = {
            "id": self.get_next_id(),
            "type": node_type,
            "label": text.splitlines()[0][:50] if text else "",
            "line": line,
            "children": []
        }

        # Custom mapping for better presentation
        if node_type == "translation_unit":
            ast_node["type"] = "Program"
            ast_node["label"] = "Program Root"
            for child in node.children:
                if child.is_named:
                    ast_node["children"].append(self._parse_node(child, code_bytes))
            return ast_node
            
        elif node_type == "function_definition":
            ast_node["type"] = "FunctionDefinition"
            # Extract function signature details
            ret_type = ""
            name = ""
            for child in node.children:
                if child.type in ("primitive_type", "struct_specifier", "type_identifier"):
                    ret_type = code_bytes[child.start_byte:child.end_byte].decode("utf8")
                elif child.type == "function_declarator":
                    name = code_bytes[child.children[0].start_byte:child.children[0].end_byte].decode("utf8")
            ast_node["label"] = f"Function: {ret_type} {name}()"
            
            # Find the compound statement (body)
            for child in node.children:
                if child.type == "compound_statement":
                    ast_node["children"].append(self._parse_node(child, code_bytes))
            return ast_node

        elif node_type == "compound_statement":
            ast_node["type"] = "Block"
            ast_node["label"] = "{ ... }"
            for child in node.children:
                if child.is_named:
                    ast_node["children"].append(self._parse_node(child, code_bytes))
            return ast_node

        elif node_type == "declaration":
            ast_node["type"] = "VariableDeclaration"
            ast_node["label"] = text.rstrip(';')
            # We can also parse declarators as children
            for child in node.children:
                if child.type in ("init_declarator", "array_declarator", "pointer_declarator", "identifier"):
                    ast_node["children"].append(self._parse_node(child, code_bytes))
            return ast_node

        elif node_type == "init_declarator":
            ast_node["type"] = "Initializer"
            decl_name = code_bytes[node.children[0].start_byte:node.children[0].end_byte].decode("utf8")
            ast_node["label"] = f"{decl_name} = ..."
            for child in node.children[1:]: # values/expressions
                if child.is_named:
                    ast_node["children"].append(self._parse_node(child, code_bytes))
            return ast_node

        elif node_type == "expression_statement":
            # Unwrap expression statements
            if len(node.children) > 0 and node.children[0].is_named:
                return self._parse_node(node.children[0], code_bytes)
            ast_node["type"] = "ExpressionStatement"
            ast_node["label"] = text.rstrip(';')
            return ast_node

        elif node_type == "assignment_expression":
            ast_node["type"] = "Assignment"
            lhs = code_bytes[node.children[0].start_byte:node.children[0].end_byte].decode("utf8")
            op = code_bytes[node.children[1].start_byte:node.children[1].end_byte].decode("utf8") if len(node.children) > 1 else "="
            ast_node["label"] = f"{lhs} {op} ..."
            
            # Left and right sides as children
            ast_node["children"].append(self._parse_node(node.children[0], code_bytes))
            if len(node.children) > 2:
                ast_node["children"].append(self._parse_node(node.children[2], code_bytes))
            return ast_node

        elif node_type == "binary_expression":
            ast_node["type"] = "BinaryExpression"
            op = code_bytes[node.children[1].start_byte:node.children[1].end_byte].decode("utf8")
            ast_node["label"] = f"Op: {op}"
            # Operands
            ast_node["children"].append(self._parse_node(node.children[0], code_bytes))
            ast_node["children"].append(self._parse_node(node.children[2], code_bytes))
            return ast_node

        elif node_type == "unary_expression":
            ast_node["type"] = "UnaryExpression"
            # Check prefix or postfix
            op = code_bytes[node.children[0].start_byte:node.children[0].end_byte].decode("utf8")
            ast_node["label"] = f"Unary Op: {op}"
            for child in node.children:
                if child.is_named:
                    ast_node["children"].append(self._parse_node(child, code_bytes))
            return ast_node

        elif node_type == "update_expression":
            ast_node["type"] = "UpdateExpression"
            ast_node["label"] = text
            for child in node.children:
                if child.is_named:
                    ast_node["children"].append(self._parse_node(child, code_bytes))
            return ast_node

        elif node_type == "if_statement":
            ast_node["type"] = "IfStatement"
            # condition
            cond_node = None
            consequence = None
            alternative = None
            
            for child in node.children:
                if child.type == "parenthesized_expression":
                    cond_node = child
                elif child.type == "else_clause":
                    alternative = child
                elif child.is_named and cond_node is not None:
                    consequence = child
            
            cond_text = code_bytes[cond_node.start_byte:cond_node.end_byte].decode("utf8") if cond_node else ""
            ast_node["label"] = f"if {cond_text}"
            
            if cond_node:
                ast_node["children"].append(self._parse_node(cond_node, code_bytes))
            if consequence:
                ast_node["children"].append(self._parse_node(consequence, code_bytes))
            if alternative:
                ast_node["children"].append(self._parse_node(alternative, code_bytes))
            return ast_node

        elif node_type == "else_clause":
            ast_node["type"] = "ElseClause"
            ast_node["label"] = "else"
            for child in node.children:
                if child.is_named:
                    ast_node["children"].append(self._parse_node(child, code_bytes))
            return ast_node

        elif node_type == "for_statement":
            ast_node["type"] = "ForStatement"
            # Extract header components
            header_parts = []
            body_node = None
            for child in node.children:
                if child.type in ("declaration", "expression_statement", "binary_expression", "update_expression", "comma_expression"):
                    header_parts.append(code_bytes[child.start_byte:child.end_byte].decode("utf8").rstrip(';'))
                elif child.type == "compound_statement" or (child.is_named and len(header_parts) >= 2):
                    body_node = child
            
            ast_node["label"] = f"for ({'; '.join(header_parts)})"
            
            # Add header children and body
            for child in node.children:
                if child.type in ("declaration", "binary_expression", "update_expression", "compound_statement") or child == body_node:
                    if child.is_named:
                        ast_node["children"].append(self._parse_node(child, code_bytes))
            return ast_node

        elif node_type == "while_statement":
            ast_node["type"] = "WhileStatement"
            cond_node = next((c for c in node.children if c.type == "parenthesized_expression"), None)
            cond_text = code_bytes[cond_node.start_byte:cond_node.end_byte].decode("utf8") if cond_node else ""
            ast_node["label"] = f"while {cond_text}"
            
            for child in node.children:
                if child.is_named:
                    ast_node["children"].append(self._parse_node(child, code_bytes))
            return ast_node

        elif node_type == "do_statement":
            ast_node["type"] = "DoWhileStatement"
            cond_node = next((c for c in node.children if c.type == "parenthesized_expression"), None)
            cond_text = code_bytes[cond_node.start_byte:cond_node.end_byte].decode("utf8") if cond_node else ""
            ast_node["label"] = f"do ... while {cond_text}"
            
            for child in node.children:
                if child.is_named:
                    ast_node["children"].append(self._parse_node(child, code_bytes))
            return ast_node

        elif node_type == "switch_statement":
            ast_node["type"] = "SwitchStatement"
            cond_node = next((c for c in node.children if c.type == "parenthesized_expression"), None)
            cond_text = code_bytes[cond_node.start_byte:cond_node.end_byte].decode("utf8") if cond_node else ""
            ast_node["label"] = f"switch {cond_text}"
            
            for child in node.children:
                if child.is_named:
                    ast_node["children"].append(self._parse_node(child, code_bytes))
            return ast_node

        elif node_type == "case_statement":
            ast_node["type"] = "CaseStatement"
            # It can be case val: or default:
            is_default = node.children[0].type == "default"
            if is_default:
                ast_node["label"] = "default:"
            else:
                val = code_bytes[node.children[1].start_byte:node.children[1].end_byte].decode("utf8")
                ast_node["label"] = f"case {val}:"
                
            # Add inner statements as children
            for child in node.children:
                if child.is_named and child.type not in ("case", "default"):
                    ast_node["children"].append(self._parse_node(child, code_bytes))
            return ast_node

        elif node_type == "return_statement":
            ast_node["type"] = "ReturnStatement"
            val_text = ""
            for child in node.children:
                if child.is_named:
                    val_text = code_bytes[child.start_byte:child.end_byte].decode("utf8")
                    ast_node["children"].append(self._parse_node(child, code_bytes))
            ast_node["label"] = f"return {val_text}".rstrip(';') if val_text else "return"
            return ast_node

        elif node_type == "call_expression":
            ast_node["type"] = "CallExpression"
            func_name = code_bytes[node.children[0].start_byte:node.children[0].end_byte].decode("utf8")
            ast_node["label"] = f"Call: {func_name}()"
            
            # Arguments
            arg_list = next((c for c in node.children if c.type == "argument_list"), None)
            if arg_list:
                for arg in arg_list.children:
                    if arg.is_named:
                        ast_node["children"].append(self._parse_node(arg, code_bytes))
            return ast_node

        elif node_type == "identifier":
            ast_node["type"] = "Identifier"
            ast_node["label"] = text
            return ast_node

        elif node_type in ("number_literal", "char_literal", "string_literal"):
            ast_node["type"] = "Literal"
            ast_node["label"] = text
            return ast_node

        elif node_type == "struct_specifier":
            ast_node["type"] = "StructSpecifier"
            ast_node["label"] = f"struct {text.split('{')[0].strip()}"
            # Extract fields if they exist
            field_decl_list = next((c for c in node.children if c.type == "field_declaration_list"), None)
            if field_decl_list:
                for field in field_decl_list.children:
                    if field.is_named:
                        ast_node["children"].append(self._parse_node(field, code_bytes))
            return ast_node

        elif node_type == "field_declaration":
            ast_node["type"] = "FieldDeclaration"
            ast_node["label"] = text.rstrip(';')
            return ast_node

        elif node_type == "field_expression":
            ast_node["type"] = "FieldAccess"
            ast_node["label"] = text
            return ast_node

        elif node_type == "subscript_expression":
            ast_node["type"] = "ArrayAccess"
            ast_node["label"] = text
            return ast_node

        elif node_type == "pointer_declarator":
            ast_node["type"] = "PointerDeclarator"
            ast_node["label"] = text
            for child in node.children:
                if child.is_named:
                    ast_node["children"].append(self._parse_node(child, code_bytes))
            return ast_node

        elif node_type == "array_declarator":
            ast_node["type"] = "ArrayDeclarator"
            ast_node["label"] = text
            for child in node.children:
                if child.is_named:
                    ast_node["children"].append(self._parse_node(child, code_bytes))
            return ast_node

        # Fallback recursive parser for generic/unhandled named nodes
        for child in node.children:
            if child.is_named:
                ast_node["children"].append(self._parse_node(child, code_bytes))
        
        # If fallback node has only 1 child and is just a generic wrapper, simplify it
        if len(ast_node["children"]) == 1 and node_type in ("parenthesized_expression", "comma_expression"):
            return ast_node["children"][0]
            
        return ast_node

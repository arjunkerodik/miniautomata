from tree_sitter import Language, Parser
import tree_sitter_c

class Tokenizer:
    KEYWORDS = {
        'int', 'float', 'char', 'double', 'void', 'short', 'long', 'signed', 'unsigned',
        'if', 'else', 'while', 'for', 'do', 'return', 'switch', 'case', 'default',
        'break', 'continue', 'struct', 'union', 'typedef', 'const', 'extern', 'static',
        'register', 'volatile', 'goto', 'sizeof', 'enum', 'auto'
    }
    
    OPERATORS = {
        '+', '-', '*', '/', '%', '=', '==', '!=', '<', '>', '<=', '>=',
        '&&', '||', '&', '|', '^', '!', '~', '++', '--', '+=', '-=',
        '*=', '/=', '%=', '&=', '|=', '^=', '<<', '>>', '<<=', '>>=',
        '->', '.', '?', ':'
    }
    
    DELIMITERS = {
        '(', ')', '{', '}', '[', ']', ';', ',', '::'
    }

    def __init__(self):
        c_lang = Language(tree_sitter_c.language())
        self.parser = Parser(c_lang)

    def tokenize(self, code: str):
        code_bytes = bytes(code, "utf8")
        tree = self.parser.parse(code_bytes)
        
        tokens_list = []
        self._collect_tokens(tree.root_node, code_bytes, tokens_list)
        
        # Sort by start byte to preserve file order
        tokens_list.sort(key=lambda x: x['start_byte'])
        
        formatted_tokens = []
        for tok in tokens_list:
            node = tok['node']
            lexeme = tok['lexeme']
            node_type = node.type
            
            # Categorize the token
            category = "Other"
            if lexeme in self.KEYWORDS:
                category = "Keyword"
            elif node_type in ("identifier", "field_identifier", "type_identifier"):
                category = "Identifier"
            elif lexeme in self.OPERATORS:
                category = "Operator"
            elif node_type in ("number_literal", "char_literal", "string_literal", "system_lib_string"):
                category = "Constant"
            elif lexeme in self.DELIMITERS:
                category = "Delimiter"
            elif node_type.startswith("preproc_") or node.parent.type in ("preprocessor_include", "preprocessor_def", "preprocessor_call", "preprocessor_function_def") or lexeme.startswith("#"):
                category = "Preprocessor/Header"
            elif "comment" in node_type:
                category = "Comment"
            
            # Fallbacks
            if category == "Other":
                if lexeme.isalnum():
                    category = "Identifier"
                elif any(c in self.OPERATORS for c in lexeme):
                    category = "Operator"
                elif any(c in self.DELIMITERS for c in lexeme):
                    category = "Delimiter"

            formatted_tokens.append({
                "line": node.start_point[0] + 1,
                "lexeme": lexeme,
                "type": node_type,
                "category": category
            })
            
        return formatted_tokens

    def _collect_tokens(self, node, code_bytes, tokens_list):
        # We collect terminal nodes. In tree-sitter, terminal nodes are nodes with no children
        # or comments, string literals, preprocessor statements, which might have internal structures but are better treated as single tokens
        if node.child_count == 0 or node.type in ("string_literal", "system_lib_string", "comment", "number_literal", "char_literal"):
            lexeme = code_bytes[node.start_byte:node.end_byte].decode("utf8")
            if lexeme.strip() or node.type in ("string_literal", "system_lib_string"): # don't skip empty string literals
                tokens_list.append({
                    "node": node,
                    "lexeme": lexeme,
                    "start_byte": node.start_byte
                })
        else:
            for child in node.children:
                self._collect_tokens(child, code_bytes, tokens_list)

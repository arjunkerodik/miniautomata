import sys
import os

# Add parent directory to sys.path to allow importing analyzer and graphs packages
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from analyzer.tokenizer import Tokenizer
from analyzer.ast_builder import ASTBuilder
from graphs.cfg import CFGBuilder
from graphs.dfg import DFGBuilder
from graphs.cpg import CPGBuilder

app = FastAPI(title="C Program Structural Analyzer API")

# Enable CORS for frontend integration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], # In production, restrict to frontend domain
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class AnalyzeRequest(BaseModel):
    code: str

class AnalyzeResponse(BaseModel):
    tokens: list
    ast: dict
    cfg: dict # function_name -> {nodes: [], edges: []}
    dfg: dict # function_name -> {nodes: [], edges: []}
    cpg: dict # function_name -> {nodes: [], edges: []}

@app.post("/analyze", response_model=AnalyzeResponse)
async def analyze_code(request: AnalyzeRequest):
    code = request.code
    if not code.strip():
        raise HTTPException(status_code=400, detail="Empty code source.")
        
    try:
        # 1. Lexical Analysis (Tokens)
        tokenizer = Tokenizer()
        tokens = tokenizer.tokenize(code)
        
        # 2. AST Generation
        ast_builder = ASTBuilder()
        ast_tree = ast_builder.build(code)
        
        # 3. CFG Generation (per function)
        cfg_builder = CFGBuilder()
        cfg_graphs = cfg_builder.build_all(code)
        
        # 4 & 5. DFG and CPG Generation (per function)
        dfg_builder = DFGBuilder()
        cpg_builder = CPGBuilder()
        
        dfg_graphs = {}
        cpg_graphs = {}
        
        for func_name, cfg in cfg_graphs.items():
            # Generate DFG for this function's CFG
            dfg = dfg_builder.build_dfg(cfg, code)
            dfg_graphs[func_name] = dfg
            
            # Generate CPG by merging AST, CFG, and DFG
            cpg = cpg_builder.build_cpg(ast_tree, cfg, dfg)
            cpg_graphs[func_name] = cpg
            
        return {
            "tokens": tokens,
            "ast": ast_tree,
            "cfg": cfg_graphs,
            "dfg": dfg_graphs,
            "cpg": cpg_graphs
        }
    except Exception as e:
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Analysis failed: {str(e)}")

@app.get("/health")
async def health_check():
    return {"status": "healthy"}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="127.0.0.1", port=8000, reload=True)

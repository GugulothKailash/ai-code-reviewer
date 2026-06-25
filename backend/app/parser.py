import ast
import os
from typing import List, Dict, Any, Optional

class ASTIndexer(ast.NodeVisitor):
    def __init__(self):
        self.classes = []
        self.functions = []
        self.current_class = None

    def visit_ClassDef(self, node):
        class_info = {
            "name": node.name,
            "start_line": node.lineno,
            "end_line": getattr(node, "end_lineno", node.lineno),
            "docstring": ast.get_docstring(node) or "",
            "methods": []
        }
        self.classes.append(class_info)
        
        # Store previous context and update current class context
        prev_class = self.current_class
        self.current_class = class_info
        
        self.generic_visit(node)
        
        self.current_class = prev_class

    def visit_FunctionDef(self, node):
        func_info = {
            "name": node.name,
            "start_line": node.lineno,
            "end_line": getattr(node, "end_lineno", node.lineno),
            "docstring": ast.get_docstring(node) or "",
            "arguments": [arg.arg for arg in node.args.args]
        }
        if self.current_class:
            self.current_class["methods"].append(func_info)
        else:
            self.functions.append(func_info)
        self.generic_visit(node)

    def visit_AsyncFunctionDef(self, node):
        # Async functions are parsed identically to sync ones
        self.visit_FunctionDef(node)


def parse_python_file(file_path: str) -> Dict[str, Any]:
    """
    Parses a single Python file using the native AST parser.
    Returns indexed classes, functions, and metadata.
    """
    if not os.path.exists(file_path):
        return {"error": "File does not exist", "classes": [], "functions": []}
        
    try:
        with open(file_path, "r", encoding="utf-8") as f:
            code = f.read()
        
        tree = ast.parse(code, filename=file_path)
        indexer = ASTIndexer()
        indexer.visit(tree)
        
        return {
            "classes": indexer.classes,
            "functions": indexer.functions,
            "lines_count": len(code.splitlines())
        }
    except SyntaxError as se:
        return {
            "error": f"Syntax error: {se.msg} at line {se.lineno}",
            "classes": [],
            "functions": []
        }
    except Exception as e:
        return {
            "error": f"Failed to parse: {str(e)}",
            "classes": [],
            "functions": []
        }


def get_workspace_tree(dir_path: str, relative_to: Optional[str] = None) -> List[Dict[str, Any]]:
    """
    Recursively scans the directory path and returns a hierarchical tree structure.
    Filters out common developer directories (node_modules, venv, .git, etc.).
    """
    if not relative_to:
        relative_to = dir_path
        
    ignore_dirs = {
        "node_modules", "venv", ".venv", "env", ".git", "__pycache__", 
        ".pytest_cache", ".idea", ".vscode", "dist", "build", ".next"
    }
    ignore_files = {".DS_Store", "package-lock.json", "poetry.lock", "pnpm-lock.yaml"}

    items = []
    
    try:
        for entry in os.scandir(dir_path):
            rel_path = os.path.relpath(entry.path, relative_to).replace("\\", "/")
            
            if entry.is_dir():
                if entry.name in ignore_dirs:
                    continue
                children = get_workspace_tree(entry.path, relative_to)
                items.append({
                    "name": entry.name,
                    "type": "directory",
                    "path": rel_path,
                    "children": sorted(children, key=lambda x: (x["type"] != "directory", x["name"].lower()))
                })
            elif entry.is_file():
                if entry.name in ignore_files:
                    continue
                # Determine language/ext
                _, ext = os.path.splitext(entry.name)
                items.append({
                    "name": entry.name,
                    "type": "file",
                    "path": rel_path,
                    "extension": ext
                })
    except Exception as e:
        # Return empty list if directory access denied/missing
        pass
        
    return sorted(items, key=lambda x: (x["type"] != "directory", x["name"].lower()))


def get_flat_files_list(dir_path: str) -> List[str]:
    """
    Gets a flat list of code file paths in the workspace, relative to the root.
    """
    ignore_dirs = {
        "node_modules", "venv", ".venv", "env", ".git", "__pycache__", 
        ".pytest_cache", "dist", "build"
    }
    allowed_extensions = {".py", ".js", ".jsx", ".ts", ".tsx", ".html", ".css", ".json"}
    
    flat_files = []
    for root, dirs, files in os.walk(dir_path):
        # Modifying dirs in-place to skip ignored directories
        dirs[:] = [d for d in dirs if d not in ignore_dirs]
        for file in files:
            _, ext = os.path.splitext(file)
            if ext in allowed_extensions:
                full_path = os.path.join(root, file)
                rel_path = os.path.relpath(full_path, dir_path).replace("\\", "/")
                flat_files.append(rel_path)
                
    return flat_files

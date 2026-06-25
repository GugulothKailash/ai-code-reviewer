import os
import re
import json
import ast
from typing import List, Dict, Any, Optional
import google.generativeai as genai
from app.config import settings
from app.schemas import ReviewAIResponse, IssueAIResult
from app.parser import parse_python_file, get_flat_files_list

def generate_review(workspace_path: str, files_list: List[str], progress_callback=None) -> Dict[str, Any]:
    """
    Orchestrates the workspace code review.
    If GEMINI_API_KEY is configured, uses Gemini API.
    Otherwise, falls back to the smart Static/Mock AI engine.
    """
    # 1. Gather all file contents
    workspace_data = {}
    total_files = len(files_list)
    
    for i, file_rel_path in enumerate(files_list):
        full_path = os.path.join(workspace_path, file_rel_path)
        if progress_callback:
            progress_callback("scanning", f"Parsing {file_rel_path} ({i+1}/{total_files})...")
            
        try:
            with open(full_path, "r", encoding="utf-8") as f:
                content = f.read()
        except Exception:
            content = "[Could not read file contents]"
            
        ast_info = {}
        if file_rel_path.endswith(".py"):
            ast_info = parse_python_file(full_path)
            
        workspace_data[file_rel_path] = {
            "content": content,
            "ast": ast_info
        }

    # 2. Check if API Key is available
    api_key = settings.GEMINI_API_KEY or os.environ.get("GEMINI_API_KEY")
    if api_key:
        try:
            if progress_callback:
                progress_callback("reviewing", "Connecting to Gemini API for deep analysis...")
            return _generate_gemini_review(workspace_data, api_key)
        except Exception as e:
            if progress_callback:
                progress_callback("warning", f"Gemini API failed: {str(e)}. Falling back to local static engine.")
            # Fallback to static reviewer
            return _generate_static_review(workspace_path, workspace_data, progress_callback)
    else:
        if progress_callback:
            progress_callback("reviewing", "No GEMINI_API_KEY found. Launching local static analysis review...")
        return _generate_static_review(workspace_path, workspace_data, progress_callback)


def _generate_gemini_review(workspace_data: Dict[str, Any], api_key: str) -> Dict[str, Any]:
    """
    Calls Google Gemini using the google-generativeai SDK.
    Enforces structured JSON outputs via response_schema configuration.
    """
    genai.configure(api_key=api_key)
    
    # Prep system instructions and prompt
    system_instruction = (
        "You are an elite, production-grade automated code review agent. "
        "Analyze the uploaded workspace files for SECURITY vulnerabilities, PERFORMANCE bottlenecks, "
        "and CODE_STYLE flaws. You must also generate a clean Mermaid.js flowchart (graph TD) "
        "mapping the logical connections, imports, and relationships between files.\n"
        "CRITICAL FOR MERMAID: Use simple alphanumeric IDs for nodes without path slashes or dots. "
        "Example: node_0[\"main.py\"] --> node_1[\"config.py\"]. Do not add trailing style classes inline."
    )
    
    # Build codebase context summary
    context_parts = []
    for filepath, file_info in workspace_data.items():
        context_parts.append(f"--- FILE: {filepath} ---")
        context_parts.append(f"Content:\n{file_info['content']}")
        if file_info["ast"]:
            context_parts.append(f"AST Index (Classes/Functions):\n{json.dumps(file_info['ast'])}")
        context_parts.append("\n")
        
    prompt = (
        "Perform a thorough code review of the following workspace files. "
        "Identify critical issues, security flaws (like credentials or injections), performance bugs, and style issues.\n\n"
        + "\n".join(context_parts) +
        "\nFormat your response to match the target schema exactly."
    )
    
    model = genai.GenerativeModel(
        model_name="gemini-1.5-flash",
        system_instruction=system_instruction
    )
    
    # Configure generation with schema enforcement
    generation_config = {
        "response_mime_type": "application/json",
        "response_schema": ReviewAIResponse,
        "temperature": 0.2
    }
    
    response = model.generate_content(
        prompt,
        generation_config=generation_config
    )
    
    # Parse results
    try:
        result_dict = json.loads(response.text)
        # Post-process to ensure no backslashes sneak through the AI text
        if "mermaid_code" in result_dict and isinstance(result_dict["mermaid_code"], str):
            result_dict["mermaid_code"] = result_dict["mermaid_code"].replace("\\", "/").replace("\\\\", "/")
        return result_dict
    except Exception as e:
        raise ValueError(f"Failed to parse structured response from Gemini: {str(e)}. Raw text: {response.text}")


def _generate_static_review(workspace_path: str, workspace_data: Dict[str, Any], progress_callback=None) -> Dict[str, Any]:
    """
    A smart static analysis reviewer that functions completely offline.
    Uses regex + AST metadata to identify real coding issues and builds
    a dependency map (imports) to generate a realistic Mermaid diagram.
    """
    issues = []
    
    # 1. Dependency Analysis for Mermaid Diagram
    dependencies = [] # list of tuple (from_file, to_file)
    all_files = list(workspace_data.keys())
    
    # Prepare standard regexes for imports
    py_import_re = re.compile(r"^\s*(?:from\s+([a-zA-Z0-9_\.]+)\s+import|import\s+([a-zA-Z0-9_,\.\s]+))")
    js_import_re = re.compile(r"import\s+.*?\s+from\s+['\"](.*?)['\"]|require\(['\"](.*?)['\"]\)")

    for file_path, file_info in workspace_data.items():
        content = file_info["content"]
        file_dir = os.path.dirname(file_path)
        
        # Analyze imports
        for line in content.splitlines():
            # Python Imports
            if file_path.endswith(".py"):
                match = py_import_re.match(line)
                if match:
                    imported_module = match.group(1) or match.group(2)
                    if imported_module:
                        module_parts = imported_module.strip().split(",")[0].strip().split(" ")
                        module_name = module_parts[0]
                        
                        for other_file in all_files:
                            other_module_name = other_file.replace(".py", "").replace("/", ".").replace("\\", ".")
                            if other_module_name == module_name or other_module_name.endswith(module_name) or module_name.startswith(other_module_name):
                                dependencies.append((file_path, other_file))
                                break
                                
            # JS/TS Imports
            elif file_path.endswith((".js", ".jsx", ".ts", ".tsx")):
                match = js_import_re.search(line)
                if match:
                    import_path = match.group(1) or match.group(2)
                    if import_path:
                        if import_path.startswith("."):
                            target_name = os.path.basename(import_path)
                            for other_file in all_files:
                                if os.path.splitext(other_file)[0].endswith(target_name):
                                    dependencies.append((file_path, other_file))
                                    break

    # 2. Issue Static Analysis
    for file_path, file_info in workspace_data.items():
        content = file_info["content"]
        ast_info = file_info["ast"]
        lines = content.splitlines()
        
        if not content.strip():
            issues.append(
                IssueAIResult(
                    file_path=file_path,
                    line_number=1,
                    severity="INFO",
                    issue_category="CODE_STYLE",
                    issue_description="Empty file detected. Consider removing or adding implementation details.",
                    suggested_fix="# Add code here"
                )
            )
            continue

        secret_re = re.compile(r"(?:api_key|secret|password|passwd|private_key|token|auth_token|client_secret)\s*=\s*['\"][a-zA-Z0-9_\-]{8,}['\"]", re.IGNORECASE)
        sqli_re = re.compile(r"\.execute\(\s*f?['\"].*?\{\w+\}.*?['\"]\s*\)|\.execute\(\s*['\"].*?['\"]\s*\+\s*\w+\s*\)")
        eval_re = re.compile(r"\beval\s*\(")
        exec_shell_re = re.compile(r"subprocess\.(?:run|Popen|call)\(.*?(?:shell\s*=\s*True|shell\s*=\s*\[?True)")

        for idx, line in enumerate(lines, 1):
            if line.strip().startswith(("#", "//", "/*", "*")):
                continue
                
            if secret_re.search(line):
                issues.append(
                    IssueAIResult(
                        file_path=file_path,
                        line_number=idx,
                        severity="CRITICAL",
                        issue_category="SECURITY",
                        issue_description="Potential hardcoded secret or API key credential exposed directly in source code.",
                        suggested_fix=re.sub(r"=\s*['\"].*?['\"]", "= os.getenv('CONFIG_SECRET_NAME')", line)
                    )
                )
                
            if sqli_re.search(line):
                issues.append(
                    IssueAIResult(
                        file_path=file_path,
                        line_number=idx,
                        severity="CRITICAL",
                        issue_category="SECURITY",
                        issue_description="SQL injection risk! Dynamic SQL statements constructed with variables inside execute() statements.",
                        suggested_fix="db.execute(\"SELECT * FROM users WHERE id = :user_id\", {\"user_id\": user_id})"
                    )
                )
                
            if eval_re.search(line):
                issues.append(
                    IssueAIResult(
                        file_path=file_path,
                        line_number=idx,
                        severity="CRITICAL",
                        issue_category="SECURITY",
                        issue_description="Dangerous use of eval() detected. Allows execution of arbitrary untrusted input strings.",
                        suggested_fix="// Replace eval with safe JSON parsing or dict mappings\nJSON.parse(data);"
                    )
                )

            if exec_shell_re.search(line):
                issues.append(
                    IssueAIResult(
                        file_path=file_path,
                        line_number=idx,
                        severity="WARNING",
                        issue_category="SECURITY",
                        issue_description="Subprocess executed with shell=True. Vulnerable to shell injection if variables are unescaped.",
                        suggested_fix="subprocess.run(['ls', '-la'], shell=False)"
                    )
                )

            if "print(" in line and file_path.endswith(".py") and "def" not in line:
                issues.append(
                    IssueAIResult(
                        file_path=file_path,
                        line_number=idx,
                        severity="INFO",
                        issue_category="CODE_STYLE",
                        issue_description="Use of raw print() statement found. In production, configure and use Python logging library.",
                        suggested_fix="import logging\nlogger = logging.getLogger(__name__)\nlogger.info('Message')"
                    )
                )
            if "console.log(" in line and file_path.endswith((".js", ".jsx", ".ts", ".tsx")):
                issues.append(
                    IssueAIResult(
                        file_path=file_path,
                        line_number=idx,
                        severity="INFO",
                        issue_category="CODE_STYLE",
                        issue_description="Active console.log() statement left in codebase. Clean up debugging artifacts for production.",
                        suggested_fix="// console.log(...) deleted"
                    )
                )

        if ast_info and "error" not in ast_info:
            for class_def in ast_info.get("classes", []):
                if not class_def["docstring"]:
                    issues.append(
                        IssueAIResult(
                            file_path=file_path,
                            line_number=class_def["start_line"],
                            severity="INFO",
                            issue_category="CODE_STYLE",
                            issue_description=f"Class '{class_def['name']}' is missing docstrings. Document class purpose and properties.",
                            suggested_fix=f"class {class_def['name']}:\n    \"\"\"Docstring explaining class responsibilities.\"\"\""
                        )
                    )
                
                for method in class_def.get("methods", []):
                    if not method["docstring"]:
                        issues.append(
                            IssueAIResult(
                                file_path=file_path,
                                line_number=method["start_line"],
                                severity="INFO",
                                issue_category="CODE_STYLE",
                                issue_description=f"Method '{method['name']}' in class '{class_def['name']}' is missing docstring comments.",
                                suggested_fix=f"def {method['name']}(self):\n    \"\"\"Method explanation.\"\"\""
                            )
                        )
                    
                    method_lines = method["end_line"] - method["start_line"]
                    if method_lines > 40:
                        issues.append(
                            IssueAIResult(
                                file_path=file_path,
                                line_number=method["start_line"],
                                severity="WARNING",
                                issue_category="PERFORMANCE",
                                issue_description=f"Large method '{method['name']}' detected ({method_lines} lines). Exceeds maintainability threshold.",
                                suggested_fix="# Refactor and split code block into sub-functions"
                            )
                        )

            for func in ast_info.get("functions", []):
                if not func["docstring"]:
                    issues.append(
                        IssueAIResult(
                            file_path=file_path,
                            line_number=func["start_line"],
                            severity="INFO",
                            issue_category="CODE_STYLE",
                            issue_description=f"Function '{func['name']}' has no docstring definition.",
                            suggested_fix=f"def {func['name']}():\n    \"\"\"Function explanation.\"\"\""
                        )
                    )
                
                func_lines = func["end_line"] - func["start_line"]
                if func_lines > 50:
                    issues.append(
                        IssueAIResult(
                            file_path=file_path,
                            line_number=func["start_line"],
                            severity="WARNING",
                            issue_category="PERFORMANCE",
                            issue_description=f"Long function '{func['name']}' ({func_lines} lines). Refactor it for readability.",
                            suggested_fix="# Break down logic into utility helpers"
                        )
                    )

    # 3. Format Mermaid Diagram
    mermaid_lines = ["graph TD", "  %% Nodes & Links setup"]
    mermaid_lines.append("  classDef dir fill:#1e293b,stroke:#475569,stroke-width:1px,color:#f8fafc;")
    mermaid_lines.append("  classDef file fill:#0f172a,stroke:#3b82f6,stroke-width:2px,color:#3b82f6;")
    mermaid_lines.append("  classDef reviewCrit fill:#ef4444,stroke:#dc2626,stroke-width:2px,color:#fff;")

    nodes = set()
    for f in all_files:
        nodes.add(f)
    for dep in dependencies:
        nodes.add(dep[0])
        nodes.add(dep[1])

    # Add Node definitions (FIXED: Stripped out the white-space from target class identifiers)
    for idx, node in enumerate(sorted(nodes)):
        node_id = f"node_{idx}"
        node_label = node.replace("\\", "/").split("/")[-1]
        
        has_crit = any(iss.file_path == node and iss.severity == "CRITICAL" for iss in issues)
        style_class = "reviewCrit" if has_crit else "file"
        
        # FIXED: Removed spacing after triple colon separator
        mermaid_lines.append(f"  {node_id}[\"{node_label}\"]:::{style_class}")
        
    path_to_id = {node: f"node_{idx}" for idx, node in enumerate(sorted(nodes))}

    # Add arrows
    added_edges = set()
    for src, dst in dependencies:
        src_id = path_to_id.get(src)
        dst_id = path_to_id.get(dst)
        if src_id and dst_id and (src_id, dst_id) not in added_edges:
            mermaid_lines.append(f"  {src_id} --> {dst_id}")
            added_edges.add((src_id, dst_id))
            
    if len(added_edges) == 0:
        for idx, node in enumerate(sorted(nodes)):
            node_id = f"node_{idx}"
            if idx > 0:
                prev_id = f"node_{idx-1}"
                mermaid_lines.append(f"  {prev_id} -.-> {node_id}")

    mermaid_code = "\n".join(mermaid_lines)

    return {
        "issues": [issue.model_dump() for issue in issues],
        "mermaid_code": mermaid_code
    }
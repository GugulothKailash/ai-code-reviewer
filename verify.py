import os
import sys
import json

# Setup import path for backend app
sys.path.append(os.path.join(os.path.dirname(__file__), 'backend'))

try:
    from app.parser import parse_python_file, get_flat_files_list
    from app.ai_engine import _generate_static_review
    print("SUCCESS: Imported parser and ai_engine successfully.")
except ImportError as e:
    print(f"FAILED: Import error: {str(e)}")
    sys.exit(1)

def run_tests():
    # Find test files
    project_root = os.path.dirname(__file__)
    backend_path = os.path.join(project_root, 'backend')
    
    print("\n--- TEST 1: AST Parser on app/parser.py ---")
    parser_file = os.path.join(backend_path, 'app', 'parser.py')
    
    if not os.path.exists(parser_file):
        print(f"FAILED: Cannot find parser.py at {parser_file}")
        sys.exit(1)
        
    ast_info = parse_python_file(parser_file)
    
    if "error" in ast_info:
        print(f"FAILED: AST parsing returned error: {ast_info['error']}")
        sys.exit(1)
        
    print(f"Parsed {ast_info.get('lines_count')} lines of code.")
    
    classes = ast_info.get('classes', [])
    functions = ast_info.get('functions', [])
    
    print(f"Found {len(classes)} classes:")
    for c in classes:
        print(f" - Class '{c['name']}' (L{c['start_line']}-L{c['end_line']}) with {len(c['methods'])} methods.")
        for m in c['methods']:
            print(f"   * Method '{m['name']}' (Args: {m['arguments']})")
            
    print(f"Found {len(functions)} top-level functions:")
    for f in functions:
        print(f" - Function '{f['name']}' (Args: {f['arguments']})")

    # Assertions
    assert len(classes) >= 1, "Should have found ASTIndexer class"
    assert any(c['name'] == 'ASTIndexer' for c in classes), "ASTIndexer class missing"
    assert any(f['name'] == 'parse_python_file' for f in functions), "parse_python_file function missing"
    print("SUCCESS: AST Parser checks passed.")

    print("\n--- TEST 2: Static / Mock AI Review ---")
    flat_files = get_flat_files_list(backend_path)
    print(f"Flat list of files inside backend ({len(flat_files)} found):")
    for f in flat_files:
        print(f" - {f}")
        
    # Read files
    workspace_data = {}
    for f in flat_files:
        full_p = os.path.join(backend_path, f)
        with open(full_p, 'r', encoding='utf-8') as file_obj:
            content = file_obj.read()
        workspace_data[f] = {
            "content": content,
            "ast": parse_python_file(full_p) if f.endswith('.py') else {}
        }
        
    review_result = _generate_static_review(backend_path, workspace_data)
    
    issues = review_result.get('issues', [])
    mermaid_code = review_result.get('mermaid_code', '')
    
    print(f"\nStatic Review identified {len(issues)} code issues.")
    for idx, iss in enumerate(issues[:5], 1):
        print(f"{idx}. [{iss['severity']}] {iss['issue_category']} in {iss['file_path']} (L{iss['line_number']}): {iss['issue_description']}")
        if iss['suggested_fix']:
            print(f"   Fix: {iss['suggested_fix'].splitlines()[0]}...")
            
    print("\nGenerated Mermaid diagram:")
    print(mermaid_code)
    
    # Assertions
    assert len(issues) > 0, "Static analysis should have detected some warnings/style tips (e.g. missing docstrings)"
    assert "graph TD" in mermaid_code, "Invalid Mermaid header"
    assert "classDef" in mermaid_code, "Mermaid styling definitions missing"
    print("SUCCESS: Static review and Mermaid generation checks passed.")

if __name__ == '__main__':
    run_tests()
    print("\nALL VERIFICATION TESTS COMPLETED SUCCESSFULLY!")

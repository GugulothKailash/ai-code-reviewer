import os
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from typing import List, Dict, Any
from app.database import get_db
from app import models, schemas, parser

router = APIRouter(prefix="/workspaces", tags=["workspaces"])

def get_safe_filepath(workspace_path: str, rel_path: str) -> str:
    """
    Prevents directory traversal attacks by validating that the requested
    path resolves to a location inside the workspace base directory.
    """
    base_abs = os.path.abspath(workspace_path)
    target_abs = os.path.abspath(os.path.join(workspace_path, rel_path))
    if not target_abs.startswith(base_abs):
        raise HTTPException(status_code=400, detail="Access denied: Directory traversal path detected")
    return target_abs

@router.post("", response_model=schemas.WorkspaceResponse)
def create_workspace(workspace: schemas.WorkspaceCreate, db: Session = Depends(get_db)):
    # Verify local directory exists
    # if not os.path.isdir(workspace.path):
    #     raise HTTPException(
    #         status_code=400, 
    #         detail=f"The path '{workspace.path}' is not a valid local directory on the server."
    #     )

    # Normalise path separators
    normalized_path = os.path.abspath(workspace.path).replace("\\", "/")

    # Check if workspace already registered
    db_ws = db.query(models.Workspace).filter(models.Workspace.path == normalized_path).first()
    if db_ws:
        return db_ws

    new_ws = models.Workspace(
        name=workspace.name,
        path=normalized_path
    )
    db.add(new_ws)
    db.commit()
    db.refresh(new_ws)
    return new_ws

@router.get("", response_model=List[schemas.WorkspaceResponse])
def list_workspaces(db: Session = Depends(get_db)):
    return db.query(models.Workspace).all()

@router.get("/{workspace_id}", response_model=schemas.WorkspaceResponse)
def get_workspace(workspace_id: int, db: Session = Depends(get_db)):
    ws = db.query(models.Workspace).filter(models.Workspace.id == workspace_id).first()
    if not ws:
        raise HTTPException(status_code=404, detail="Workspace not found")
    return ws

@router.delete("/{workspace_id}")
def delete_workspace(workspace_id: int, db: Session = Depends(get_db)):
    ws = db.query(models.Workspace).filter(models.Workspace.id == workspace_id).first()
    if not ws:
        raise HTTPException(status_code=404, detail="Workspace not found")
    db.delete(ws)
    db.commit()
    return {"message": "Workspace and all related review history deleted successfully"}

@router.get("/{workspace_id}/files")
def get_files_tree(workspace_id: int, db: Session = Depends(get_db)):
    ws = db.query(models.Workspace).filter(models.Workspace.id == workspace_id).first()
    if not ws:
        raise HTTPException(status_code=404, detail="Workspace not found")
    
    if not os.path.isdir(ws.path):
        raise HTTPException(status_code=400, detail="Workspace path no longer exists on disk")
        
    return get_workspace_tree_data(ws.path)

def get_workspace_tree_data(path: str) -> List[Dict[str, Any]]:
    # Invokes parser recursive directory walker
    return parser.get_workspace_tree(path)

@router.get("/{workspace_id}/file-content")
def get_file_content(
    workspace_id: int, 
    file_path: str = Query(..., description="Relative path of file inside the workspace"),
    db: Session = Depends(get_db)
):
    ws = db.query(models.Workspace).filter(models.Workspace.id == workspace_id).first()
    if not ws:
        raise HTTPException(status_code=404, detail="Workspace not found")
        
    full_path = get_safe_filepath(ws.path, file_path)
    
    if not os.path.isfile(full_path):
        raise HTTPException(status_code=404, detail=f"File '{file_path}' not found in workspace")
        
    try:
        with open(full_path, "r", encoding="utf-8") as f:
            content = f.read()
        return {"file_path": file_path, "content": content}
    except UnicodeDecodeError:
        raise HTTPException(status_code=400, detail="Binary or non-UTF8 files cannot be displayed")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error reading file: {str(e)}")

@router.get("/{workspace_id}/ast")
def get_file_ast(
    workspace_id: int,
    file_path: str = Query(..., description="Relative path to Python file"),
    db: Session = Depends(get_db)
):
    ws = db.query(models.Workspace).filter(models.Workspace.id == workspace_id).first()
    if not ws:
        raise HTTPException(status_code=404, detail="Workspace not found")
        
    full_path = get_safe_filepath(ws.path, file_path)
    
    if not file_path.endswith(".py"):
        raise HTTPException(status_code=400, detail="AST parsing is only supported for Python files")
        
    if not os.path.isfile(full_path):
        raise HTTPException(status_code=404, detail=f"File '{file_path}' not found in workspace")
        
    ast_data = parser.parse_python_file(full_path)
    return {"file_path": file_path, "ast": ast_data}

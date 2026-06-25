from pydantic import BaseModel, Field
from datetime import datetime
from typing import List, Optional, Literal

# --- Workspace Schemas ---
class WorkspaceBase(BaseModel):
    name: str
    path: str

class WorkspaceCreate(WorkspaceBase):
    pass

class WorkspaceResponse(WorkspaceBase):
    id: int
    created_at: datetime

    class Config:
        from_attributes = True

# --- Issue Schemas ---
class IssueBase(BaseModel):
    file_path: str
    line_number: Optional[int] = None
    severity: Literal["CRITICAL", "WARNING", "INFO"]
    issue_category: Literal["SECURITY", "PERFORMANCE", "CODE_STYLE"]
    issue_description: str
    suggested_fix: Optional[str] = None

class IssueCreate(IssueBase):
    review_id: int

class IssueResponse(IssueBase):
    id: int
    review_id: int

    class Config:
        from_attributes = True

# --- Review Schemas ---
class ReviewBase(BaseModel):
    workspace_id: int
    status: str

class ReviewCreate(ReviewBase):
    pass

class ReviewResponse(BaseModel):
    id: int
    workspace_id: int
    status: str
    mermaid_code: Optional[str] = None
    created_at: datetime
    issues: List[IssueResponse] = []

    class Config:
        from_attributes = True

# --- Structured LLM Input/Output Schemas ---
class IssueAIResult(BaseModel):
    file_path: str = Field(description="Path to the file relative to the workspace root")
    line_number: Optional[int] = Field(None, description="The specific line number where the issue occurs, or null if it applies globally to the file")
    severity: Literal["CRITICAL", "WARNING", "INFO"] = Field(description="The severity level of the issue")
    issue_category: Literal["SECURITY", "PERFORMANCE", "CODE_STYLE"] = Field(description="Category of the issue")
    issue_description: str = Field(description="Detailed explanation of the issue and why it represents a problem")
    suggested_fix: str = Field(description="The suggested code diff or fix to resolve the issue")

class ReviewAIResponse(BaseModel):
    issues: List[IssueAIResult] = Field(description="List of detected code issues and structural warnings")
    mermaid_code: str = Field(description="Mermaid.js code mapping dependencies and relationship flow among scanned code files (e.g. imports, function dependencies)")

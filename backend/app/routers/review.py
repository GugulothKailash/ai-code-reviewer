import json
import asyncio
from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks
from sqlalchemy.orm import Session
from sse_starlette.sse import EventSourceResponse
from typing import List
from app.database import get_db
from app import models, schemas, parser, ai_engine

router = APIRouter(prefix="/reviews", tags=["reviews"])

@router.post("/{workspace_id}", response_model=schemas.ReviewResponse)
def create_review(workspace_id: int, db: Session = Depends(get_db)):
    # Check if workspace exists
    ws = db.query(models.Workspace).filter(models.Workspace.id == workspace_id).first()
    if not ws:
        raise HTTPException(status_code=404, detail="Workspace not found")
        
    # Create new review entry
    review = models.Review(
        workspace_id=workspace_id,
        status="PENDING"
    )
    db.add(review)
    db.commit()
    db.refresh(review)
    return review

@router.get("/workspace/{workspace_id}", response_model=List[schemas.ReviewResponse])
def get_workspace_reviews(workspace_id: int, db: Session = Depends(get_db)):
    return db.query(models.Review).filter(models.Review.workspace_id == workspace_id).order_by(models.Review.created_at.desc()).all()

@router.get("/{review_id}", response_model=schemas.ReviewResponse)
def get_review(review_id: int, db: Session = Depends(get_db)):
    review = db.query(models.Review).filter(models.Review.id == review_id).first()
    if not review:
        raise HTTPException(status_code=404, detail="Review not found")
    return review

@router.get("/{review_id}/stream")
async def stream_review(review_id: int, db: Session = Depends(get_db)):
    """
    Server-Sent Events (SSE) streaming endpoint.
    Runs the AST scanning, module crawl, and LLM Review inside a background thread pool,
    notifying the frontend in real-time about file indices, analysis steps, and final completion.
    """
    review = db.query(models.Review).filter(models.Review.id == review_id).first()
    if not review:
        raise HTTPException(status_code=404, detail="Review not found")
        
    workspace = db.query(models.Workspace).filter(models.Workspace.id == review.workspace_id).first()
    if not workspace:
        raise HTTPException(status_code=404, detail="Workspace not found")

    async def event_generator():
        # Get active session inside generator thread
        generator_db = next(get_db())
        
        # Retrieve freshest instances in this session
        gen_review = generator_db.query(models.Review).filter(models.Review.id == review_id).first()
        gen_workspace = generator_db.query(models.Workspace).filter(models.Workspace.id == gen_review.workspace_id).first()
        
        try:
            # 1. Update status to RUNNING
            gen_review.status = "RUNNING"
            generator_db.commit()
            
            def make_event(status: str, message: str, percent: int):
                return {"event": "progress", "data": json.dumps({"status": status, "message": message, "percent": percent})}

            yield make_event("scanning", "Initializing workspace crawler...", 5)
            await asyncio.sleep(0.2)

            # 2. Extract files
            try:
                files_list = parser.get_flat_files_list(gen_workspace.path)
                if not files_list:
                    gen_review.status = "FAILED"
                    generator_db.commit()
                    yield {"event": "error", "data": json.dumps({"message": "No code files (.py, .js, .ts, etc.) found in the workspace directory."})}
                    return
            except Exception as e:
                gen_review.status = "FAILED"
                generator_db.commit()
                yield {"event": "error", "data": json.dumps({"message": f"Error scanning directory: {str(e)}"})}
                return

            yield make_event("scanning", f"Found {len(files_list)} reviewable files. Running AST Indexing...", 15)
            await asyncio.sleep(0.3)

            # Setup progress queue for sharing logs from thread
            loop = asyncio.get_running_loop()
            progress_queue = asyncio.Queue()

            def thread_callback(status_type, message):
                # Call soon threadsafe puts the message into the async event loop queue safely
                loop.call_soon_threadsafe(progress_queue.put_nowait, (status_type, message))

            # Run review engine in thread pool (keeps main async loop responsive)
            review_future = loop.run_in_executor(
                None,
                ai_engine.generate_review,
                gen_workspace.path,
                files_list,
                thread_callback
            )

            # Read from the queue and stream events to client
            # Approximate percentage ranges based on status type
            percent_counter = 20
            while not review_future.done() or not progress_queue.empty():
                try:
                    status_type, message = await asyncio.wait_for(progress_queue.get(), timeout=0.1)
                    
                    if status_type == "scanning":
                        percent_counter = min(percent_counter + 2, 60)
                    elif status_type == "reviewing":
                        percent_counter = min(percent_counter + 5, 90)
                    
                    yield make_event(status_type, message, percent_counter)
                    progress_queue.task_done()
                except asyncio.TimeoutError:
                    # Non-blocking check loop
                    await asyncio.sleep(0.05)

            # Get final review analysis results
            try:
                review_results = await review_future
            except Exception as e:
                gen_review.status = "FAILED"
                generator_db.commit()
                yield {"event": "error", "data": json.dumps({"message": f"Code analysis failure: {str(e)}"})}
                return

            # Save Results
            yield make_event("saving", "Writing analysis results and architecture diagram mapping to database...", 95)
            
            # --- FIX: Foolproof Mermaid Syntax Sanitizer ---
            raw_mermaid = review_results.get("mermaid_code", "graph TD\n    A[Workspace] --> B[Modules]")
            if not raw_mermaid or not isinstance(raw_mermaid, str):
                raw_mermaid = "graph TD\n    A[Workspace] --> B[Modules]"
            
            # Clean off markdown fences if the LLM wrapped it in ```mermaid
            if "```mermaid" in raw_mermaid:
                raw_mermaid = raw_mermaid.split("```mermaid")[-1]
            if "```" in raw_mermaid:
                raw_mermaid = raw_mermaid.split("```")[0]
                
            # Sanitize Windows paths, backslashes, or unescaped characters breaking node structures
            cleaned_mermaid = raw_mermaid.replace("\\\\", "/").replace("\\", "/")
            cleaned_mermaid = cleaned_mermaid.strip()
            
            # Save the fixed graph
            gen_review.mermaid_code = cleaned_mermaid
            # -----------------------------------------------
            
            # Clean up old issues (if any)
            generator_db.query(models.Issue).filter(models.Issue.review_id == gen_review.id).delete()

            # Save issues
            for iss in review_results.get("issues", []):
                db_issue = models.Issue(
                    review_id=gen_review.id,
                    file_path=iss.get("file_path"),
                    line_number=iss.get("line_number"),
                    severity=iss.get("severity"),
                    issue_category=iss.get("issue_category"),
                    issue_description=iss.get("issue_description"),
                    suggested_fix=iss.get("suggested_fix")
                )
                generator_db.add(db_issue)

            gen_review.status = "COMPLETED"
            generator_db.commit()
            
            yield make_event("completed", "Review completed successfully! Refreshing dashboard...", 100)
            await asyncio.sleep(0.2)
            
            # Trigger final payload trigger
            yield {"event": "result", "data": json.dumps({"review_id": gen_review.id})}
            
        except Exception as e:
            generator_db.rollback()
            try:
                gen_review.status = "FAILED"
                generator_db.commit()
            except Exception:
                pass
            yield {"event": "error", "data": json.dumps({"message": f"Unexpected runtime server error: {str(e)}"})}
        finally:
            generator_db.close()

    return EventSourceResponse(event_generator())

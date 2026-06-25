import uvicorn
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.config import settings
from app.database import engine, Base
from app.routers import workspace, review

# Bootstrap DB tables (SQLite auto-initialization)
Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="Automated AI Code Review & Documentation Portal",
    description="Asynchronous AST-driven code review and relationship map generator powered by Gemini.",
    version="1.0.0"
)

# CORS configurations for developer portal setup
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register endpoints routers
app.include_router(workspace.router, prefix="/api")
app.include_router(review.router, prefix="/api")

@app.get("/")
def health_check():
    return {
        "status": "healthy",
        "service": "AI Code Review Portal API",
        "gemini_api_configured": settings.GEMINI_API_KEY is not None and len(settings.GEMINI_API_KEY) > 0
    }

if __name__ == "__main__":
    uvicorn.run("main:app", host=settings.HOST, port=settings.PORT, reload=True)
